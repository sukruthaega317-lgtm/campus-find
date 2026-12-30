import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { createApiApp } from './server/app';
import { closeMongo, isMongoConfigured } from './server/store';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);

async function startServer(): Promise<void> {
  const app = createApiApp();

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    // Never expose the bundled backend server file over HTTP
    app.use((req, res, next) => {
      const lower = req.path.toLowerCase();
      if (lower === '/server.mjs' || lower.endsWith('.mjs') || lower.endsWith('.map')) {
        res.status(404).end();
        return;
      }
      next();
    });
    app.use(express.static(distDir, { dotfiles: 'ignore' }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/assets/') || req.path.startsWith('/src/assets/')) {
        res.status(404).end();
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    const mode = isMongoConfigured() ? 'MongoDB' : 'local file storage';
    console.log(`CampusFind server listening on http://0.0.0.0:${PORT} (${mode})`);
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceTimer = setTimeout(() => process.exit(0), 5000);
    forceTimer.unref();
    server.close();
    await closeMongo();
    clearTimeout(forceTimer);
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start CampusFind server:', err);
  process.exit(1);
});
