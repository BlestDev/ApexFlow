import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export function isAuthEnforced(): boolean {
  return Boolean(process.env.API_ACCESS_KEY?.trim());
}

export function verifyAccessKey(provided: string | undefined | null): boolean {
  const expected = process.env.API_ACCESS_KEY?.trim();
  if (!expected) return true;
  if (!provided || typeof provided !== 'string') return false;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function extractBearerToken(headerValue: string | undefined): string | null {
  if (!headerValue || !headerValue.startsWith('Bearer ')) return null;
  const token = headerValue.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  if (!isAuthEnforced()) {
    next();
    return;
  }
  const token = extractBearerToken(req.headers.authorization);
  if (!verifyAccessKey(token)) {
    res.status(401).json({
      error: 'Accès non autorisé. Clé API_ACCESS_KEY requise.',
      authRequired: true,
    });
    return;
  }
  next();
}
