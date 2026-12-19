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

  const shutdown = async (signal: string) => {
    console.log(`[server] Received ${signal}, shutting down...`);
    server.close(async () => {
      await disconnectMongo();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void start();
