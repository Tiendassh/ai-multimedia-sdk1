import express from 'express';
import helmet from 'helmet';
import { ALLOWED_CORS_ORIGINS, config } from './config.ts';
import { ChatProviderRegistry } from './providers/chat/registry.ts';
import { MediaProviderRegistry } from './providers/media/registry.ts';
import { createMemoryRepositories } from './repositories/memory.ts';
import { createSupabaseRepositoriesStub } from './repositories/supabase.stub.ts';
import { createApiRouter } from './routes/api.ts';
import { MediaJobService } from './services/mediaJobs.ts';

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

  // Decoupled persistence (en esta versión siempre fallback a memoria)
  const repos =
    config.PERSISTENCE_ADAPTER === 'supabase'
      ? (() => {
          const stub = createSupabaseRepositoriesStub();
          if (!stub.connected) {
            return createMemoryRepositories();
          }
          return stub;
        })()
      : createMemoryRepositories();

  const chatRegistry = new ChatProviderRegistry();
  const mediaRegistry = new MediaProviderRegistry();
  const mediaJobs = new MediaJobService(repos.mediaJobs, mediaRegistry);

  app.use('/api', createApiRouter({ repos, chatRegistry, mediaRegistry, mediaJobs }));

  // Safe error handler (no stack traces leaked)
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({ error: 'Cuerpo JSON inválido.' });
      return;
    }
    res.status(500).json({ error: 'Error interno del servidor.' });
  });

  return { app, repos, chatRegistry, mediaRegistry, mediaJobs };
}
