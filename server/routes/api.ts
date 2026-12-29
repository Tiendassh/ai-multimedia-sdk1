import crypto from 'node:crypto';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config, getPublicEnvSummary } from '../config.ts';
import { ChatProviderRegistry } from '../providers/chat/registry.ts';
import { MediaProviderRegistry } from '../providers/media/registry.ts';
import type { PersistenceRepositories } from '../repositories/interfaces.ts';
import { extractTemplateVariables } from '../repositories/memory.ts';
import {
  authenticatePassword,
  claimFirstRunAdmin,
  extractBearerToken,
  getAuthStatus,
  requireAuth,
  revokeSessionByToken,
  type AuthenticatedRequest,
} from '../security/auth.ts';
import {
  evaluatePromptSafety,
  getConsentForUser,
  updateConsentForUser,
} from '../security/safety.ts';
import { validateExternalUrl } from '../security/ssrf.ts';
import { MediaJobService } from '../services/mediaJobs.ts';
import type { createCentralMemoryService } from '../services/centralMemory.ts';

const LoginSchema = z.object({
  password: z.string().min(1, 'Ingresá la contraseña.').max(200),
});

const SetupSchema = z.object({
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(200),
});

const ConsentSchema = z.object({
  ageConfirmed18Plus: z.boolean(),
  consentPolicyAccepted: z.boolean(),
  adultModeEnabled: z.boolean(),
});

const ChatCompletionSchema = z.object({
  providerId: z.string().min(1).max(60).default('mock'),
  model: z.string().max(120).optional(),
  conversationId: z.string().max(100).optional(),
  personaName: z.string().max(80).optional(),
  systemPrompt: z.string().max(8000).optional(),
  contextNotes: z.string().max(4000).optional(),
  temperature: z.number().min(0).max(2).default(0.7),
  maxTokens: z.number().int().min(16).max(8192).default(512),
  stream: z.boolean().default(false),
  adultModeRequested: z.boolean().default(false),
  messages: z
    .array(
      z.object({
        role: z.enum(['system', 'user', 'assistant']),
        content: z.string().min(1).max(16000),
      })
    )
    .min(1)
    .max(100),
});

const ConversationCreateSchema = z.object({
  title: z.string().min(1).max(120).default('Nueva conversación'),
  providerId: z.string().min(1).max(60).default('mock'),
  model: z.string().max(120).default('mock-echo-v1'),
  personaName: z.string().max(80).default('Asistente de Prueba'),
  systemPrompt: z.string().max(8000).default('Sos un asistente útil y directo.'),
  contextNotes: z.string().max(4000).default(''),
  temperature: z.number().min(0).max(2).default(0.7),
  maxTokens: z.number().int().min(16).max(8192).default(512),
});

const ConversationUpdateSchema = ConversationCreateSchema.partial();

const PromptSchema = z.object({
  name: z.string().min(2).max(120),
  category: z.string().min(2).max(60),
  description: z.string().max(400).default(''),
  personaName: z.string().max(80).default('Asistente'),
  systemPrompt: z.string().min(1).max(8000),
  userTemplate: z.string().max(8000).default(''),
});

const MediaProviderUpdateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  platform: z.enum(['google-colab', 'kaggle', 'external-gpu', 'custom-http']).optional(),
  baseUrl: z.string().max(500).optional(),
  endpoint: z.string().min(1).max(200).optional(),
  apiKey: z.string().max(500).optional(),
  timeoutMs: z.number().int().min(1000).max(600000).optional(),
});

const ImageJobSchema = z.object({
  type: z.literal('image'),
  providerId: z.string().min(1).max(60).default('mock-image'),
  adultModeRequested: z.boolean().default(false),
  payload: z.object({
    prompt: z.string().min(2).max(2000),
    negativePrompt: z.string().max(1000).optional(),
    width: z.number().int().min(256).max(2048).default(768),
    height: z.number().int().min(256).max(2048).default(512),
    count: z.number().int().min(1).max(4).default(1),
    seed: z.number().int().min(0).max(2147483647).optional(),
    extraParams: z.record(z.string(), z.unknown()).optional(),
  }),
});

