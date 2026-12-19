import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env from repo root whether commands run from root or server/
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const DEV_FALLBACK_JWT_SECRET = 'dev-insecure-secret-change-in-production';

function sanitizeEnvUrl(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const cleaned = value
    .replace(/[\r\n\t\0-\x1f\x7f]/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim()
    .replace(/\/+$/, '');
  return cleaned === '' ? undefined : cleaned;
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.preprocess(sanitizeEnvUrl, z.string().url().default('http://localhost:5173')),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().default(DEV_FALLBACK_JWT_SECRET),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_CALLBACK_URL: z.preprocess(sanitizeEnvUrl, z.string().optional().default('')),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().optional().default('gemini-embedding-001'),
  VECTOR_INDEX_NAME: z.string().optional().default('chunk_vector_index'),
  MCP_USER_ID: z.string().optional().default(''),
  MCP_USER_EMAIL: z.string().optional().default(''),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  if (
    parsed.data.NODE_ENV === 'production' &&
    (parsed.data.JWT_SECRET === DEV_FALLBACK_JWT_SECRET || parsed.data.JWT_SECRET.trim().length < 32)
  ) {
    throw new Error(
      'Invalid environment configuration: JWT_SECRET must be at least 32 characters and not use the dev default in production',
    );
  }

  return parsed.data;
}

export const env = loadEnv();
