import mongoose from 'mongoose';
import type { z } from 'zod';
import { AppError } from '../middleware/errorHandler';

export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues.map((i) => i.message).join('; ');
    throw new AppError(message, 400, 'VALIDATION_ERROR');
  }
  return parsed.data;
}

export function assertValidObjectId(id: string, label = 'resource'): void {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label} id`, 400, 'INVALID_ID');
  }
}
