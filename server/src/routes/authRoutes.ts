import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { authLimiter, writeLimiter } from '../middleware/rateLimiter';
import { requireAuth } from '../middleware/requireAuth';
import {
  OAUTH_STATE_COOKIE_NAME,
  buildGoogleAuthUrl,
  clearAuthCookie,
  deleteUserAccount,
  exchangeGoogleCodeForProfile,
  isGoogleOAuthConfigured,
  loginWithPassword,
  registerWithPassword,
  setAuthCookie,
  upsertGoogleUser,
} from '../services/authService';
import { parseBody } from '../utils/validation';

const router = Router();

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  password: passwordSchema,
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

router.get('/providers', (_req: Request, res: Response) => {
  res.json({
    google: isGoogleOAuthConfigured(),
    local: true,
  });
});

router.post('/register', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = parseBody(registerSchema, req.body);
    const result = await registerWithPassword(input);
    setAuthCookie(res, result.token);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = parseBody(loginSchema, req.body);
    const result = await loginWithPassword(input);
    setAuthCookie(res, result.token);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: Request, res: Response) => {
  res.json({ user: req.user });
});

router.delete('/account', requireAuth, writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await deleteUserAccount(req.user!.id);
    clearAuthCookie(res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

function resolveGoogleCallbackUrl(req: Request): string {
  const configured = env.GOOGLE_CALLBACK_URL.trim();
  if (configured) {
    return configured;
  }

  const forwardedHost = req.get('x-forwarded-host') || req.get('host');
  if (forwardedHost) {
    const protocol = (req.get('x-forwarded-proto') || req.protocol || 'http')
      .split(',')[0]!
      .trim();
    return `${protocol}://${forwardedHost}/api/auth/google/callback`;
  }

  return `http://localhost:${env.PORT}/api/auth/google/callback`;
}

router.get('/google', authLimiter, (req: Request, res: Response) => {
  if (!isGoogleOAuthConfigured()) {
    res.redirect(`${env.CLIENT_URL}/login?error=google_oauth_unconfigured`);
    return;
  }

  const state = crypto.randomBytes(24).toString('hex');
  res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });

  const redirectUri = resolveGoogleCallbackUrl(req);
  res.redirect(buildGoogleAuthUrl(state, redirectUri));
});

router.get('/google/callback', authLimiter, async (req: Request, res: Response) => {
  const oauthError = typeof req.query.error === 'string' ? req.query.error : null;
  if (oauthError) {
    res.redirect(`${env.CLIENT_URL}/login?error=${encodeURIComponent(oauthError)}`);
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const expectedState = req.cookies?.[OAUTH_STATE_COOKIE_NAME];

  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });

  if (!code || !state || !expectedState || state !== expectedState) {
    res.redirect(`${env.CLIENT_URL}/login?error=invalid_oauth_state`);
    return;
  }

  try {
    const redirectUri = resolveGoogleCallbackUrl(req);
    const profile = await exchangeGoogleCodeForProfile(code, redirectUri);
    const { token } = await upsertGoogleUser(profile);
    setAuthCookie(res, token);
    res.redirect(`${env.CLIENT_URL}/`);
  } catch (err) {
    console.error('[auth] Google OAuth callback failed:', err);
    res.redirect(`${env.CLIENT_URL}/login?error=google_auth_failed`);
  }
});

export default router;
