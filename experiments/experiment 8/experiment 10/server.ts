import http from 'node:http';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { connectDB } from './backend/config/db';
import { createApiApp } from './backend/app';
import { mountGraphQL } from './backend/graphql';
import { initSocketServer } from './backend/realtime/socketServer';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  // Attempt MongoDB connection cleanly; never replace with fake storage if unset/unreachable
  await connectDB();

  const app = createApiApp();
  await mountGraphQL(app);
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[BracketBuzz] Server + Socket.io + GraphQL running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`
    );
  });
}

startServer().catch((err) => {
  console.error('[BracketBuzz] Failed to start server:', err);
  process.exit(1);
});
