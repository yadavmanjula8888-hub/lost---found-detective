import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { ensureDb } from './server/db.ts';
import { runExpirySweep } from './server/agents/notificationAgent.ts';
import apiRouter from './server/routes.ts';
import { UPLOADS_DIR } from './server/uploads.ts';

async function startServer() {
  await ensureDb();
  await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
  await runExpirySweep().catch(() => undefined);

  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', true);
  app.use(express.json({ limit: '10mb' }));

  // Serve validated uploaded photographs safely
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Mount REST API
  app.use('/api', apiRouter);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`The Lost & Found Detective server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
