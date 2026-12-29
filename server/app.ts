import express from 'express';
import helmet from 'helmet';
import { ALLOWED_CORS_ORIGINS, config } from './config.ts';
import { ChatProviderRegistry } from './providers/chat/registry.ts';
import { MediaProviderRegistry } from './providers/media/registry.ts';
import { createMemoryRepositories } from './repositories/memory.ts';
import { createSupabaseMemoryRepositories } from './repositories/supabase-memory.ts';
import { createApiRouter } from './routes/api.ts';
import { MediaJobService } from './services/mediaJobs.ts';
import { createCentralMemoryService } from './services/centralMemory.ts';

export function createServerApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers compatible with iframe preview and Vite dev
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  // Restrictive CORS (never wildcard with auth)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_CORS_ORIGINS.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // Persistent conversation history uses Supabase only when both server-side
  // credentials are present. Other repositories remain in-memory in this phase.
  const memoryRepos = createMemoryRepositories();
  const hasSupabaseCredentials = Boolean(config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY);
  const repos =
    config.PERSISTENCE_ADAPTER === 'supabase' && hasSupabaseCredentials
      ? createSupabaseMemoryRepositories(memoryRepos, {
          url: config.SUPABASE_URL,
          serviceRoleKey: config.SUPABASE_SERVICE_ROLE_KEY,
        })
      : memoryRepos;
  const centralMemory = hasSupabaseCredentials
    ? createCentralMemoryService({ url: config.SUPABASE_URL, serviceRoleKey: config.SUPABASE_SERVICE_ROLE_KEY })
    : null;

  const chatRegistry = new ChatProviderRegistry();
  const mediaRegistry = new MediaProviderRegistry();
  const mediaJobs = new MediaJobService(repos.mediaJobs, mediaRegistry);

  app.use('/api', createApiRouter({ repos, chatRegistry, mediaRegistry, mediaJobs, centralMemory }));

  // Safe error handler (no stack traces leaked)
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({ error: 'Cuerpo JSON inválido.' });
      return;
    }
    res.status(500).json({ error: 'Error interno del servidor.' });
  });

  return { app, repos, chatRegistry, mediaRegistry, mediaJobs, centralMemory };
}
