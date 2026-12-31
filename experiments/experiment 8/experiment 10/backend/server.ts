import http from 'node:http';
import { connectDB } from './config/db';
import { env } from './config/env';
import { createApiApp } from './app';
import { mountGraphQL } from './graphql';
import { initSocketServer } from './realtime/socketServer';

async function bootstrap() {
  await connectDB();
  const app = createApiApp();
  await mountGraphQL(app);
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(
      `[BracketBuzz API] Standalone server + Socket.io + GraphQL listening on http://localhost:${env.port}`
    );
    console.log(`[BracketBuzz API] Health check: http://localhost:${env.port}/api/health`);
  });
}

bootstrap().catch((err) => {
  console.error('[BracketBuzz API] Fatal startup error:', err);
  process.exit(1);
});
