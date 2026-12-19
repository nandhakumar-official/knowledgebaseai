import type { NextFunction, Request, Response } from 'express';

function sanitizeValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen));
  }

  if (value && typeof value === 'object') {
    if (seen.has(value)) {
      return {};
    }
    seen.add(value);

    const record = value as Record<string, unknown>;
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(record)) {
      // Strip MongoDB query operators ($gt, $ne, $where, etc.) and dotted paths
      if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
        continue;
      }
      cleaned[key] = sanitizeValue(val, seen);
    }
    return cleaned;
  }

  return value;
}

/**
 * Strips MongoDB operator keys ($, .) and prototype-pollution keys from incoming body/query payloads.
 */
export function sanitizeRequestMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = sanitizeValue(req.query) as Record<string, unknown>;
    for (const key of Object.keys(req.query)) {
      if (!(key in sanitizedQuery)) {
        delete req.query[key];
      }
    }
  }
  next();
}
