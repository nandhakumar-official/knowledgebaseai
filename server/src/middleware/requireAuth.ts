import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler';
import { User } from '../models/User';
import {
  AUTH_COOKIE_NAME,
  type PublicUser,
  toPublicUser,
  verifyAuthToken,
} from '../services/authService';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    return bearer.length > 0 ? bearer : null;
  }

  return null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    let sub: string;
    try {
      sub = verifyAuthToken(token).sub;
    } catch {
      throw new AppError('Invalid or expired authentication token', 401, 'UNAUTHORIZED');
    }

    const user = await User.findById(sub);
    if (!user) {
      throw new AppError('User account no longer exists', 401, 'UNAUTHORIZED');
    }

    req.user = toPublicUser(user);
    next();
  } catch (err) {
    next(err);
  }
}
