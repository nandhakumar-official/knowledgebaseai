import { createApp } from './app';
import { env } from './config/env';
import { connectMongo, disconnectMongo } from './db/mongo';
import { ensureVectorSearchIndex } from './services/vectorSearchService';

async function start(): Promise<void> {
  try {
    const connected = await connectMongo(env.MONGODB_URI);
    if (connected) {
      const idx = await ensureVectorSearchIndex();
      console.log(`[vector] ${idx.message}`);
    }
  } catch (err) {
    console.error('[db] Failed to connect to MongoDB:', err);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[server] Listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async (signal: string, exitCode = 0) => {
    console.log(`[server] Received ${signal}, shutting down...`);
    const forceExitTimer = setTimeout(() => {
      console.error('[server] Forced exit after shutdown timeout');
      process.exit(1);
    }, 10_000);
    forceExitTimer.unref();

    server.close(async () => {
      try {
        await disconnectMongo();
      } finally {
        process.exit(exitCode);
      }
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT', 0));
  process.on('SIGTERM', () => void shutdown('SIGTERM', 0));
  process.on('unhandledRejection', (reason) => {
    console.error('[server] Unhandled promise rejection:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('[server] Uncaught exception:', err);
    void shutdown('uncaughtException', 1);
  });
}

void start();
