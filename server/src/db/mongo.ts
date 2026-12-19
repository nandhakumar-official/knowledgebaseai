import mongoose from 'mongoose';

export type MongoStatus =
  | 'connected'
  | 'connecting'
  | 'disconnected'
  | 'disconnecting'
  | 'unconfigured';

const READY_STATE_MAP: Record<number, MongoStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function isMongoConfigured(uri: string): boolean {
  const trimmed = uri.trim();
  return trimmed.length > 0 && !trimmed.includes('<username>') && !trimmed.includes('<cluster>');
}

export function getMongoStatus(uri: string): MongoStatus {
  if (!isMongoConfigured(uri)) {
    return 'unconfigured';
  }
  return READY_STATE_MAP[mongoose.connection.readyState] ?? 'disconnected';
}

export async function connectMongo(
  uri: string,
  options: { quiet?: boolean } = {},
): Promise<boolean> {
  const log = options.quiet ? console.error : console.log;

  if (!isMongoConfigured(uri)) {
    console.warn('[db] MONGODB_URI is not configured yet; running without database connection.');
    return false;
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
  return true;
}

export async function disconnectMongo(options: { quiet?: boolean } = {}): Promise<void> {
  const log = options.quiet ? console.error : console.log;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    log('[db] Disconnected from MongoDB');
  }
}
