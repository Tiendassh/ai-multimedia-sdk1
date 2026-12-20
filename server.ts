import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createServerApp } from './server/app.ts';
import { config } from './server/config.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function bootstrap() {
  const { app } = createServerApp();
  const isProd = config.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(config.PORT, '0.0.0.0', () => {
    console.log(
      `[AI Multimedia SDK] Servidor activo en puerto ${config.PORT} (${config.NODE_ENV}) — Persistencia: memory`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[AI Multimedia SDK] Error al iniciar:', err);
  process.exit(1);
});
