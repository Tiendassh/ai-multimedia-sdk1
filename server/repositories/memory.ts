import crypto from 'node:crypto';
import type {
  ConversationRecord,
  ConversationsRepository,
  MediaJobRecord,
  MediaJobsRepository,
  MessageRecord,
  MessagesRepository,
  PersistenceRepositories,
  PromptTemplateRecord,
  PromptsRepository,
  UserRecord,
  UsersRepository,
} from './interfaces.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export function extractTemplateVariables(text: string): string[] {
  const matches = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let m: RegExpExecArray | null = re.exec(text);
  while (m) {
    matches.add(m[1]);
    m = re.exec(text);
  }
  return Array.from(matches);
}

export function createMemoryRepositories(): PersistenceRepositories {
  const usersMap = new Map<string, UserRecord>();
  const conversationsMap = new Map<string, ConversationRecord>();
  const messagesMap = new Map<string, MessageRecord[]>();
  const promptsMap = new Map<string, PromptTemplateRecord>();
  const mediaJobsMap = new Map<string, MediaJobRecord>();

  const seedNow = nowIso();

  usersMap.set('admin-local', {
    id: 'admin-local',
    displayName: 'Operador local',
    role: 'admin',
    createdAt: seedNow,
  });

  const seededPrompts: PromptTemplateRecord[] = [
    {
      id: 'prompt-arch-review',
      name: 'Revisor de prompts técnicos',
      category: 'Ingeniería',
      description: 'Evalúa ambigüedad, estructura y riesgos de un prompt antes de enviarlo a un modelo.',
      personaName: 'Arquitecto Técnico',
      systemPrompt:
        'Sos un ingeniero especializado en diseño de prompts. Evaluá claridad, restricciones, formato de salida y posibles ambigüedades. Respondé en español con pasos concretos.',
      userTemplate: 'Revisá este prompt orientado a {{objetivo}}:\n\n{{borrador}}',
      variables: ['objetivo', 'borrador'],
      createdAt: seedNow,
      updatedAt: seedNow,
    },
    {
      id: 'prompt-media-director',
      name: 'Constructor de prompt visual',
      category: 'Multimedia',
      description: 'Transforma una idea breve en un prompt positivo y negativo listo para motores de imagen.',
      personaName: 'Director de Arte',
      systemPrompt:
        'Convertís descripciones cortas en especificaciones visuales precisas: sujeto, iluminación, encuadre, lente, textura y lista de exclusiones para prompt negativo.',
      userTemplate: 'Idea visual: {{escena}}. Estilo buscado: {{estilo}}. Relación de aspecto: {{ratio}}.',
      variables: ['escena', 'estilo', 'ratio'],
      createdAt: seedNow,
      updatedAt: seedNow,
    },
    {
      id: 'prompt-voice-script',
      name: 'Guion breve para voz (TTS)',
      category: 'Audio',
      description: 'Redacta locuciones naturales con pausas claras para probar motores de texto a voz.',
      personaName: 'Guionista de Voz',
      systemPrompt:
        'Escribí locuciones breves, naturales y fáciles de pronunciar para síntesis de voz. Usá frases cortas y puntuación clara para marcar el ritmo.',
      userTemplate: 'Tema: {{tema}}. Duración aproximada: {{segundos}} segundos. Tono: {{tono}}.',
      variables: ['tema', 'segundos', 'tono'],
      createdAt: seedNow,
      updatedAt: seedNow,
    },
    {
      id: 'prompt-persona-empathetic',
      name: 'Asistente empático de soporte',
      category: 'Conversación',
      description: 'Plantilla para probar conversaciones guiadas con tono cercano y respuestas directas.',
      personaName: 'Guía Cercana',
      systemPrompt:
        'Sos un asistente amable, claro y resolutivo. Respondé sin rodeos, confirmando qué entendiste y proponiendo el siguiente paso concreto en español.',
      userTemplate: 'Consulta del usuario sobre {{modulo}}: {{consulta}}',
      variables: ['modulo', 'consulta'],
      createdAt: seedNow,
      updatedAt: seedNow,
    },
  ];

  for (const p of seededPrompts) {
    promptsMap.set(p.id, p);
  }

  const demoConvId = `conv-${crypto.randomUUID().slice(0, 8)}`;
  conversationsMap.set(demoConvId, {
    id: demoConvId,
    userId: 'admin-local',
    title: 'Prueba inicial de conversación',
    providerId: 'mock',
    model: 'mock-echo-v1',
    personaName: 'Guía Técnica',
    systemPrompt:
      'Sos un asistente de prueba para validar el flujo de AI Multimedia SDK sin depender de claves externas.',
    contextNotes: 'Entorno temporal en memoria sin Supabase conectado.',
    temperature: 0.7,
    maxTokens: 512,
    createdAt: seedNow,
    updatedAt: seedNow,
  });

  messagesMap.set(demoConvId, [
    {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      conversationId: demoConvId,
      role: 'assistant',
      content:
        'Entorno listo en modo MOCK (sin API keys externas ni GPU conectada). Podés probar el streaming, editar el prompt de sistema o cambiar de proveedor cuando configures tus variables de entorno.',
      providerId: 'mock',
      model: 'mock-echo-v1',
      tokenEstimate: 34,
      createdAt: seedNow,
    },
  ]);

  const users: UsersRepository = {
    async getById(id) {
      return usersMap.get(id) ?? null;
    },
    async upsert(user) {
      usersMap.set(user.id, user);
      return user;
    },
  };

  const conversations: ConversationsRepository = {
    async listByUser(userId) {
      return Array.from(conversationsMap.values()).filter((item) => item.userId === userId).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
    },
    async getById(id) {
      return conversationsMap.get(id) ?? null;
    },
    async create(record) {
      conversationsMap.set(record.id, record);
      messagesMap.set(record.id, messagesMap.get(record.id) ?? []);
      return record;
    },
    async update(id, patch) {
      const current = conversationsMap.get(id);
      if (!current) return null;
      const updated = { ...current, ...patch, id: current.id, updatedAt: nowIso() };
      conversationsMap.set(id, updated);
      return updated;
    },
    async delete(id) {
      messagesMap.delete(id);
      return conversationsMap.delete(id);
    },
  };

  const messages: MessagesRepository = {
    async listByConversation(conversationId) {
      return [...(messagesMap.get(conversationId) ?? [])];
    },
    async create(record) {
      const existing = messagesMap.get(record.conversationId) ?? [];
      existing.push(record);
      messagesMap.set(record.conversationId, existing);
      const conv = conversationsMap.get(record.conversationId);
      if (conv) {
        conversationsMap.set(conv.id, { ...conv, updatedAt: nowIso() });
      }
      return record;
    },
    async clearByConversation(conversationId) {
      messagesMap.set(conversationId, []);
    },
  };

  const prompts: PromptsRepository = {
    async list() {
      return Array.from(promptsMap.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
    },
    async getById(id) {
      return promptsMap.get(id) ?? null;
    },
    async create(record) {
      promptsMap.set(record.id, record);
      return record;
    },
    async update(id, patch) {
      const current = promptsMap.get(id);
      if (!current) return null;
      const updated = {
        ...current,
        ...patch,
        id: current.id,
        updatedAt: nowIso(),
      };
      promptsMap.set(id, updated);
      return updated;
    },
    async delete(id) {
      return promptsMap.delete(id);
    },
  };

  const mediaJobs: MediaJobsRepository = {
    async list(limit = 50) {
      return Array.from(mediaJobsMap.values())
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },
    async getById(id) {
      return mediaJobsMap.get(id) ?? null;
    },
    async create(record) {
      mediaJobsMap.set(record.id, record);
      return record;
    },
    async update(id, patch) {
      const current = mediaJobsMap.get(id);
      if (!current) return null;
      const updated: MediaJobRecord = {
        ...current,
        ...patch,
        id: current.id,
        updatedAt: nowIso(),
      };
      mediaJobsMap.set(id, updated);
      return updated;
    },
  };

  return {
    adapterName: 'memory',
    connected: true,
    users,
    conversations,
    messages,
    prompts,
    mediaJobs,
  };
}
