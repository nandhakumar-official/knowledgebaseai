import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { Chunk } from '../models/Chunk';
import { KnowledgeDocument } from '../models/Document';
import { Note } from '../models/Note';
import { type AuthProvider, User, type UserDocument } from '../models/User';

export const AUTH_COOKIE_NAME = 'token';
export const OAUTH_STATE_COOKIE_NAME = 'oauth_state';
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  authProvider: AuthProvider;
  createdAt: string;
}

export interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

interface JwtPayload {
  sub: string;
}

export function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
    authProvider: user.authProvider,
    createdAt: user.createdAt.toISOString(),
  };
}

export function signAuthToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: TOKEN_TTL_SECONDS });
}

export function verifyAuthToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  if (typeof decoded === 'string' || !decoded.sub) {
    throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }
  return { sub: String(decoded.sub) };
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: TOKEN_TTL_SECONDS * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
}

export async function registerWithPassword(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: PublicUser; token: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const created = await User.create({
    name: input.name.trim(),
    email: normalizedEmail,
    passwordHash,
    authProvider: 'local',
  });

  const token = signAuthToken(String(created._id));
  return { user: toPublicUser(created), token };
}

export async function loginWithPassword(input: {
  email: string;
  password: string;
}): Promise<{ user: PublicUser; token: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.passwordHash) {
    throw new AppError(
      'This account uses Google Sign-In. Please continue with Google.',
      400,
      'USE_GOOGLE_LOGIN',
    );
  }

  const matches = await bcrypt.compare(input.password, user.passwordHash);
  if (!matches) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const token = signAuthToken(String(user._id));
  return { user: toPublicUser(user), token };
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID.trim() && env.GOOGLE_CLIENT_SECRET.trim());
}

export function buildGoogleAuthUrl(state: string, redirectUri?: string): string {
  const callbackUrl =
    redirectUri?.trim() ||
    env.GOOGLE_CALLBACK_URL.trim() ||
    `http://localhost:${env.PORT}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCodeForProfile(
  code: string,
  redirectUri?: string,
): Promise<GoogleProfile> {
  const callbackUrl =
    redirectUri?.trim() ||
    env.GOOGLE_CALLBACK_URL.trim() ||
    `http://localhost:${env.PORT}/api/auth/google/callback`;
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: callbackUrl,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    const details = await tokenRes.text();
    throw new AppError(`Google token exchange failed: ${details}`, 401, 'OAUTH_TOKEN_ERROR');
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new AppError('Google token response missing access_token', 401, 'OAUTH_TOKEN_ERROR');
  }

  const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!userInfoRes.ok) {
    throw new AppError('Failed to fetch Google user profile', 401, 'OAUTH_PROFILE_ERROR');
  }

  const info = (await userInfoRes.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
  };

  if (!info.sub || !info.email) {
    throw new AppError('Google profile missing required email or subject', 401, 'OAUTH_PROFILE_ERROR');
  }

  return {
    googleId: info.sub,
    email: info.email.toLowerCase(),
    name: info.name?.trim() || info.email.split('@')[0] || 'User',
    avatarUrl: info.picture,
  };
}

export async function upsertGoogleUser(
  profile: GoogleProfile,
): Promise<{ user: PublicUser; token: string }> {
  let user = await User.findOne({
    $or: [{ googleId: profile.googleId }, { email: profile.email }],
  });

  if (!user) {
    user = await User.create({
      name: profile.name,
      email: profile.email,
      googleId: profile.googleId,
      avatarUrl: profile.avatarUrl,
      authProvider: 'google',
    });
  } else {
    let dirty = false;
    if (!user.googleId) {
      user.googleId = profile.googleId;
      dirty = true;
    }
    if (profile.avatarUrl && user.avatarUrl !== profile.avatarUrl) {
      user.avatarUrl = profile.avatarUrl;
      dirty = true;
    }
    if (user.authProvider === 'local') {
      user.authProvider = 'both';
      dirty = true;
    }
    if (dirty) {
      await user.save();
    }
  }

  const token = signAuthToken(String(user._id));
  return { user: toPublicUser(user), token };
}

export async function deleteUserAccount(userId: string): Promise<void> {
  await Promise.all([
    Chunk.deleteMany({ userId }),
    Note.deleteMany({ userId }),
    KnowledgeDocument.deleteMany({ userId }),
  ]);

  const deleted = await User.findByIdAndDelete(userId);
  if (!deleted) {
    throw new AppError('User account not found', 404, 'USER_NOT_FOUND');
  }
}