const VideoJobSchema = z.object({
  type: z.literal('video'),
  providerId: z.string().min(1).max(60).default('mock-video'),
  adultModeRequested: z.boolean().default(false),
  payload: z.object({
    prompt: z.string().min(2).max(2000),
    referenceImageUrl: z.string().max(500).optional(),
    durationSeconds: z.number().int().min(1).max(30).default(4),
    resolution: z.enum(['480p', '720p', '1080p']).default('720p'),
    extraParams: z.record(z.string(), z.unknown()).optional(),
  }),
});

const AudioJobSchema = z.object({
  type: z.literal('audio'),
  providerId: z.string().min(1).max(60).default('mock-audio'),
  adultModeRequested: z.boolean().default(false),
  payload: z.object({
    text: z.string().min(2).max(2000),
    voice: z.string().min(1).max(80).default('femenina-neutro'),
    language: z.string().min(2).max(20).default('es-AR'),
    speed: z.number().min(0.5).max(2).default(1),
    extraParams: z.record(z.string(), z.unknown()).optional(),
  }),
});

const CreateMediaJobSchema = z.discriminatedUnion('type', [
  ImageJobSchema,
  VideoJobSchema,
  AudioJobSchema,
]);

export function createApiRouter(deps: {
  repos: PersistenceRepositories;
  chatRegistry: ChatProviderRegistry;
  mediaRegistry: MediaProviderRegistry;
  mediaJobs: MediaJobService;
  centralMemory: ReturnType<typeof createCentralMemoryService> | null;
}) {
  const { repos, chatRegistry, mediaRegistry, mediaJobs, centralMemory } = deps;
  const router = express.Router();

  const generalLimiter = rateLimit({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    max: config.RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas solicitudes. Esperá unos segundos y volvé a intentar.' },
  });

  const authLimiter = rateLimit({
    windowMs: 60_000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos de acceso. Esperá un minuto.' },
  });

  router.use(generalLimiter);

  // Health check (público para Render)
  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ai-multimedia-sdk',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      persistence: {
        adapter: repos.adapterName,
        connected: repos.connected,
        supabaseActive: repos.adapterName === 'supabase',
      },
      mockProvidersReady: true,
    });
  });

  // Auth endpoints
  router.get('/auth/status', (_req, res) => {
    res.json(getAuthStatus());
  });

  router.post('/auth/setup', authLimiter, (req, res) => {
    const parsed = SetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Contraseña inválida.' });
      return;
    }
    const result = claimFirstRunAdmin(parsed.data.password);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({
      token: result.session.token,
      user: { id: result.session.userId, role: result.session.role },
      expiresAt: result.session.expiresAt,
    });
  });

  router.post('/auth/login', authLimiter, (req, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
      return;
    }
    const result = authenticatePassword(parsed.data.password);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      token: result.session.token,
      user: { id: result.session.userId, role: result.session.role },
      expiresAt: result.session.expiresAt,
    });
  });

  router.post('/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) revokeSessionByToken(token);
    res.json({ ok: true });
  });

  // A partir de aquí se requiere sesión válida de consola
  router.use(requireAuth);

  // Central memory — unavailable until server-side Supabase credentials are configured.
  router.get('/memory/status', (_req, res) => {
    res.json({
      enabled: centralMemory !== null,
      conversationPersistence: repos.adapterName === 'supabase',
      capabilities: ['conversation-history', 'threads', 'confirmed-notes', 'episodes', 'agent-events', 'context-retrieval'],
      message: centralMemory ? 'Memoria central conectada.' : 'Falta configurar SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el servidor.',
    });
  });


  router.post('/memory/import', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const parsed = z.object({
      title: z.string().min(1).max(200),
      channel: z.enum(['web','telegram','chatgpt','sillytavern','agent','import']).default('import'),
      projectKey: z.string().min(1).max(100).default('general'),
      metadata: z.record(z.string(), z.unknown()).default({}),
      messages: z.array(z.object({
        role: z.enum(['system','user','assistant','agent','tool']),
        content: z.string().min(1).max(16000),
        createdAt: z.string().datetime().optional(),
        metadata: z.record(z.string(), z.unknown()).default({}),
      })).min(1).max(500),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'El paquete de importación no es válido.' }); return; }
    const result = await centralMemory.importConversation({
      ...parsed.data,
      userId: req.authSession?.userId ?? 'admin-local',
    });
    res.status(201).json(result);
  });

  router.get('/memory/context', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) {
      res.status(503).json({ error: 'La memoria central todavía no está conectada.' });
      return;
    }
    const projectKey = typeof req.query.project_key === 'string' ? req.query.project_key.slice(0, 100) : 'gusty-ai-control';
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const userId = req.authSession?.userId ?? 'admin-local';
    const context = await centralMemory.context(userId, projectKey, query);
    res.json({ context });
  });

  router.get('/memory/threads', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const projectKey = typeof req.query.project_key === 'string' ? req.query.project_key.slice(0, 100) : undefined;
    const threads = await centralMemory.listThreads(req.authSession?.userId ?? 'admin-local', projectKey);
    res.json({ threads });
  });

  router.post('/memory/threads', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const parsed = z.object({
      title: z.string().min(1).max(160),
      projectKey: z.string().min(1).max(100).default('general'),
      kind: z.enum(['conversation','project','agent_task','personal','decision','support']).default('conversation'),
      summary: z.string().max(8000).default(''),
      metadata: z.record(z.string(), z.unknown()).default({}),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Datos de hilo inválidos.' }); return; }
    const thread = await centralMemory.createThread({ ...parsed.data, userId: req.authSession?.userId ?? 'admin-local' });
    res.status(201).json({ thread });
  });

  router.patch('/memory/threads/:id', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const parsed = z.object({
      title: z.string().min(1).max(160).optional(),
      kind: z.enum(['conversation','project','agent_task','personal','decision','support']).optional(),
      status: z.enum(['active','paused','closed']).optional(),
      summary: z.string().max(8000).optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Actualización de hilo inválida.' }); return; }
    const thread = await centralMemory.updateThread(String(req.params.id), req.authSession?.userId ?? 'admin-local', parsed.data);
    if (!thread) { res.status(404).json({ error: 'Hilo no encontrado.' }); return; }
    res.json({ thread });
  });

  router.get('/memory/notes', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const projectKey = typeof req.query.project_key === 'string' ? req.query.project_key.slice(0, 100) : undefined;
    const notes = await centralMemory.listNotes(req.authSession?.userId ?? 'admin-local', projectKey);
    res.json({ notes });
  });

  router.post('/memory/notes', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const parsed = z.object({
      threadId: z.string().uuid().optional(),
      projectKey: z.string().min(1).max(100).default('general'),
      noteKind: z.enum(['fact','decision','preference','open_loop','commitment','summary']),
      content: z.string().min(1).max(8000),
      evidence: z.record(z.string(), z.unknown()).default({}),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Datos de nota inválidos.' }); return; }
    const note = await centralMemory.createNote({ ...parsed.data, confirmed: false, userId: req.authSession?.userId ?? 'admin-local' });
    res.status(201).json({ note, requiresReview: true });
  });

  router.patch('/memory/notes/:id', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const parsed = z.object({
      confirmed: z.boolean().optional(),
      status: z.enum(['active','superseded','revoked']).optional(),
      content: z.string().min(1).max(8000).optional(),
      evidence: z.record(z.string(), z.unknown()).optional(),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Actualización de nota inválida.' }); return; }
    const note = await centralMemory.updateNote(String(req.params.id), req.authSession?.userId ?? 'admin-local', parsed.data);
    if (!note) { res.status(404).json({ error: 'Nota no encontrada.' }); return; }
    res.json({ note });
  });

  router.post('/memory/episodes', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const parsed = z.object({
      conversationId: z.string().max(100).optional(),
      summary: z.string().min(1).max(12000),
      topics: z.array(z.string().max(120)).max(30).default([]),
      openLoops: z.array(z.string().max(500)).max(50).default([]),
      mood: z.string().max(80).optional(),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Datos de episodio inválidos.' }); return; }
    const episode = await centralMemory.createEpisode({ ...parsed.data, userId: req.authSession?.userId ?? 'admin-local' });
    res.status(201).json({ episode });
  });

  router.get('/memory/agent-events', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const projectKey = typeof req.query.project_key === 'string' ? req.query.project_key.slice(0, 100) : undefined;
    const events = await centralMemory.listAgentEvents(req.authSession?.userId ?? 'admin-local', projectKey);
    res.json({ events });
  });

  router.post('/memory/agent-events', async (req: AuthenticatedRequest, res) => {
    if (!centralMemory) { res.status(503).json({ error: 'La memoria central todavía no está conectada.' }); return; }
    const parsed = z.object({
      projectKey: z.string().min(1).max(100).default('general'),
      taskId: z.string().max(160).optional(),
      agentKey: z.string().min(1).max(100),
      eventType: z.string().min(1).max(100),
      instruction: z.string().max(12000).optional(),
      response: z.string().max(12000).optional(),
      executionStatus: z.enum(['proposed','authorized','running','succeeded','failed','unverified']).default('unverified'),
      artifacts: z.array(z.record(z.string(), z.unknown())).max(50).default([]),
      verification: z.record(z.string(), z.unknown()).default({}),
    }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Datos de evento de agente inválidos.' }); return; }
    const event = await centralMemory.createAgentEvent({ ...parsed.data, userId: req.authSession?.userId ?? 'admin-local' });
    res.status(201).json({ event });
  });


  // Config & status summary (sin secretos)
  router.get('/config', (_req, res) => {
    res.json({
      sdkName: 'AI Multimedia SDK',
      mode: 'standalone-test-platform',
      env: getPublicEnvSummary(),
      auth: getAuthStatus(),
      safety: {
        minorPolicy: 'strict_block',
        nonConsensualRealPersonPolicy: 'strict_block',
        adultTestingRequiresAgeGate: true,
      },
      endpoints: [
        { method: 'GET', path: '/api/health', auth: false, description: 'Health check para Render y monitoreo.' },
        { method: 'GET', path: '/api/config', auth: true, description: 'Resumen seguro de configuración sin secretos.' },
        { method: 'GET', path: '/api/providers', auth: true, description: 'Lista combinada de proveedores de chat y multimedia.' },
        { method: 'GET', path: '/api/chat/providers', auth: true, description: 'Proveedores de chat disponibles y estado.' },
        { method: 'POST', path: '/api/chat/completions', auth: true, description: 'Compleción de chat con soporte de streaming SSE y cancelación.' },
        { method: 'GET', path: '/api/prompts', auth: true, description: 'Lista de plantillas y prompts guardados.' },
        { method: 'POST', path: '/api/prompts', auth: true, description: 'Crea un nuevo prompt con variables dinámicas.' },
        { method: 'GET', path: '/api/media/providers', auth: true, description: 'Proveedores GPU y MOCK para imagen, video y audio.' },
        { method: 'PATCH', path: '/api/media/providers/:id', auth: true, description: 'Actualiza configuración de un motor GPU externo.' },
        { method: 'POST', path: '/api/media/jobs', auth: true, description: 'Crea un trabajo asíncrono de imagen, video o audio.' },
        { method: 'GET', path: '/api/media/jobs/:id', auth: true, description: 'Consulta el estado y progreso de un trabajo multimedia.' },
        { method: 'POST', path: '/api/media/jobs/:id/cancel', auth: true, description: 'Cancela un trabajo pendiente o en procesamiento.' },
      ],
    });
  });

  // Safety & age verification consent
  router.get('/safety/consent', (req: AuthenticatedRequest, res) => {
    const userId = req.authSession?.userId ?? 'admin-local';
    res.json(getConsentForUser(userId));
  });

  router.post('/safety/consent', (req: AuthenticatedRequest, res) => {
    const parsed = ConsentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de consentimiento inválidos.' });
      return;
    }
    const userId = req.authSession?.userId ?? 'admin-local';
    const updated = updateConsentForUser(userId, parsed.data);
    res.json(updated);
  });

  // Providers
  router.get('/providers', (_req, res) => {
    res.json({
      chat: chatRegistry.listInfo(),
      media: mediaRegistry.listInfo(),
    });
  });

  router.get('/chat/providers', (_req, res) => {
    res.json({ providers: chatRegistry.listInfo() });
  });

  // Chat completions (JSON & SSE streaming + abort)
  router.post('/chat/completions', async (req: AuthenticatedRequest, res) => {
    const parsed = ChatCompletionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Solicitud de chat inválida.',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const input = parsed.data;
    const provider = chatRegistry.get(input.providerId);
    if (!provider) {
      res.status(404).json({ error: `Proveedor de chat no encontrado: ${input.providerId}` });
      return;
    }

    const providerInfo = provider.getInfo();
    if (!providerInfo.configured) {
      res.status(503).json({
        error: `El proveedor "${providerInfo.name}" no está configurado en el servidor. Usá MOCK o configurá sus variables de entorno.`,
      });
      return;
    }

    const userId = req.authSession?.userId ?? 'admin-local';
    const combinedPrompt = [
      input.systemPrompt ?? '',
      input.contextNotes ?? '',
      ...input.messages.map((m) => m.content),
    ].join('\n');

    const safety = evaluatePromptSafety(combinedPrompt, userId, input.adultModeRequested);
    if (!safety.allowed) {
      res.status(403).json({ error: safety.reason, code: safety.code });
      return;
    }

    const preparedMessages = [...input.messages];
    const sysParts = [input.systemPrompt?.trim(), input.contextNotes?.trim()].filter(Boolean);
    if (sysParts.length > 0 && preparedMessages[0]?.role !== 'system') {
      preparedMessages.unshift({ role: 'system', content: sysParts.join('\n\nContexto:\n') });
    }

    // Persist user message if conversationId exists
    const lastUserMessage = [...input.messages].reverse().find((m) => m.role === 'user');
    if (input.conversationId && lastUserMessage) {
      const conv = await repos.conversations.getById(input.conversationId);
      if (conv && conv.userId === userId) {
        await repos.messages.create({
          id: `msg-${crypto.randomUUID().slice(0, 8)}`,
          conversationId: conv.id,
          role: 'user',
          content: lastUserMessage.content,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    if (input.stream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      const writeEvent = (event: string, data: unknown) => {
        if (!res.writableEnded) {
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        }
      };

      try {
        const result = await provider.streamComplete(
          {
            messages: preparedMessages,
            model: input.model,
            temperature: input.temperature,
            maxTokens: input.maxTokens,
            stream: true,
            personaName: input.personaName,
            signal: abortController.signal,
          },
          (delta) => writeEvent('delta', { text: delta })
        );

        if (input.conversationId) {
          await repos.messages.create({
            id: `msg-${crypto.randomUUID().slice(0, 8)}`,
            conversationId: input.conversationId,
            role: 'assistant',
            content: result.content,
            providerId: result.providerId,
            model: result.model,
            tokenEstimate: result.tokenEstimate,
            createdAt: new Date().toISOString(),
          });
        }

        writeEvent('done', result);
        res.end();
      } catch (err) {
        const isAbort =
          abortController.signal.aborted ||
          (err instanceof Error && err.name === 'AbortError');
        writeEvent(isAbort ? 'cancelled' : 'error', {
          message: isAbort
            ? 'Generación cancelada.'
            : err instanceof Error
              ? err.message
              : 'Error al generar respuesta.',
        });
        res.end();
      }
      return;
    }

    try {
      const result = await provider.complete({
        messages: preparedMessages,
        model: input.model,
        temperature: input.temperature,
        maxTokens: input.maxTokens,
        stream: false,
        personaName: input.personaName,
        signal: abortController.signal,
      });

      if (input.conversationId) {
        await repos.messages.create({
          id: `msg-${crypto.randomUUID().slice(0, 8)}`,
          conversationId: input.conversationId,
          role: 'assistant',
          content: result.content,
          providerId: result.providerId,
          model: result.model,
          tokenEstimate: result.tokenEstimate,
          createdAt: new Date().toISOString(),
        });
      }

      res.json(result);
    } catch (err) {
      const isAbort =
        abortController.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError');
      res.status(isAbort ? 499 : 502).json({
        error: isAbort
          ? 'Solicitud cancelada por el usuario.'
          : err instanceof Error
            ? err.message
            : 'No se pudo completar la solicitud al proveedor.',
      });
    }
  });

  // Conversations & messages
  router.get('/conversations', async (req: AuthenticatedRequest, res) => {
    const userId = req.authSession?.userId ?? 'admin-local';
    const items = await repos.conversations.listByUser(userId);
    res.json({ conversations: items });
  });

  router.post('/conversations', async (req: AuthenticatedRequest, res) => {
    const parsed = ConversationCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de conversación inválidos.' });
      return;
    }
    const now = new Date().toISOString();
    const record = await repos.conversations.create({
      id: `conv-${crypto.randomUUID().slice(0, 8)}`,
      userId: req.authSession?.userId ?? 'admin-local',
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json(record);
  });

  router.patch('/conversations/:id', async (req: AuthenticatedRequest, res) => {
    const parsed = ConversationUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Actualización inválida.' });
      return;
    }
    const existing = await repos.conversations.getById(String(req.params.id));
    if (!existing || existing.userId !== (req.authSession?.userId ?? 'admin-local')) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    const updated = await repos.conversations.update(String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    res.json(updated);
  });

  router.delete('/conversations/:id', async (req: AuthenticatedRequest, res) => {
    const existing = await repos.conversations.getById(String(req.params.id));
    if (!existing || existing.userId !== (req.authSession?.userId ?? 'admin-local')) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    const ok = await repos.conversations.delete(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/conversations/:id/messages', async (req: AuthenticatedRequest, res) => {
    const conv = await repos.conversations.getById(String(req.params.id));
    if (!conv || conv.userId !== (req.authSession?.userId ?? 'admin-local')) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    const messages = await repos.messages.listByConversation(conv.id);
    res.json({ messages });
  });

  router.delete('/conversations/:id/messages', async (req: AuthenticatedRequest, res) => {
    const conv = await repos.conversations.getById(String(req.params.id));
    if (!conv || conv.userId !== (req.authSession?.userId ?? 'admin-local')) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    await repos.messages.clearByConversation(conv.id);
    res.json({ ok: true });
  });

  // Prompts CRUD
  router.get('/prompts', async (_req, res) => {
    const prompts = await repos.prompts.list();
    res.json({ prompts });
  });

  router.post('/prompts', async (req, res) => {
    const parsed = PromptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de prompt inválidos.' });
      return;
    }
    const now = new Date().toISOString();
    const vars = extractTemplateVariables(`${parsed.data.systemPrompt}\n${parsed.data.userTemplate}`);
    const created = await repos.prompts.create({
      id: `prompt-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
      variables: vars,
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json(created);
  });

  router.patch('/prompts/:id', async (req, res) => {
    const parsed = PromptSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Actualización de prompt inválida.' });
      return;
    }
    const existing = await repos.prompts.getById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'Prompt no encontrado.' });
      return;
    }
    const sys = parsed.data.systemPrompt ?? existing.systemPrompt;
    const tpl = parsed.data.userTemplate ?? existing.userTemplate;
    const updated = await repos.prompts.update(existing.id, {
      ...parsed.data,
      variables: extractTemplateVariables(`${sys}\n${tpl}`),
    });
    res.json(updated);
  });

  router.delete('/prompts/:id', async (req, res) => {
    const ok = await repos.prompts.delete(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Prompt no encontrado.' });
      return;
    }
    res.json({ ok: true });
  });

  // Media Providers
  router.get('/media/providers', (req, res) => {
    const typeQuery = req.query.type;
    const mediaType =
      typeQuery === 'image' || typeQuery === 'video' || typeQuery === 'audio'
        ? typeQuery
        : undefined;
    res.json({ providers: mediaRegistry.listInfo(mediaType) });
  });

  router.patch('/media/providers/:id', (req, res) => {
    const parsed = MediaProviderUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Configuración de motor GPU inválida.' });
      return;
    }
    try {
      const updated = mediaRegistry.updateProvider(String(req.params.id), parsed.data);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo actualizar el proveedor.',
      });
    }
  });

  router.post('/media/providers/:id/test', async (req, res) => {
    const provider = mediaRegistry.getById(String(req.params.id));
    if (!provider) {
      res.status(404).json({ error: 'Proveedor multimedia no encontrado.' });
      return;
    }
    const result = await provider.testConnection();
    res.json(result);
  });

  // Media Jobs (Async Queue)
  router.get('/media/jobs', async (_req, res) => {
    const jobs = await mediaJobs.listJobs(60);
    res.json({ jobs });
  });

  router.post('/media/jobs', async (req: AuthenticatedRequest, res) => {
    const parsed = CreateMediaJobSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Solicitud de trabajo multimedia inválida.',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const input = parsed.data;
    const userId = req.authSession?.userId ?? 'admin-local';

    const textToEvaluate =
      input.type === 'audio'
        ? input.payload.text
        : input.type === 'image'
          ? `${input.payload.prompt}\n${input.payload.negativePrompt ?? ''}`
          : input.payload.prompt;

    const safety = evaluatePromptSafety(textToEvaluate, userId, input.adultModeRequested);
    if (!safety.allowed) {
      res.status(403).json({ error: safety.reason, code: safety.code });
      return;
    }

    if (input.type === 'video' && input.payload.referenceImageUrl?.trim()) {
      const urlCheck = validateExternalUrl(input.payload.referenceImageUrl);
      if (!urlCheck.valid) {
        res.status(400).json({ error: `Imagen de referencia inválida: ${urlCheck.reason}` });
        return;
      }
    }

    try {
      const job = await mediaJobs.createJob({
        userId,
        type: input.type,
        providerId: input.providerId,
        adultModeRequested: input.adultModeRequested,
        payload: input.payload as unknown as Record<string, unknown>,
      });
      res.status(202).json(job);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo crear el trabajo.',
      });
    }
  });

  router.get('/media/jobs/:id', async (req, res) => {
    const job = await mediaJobs.getJob(String(req.params.id));
    if (!job) {
      res.status(404).json({ error: 'Trabajo no encontrado.' });
      return;
    }
    res.json(job);
  });

  router.get('/media/jobs/:id/artifact', async (req, res) => {
    const job = await mediaJobs.getJob(String(req.params.id));
    if (!job) {
      res.status(404).json({ error: 'Trabajo no encontrado.' });
      return;
    }
    const artifact = mediaJobs.getArtifact(job.id);
    if (!artifact) {
      res.status(404).json({ error: 'Este trabajo no tiene un archivo local generado.' });
      return;
    }
    res.setHeader('Content-Type', artifact.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(artifact.buffer);
  });

  router.post('/media/jobs/:id/cancel', async (req, res) => {
    const job = await mediaJobs.cancelJob(String(req.params.id));
    if (!job) {
      res.status(404).json({ error: 'Trabajo no encontrado.' });
      return;
    }
    res.json(job);
  });

  // 404 para rutas /api desconocidas
  router.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint API no encontrado.' });
  });

  return router;
}
