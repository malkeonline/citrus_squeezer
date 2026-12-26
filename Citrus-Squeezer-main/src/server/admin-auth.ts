import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { siteSettings, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  hashPassword,
  timingSafeCompare,
  verifyPasswordHash,
} from './security.ts';
import { getServerStoreConfig } from './store-config.ts';

export const ADMIN_COOKIE_NAME = 'admin_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

// Owner email provisioned for Firebase Google Sign-In admin convenience
const OWNER_ADMIN_EMAIL = 'mo.kersner@gmail.com';

// Trusted custom domains proxying /api/* to this backend
const TRUSTED_CUSTOM_HOSTS = new Set(['tafasta.co.il', 'www.tafasta.co.il']);

// Ephemeral in-memory fallback signing key if neither env vars nor DB hash exist yet
const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32).toString('hex');

function deriveHmacKey(seed: string): string {
  return crypto
    .createHash('sha256')
    .update(`malka-admin-hmac-v1:${seed}`)
    .digest('hex');
}

function getEnvSigningSecret(): string | null {
  const configured =
    process.env['SESSION_SECRET']?.trim() ||
    process.env['ADMIN_PASSWORD']?.trim();
  return configured ? deriveHmacKey(configured) : null;
}

/**
 * Resolves a stable HMAC signing secret across Cloud Run restarts/instances:
 * 1. SESSION_SECRET or ADMIN_PASSWORD env var
 * 2. Persisted salted admin_password_hash in PostgreSQL (for first-run claimed installs)
 * 3. In-memory ephemeral key fallback
 */
async function resolveSigningSecret(): Promise<string> {
  const fromEnv = getEnvSigningSecret();
  if (fromEnv) return fromEnv;

  try {
    const config = await getServerStoreConfig();
    if (config.adminPasswordHash) {
      return deriveHmacKey(`db-hash:${config.adminPasswordHash}`);
    }
  } catch {
    // Fall back to ephemeral key if DB lookup fails during startup
  }
  return EPHEMERAL_SIGNING_KEY;
}

function signAdminTokenWithSecret(subject: string, secret: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ sub: subject, exp })).toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminTokenWithSecret(
  token: string | undefined,
  secret: string,
): { valid: boolean; subject?: string } {
  if (!token) return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;
  if (!payload || !sig) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  if (!timingSafeCompare(sig, expectedSig)) return { valid: false };

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { sub?: string; exp?: number };
    if (
      typeof decoded.exp !== 'number' ||
      decoded.exp < Math.floor(Date.now() / 1000)
    ) {
      return { valid: false };
    }
    return { valid: true, subject: decoded.sub || 'admin' };
  } catch {
    return { valid: false };
  }
}

export async function createSignedAdminToken(subject: string): Promise<string> {
  const secret = await resolveSigningSecret();
  return signAdminTokenWithSecret(subject, secret);
}

export async function verifySignedAdminToken(
  token: string | undefined,
): Promise<{ valid: boolean; subject?: string }> {
  const secret = await resolveSigningSecret();
  return verifyAdminTokenWithSecret(token, secret);
}

function extractUrlHost(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).host.toLowerCase();
  } catch {
    return null;
  }
}

function getTrustedHosts(): Set<string> {
  const hosts = new Set<string>(TRUSTED_CUSTOM_HOSTS);
  const envUrl = process.env['APP_URL']?.trim();
  const envHost = extractUrlHost(envUrl);
  if (envHost) hosts.add(envHost);

  const extra = process.env['ALLOWED_ADMIN_ORIGINS']?.trim();
  if (extra) {
    for (const entry of extra.split(',')) {
      const cleaned = entry.trim();
      if (!cleaned) continue;
      const parsedHost = cleaned.includes('://')
        ? extractUrlHost(cleaned)
        : cleaned.toLowerCase();
      if (parsedHost) hosts.add(parsedHost);
    }
  }
  return hosts;
}

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwardedProto === 'https') return true;
  if (req.headers.origin?.startsWith('https://')) return true;
  if (req.headers.referer?.startsWith('https://')) return true;
  return (
    process.env['NODE_ENV'] === 'production' ||
    Boolean(process.env['APP_URL']?.startsWith('https://'))
  );
}

/**
 * Determines cookie attributes without setting a hardcoded Domain attribute.
 * - Custom domain proxied via same-origin `/api` (e.g. tafasta.co.il / www.tafasta.co.il)
 *   and top-level same-origin browsers receive `SameSite=Lax` (+ `Secure` on HTTPS).
 * - Cross-site embedded iframes (e.g. AI Studio preview) receive `SameSite=None; Secure; Partitioned`.
 */
function buildSessionCookieAttributes(req: Request): string {
  const secure = isSecureRequest(req);
  const originHost = extractUrlHost(req.headers.origin);
  const refererHost = extractUrlHost(req.headers.referer);
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  const secFetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();

  const isCustomDomainProxy =
    (originHost !== null && TRUSTED_CUSTOM_HOSTS.has(originHost)) ||
    (refererHost !== null && TRUSTED_CUSTOM_HOSTS.has(refererHost));

  const isCrossSiteIframe =
    !isCustomDomainProxy &&
    (secFetchSite === 'cross-site' || secFetchDest === 'iframe');

  if (!secure) {
    return '; SameSite=Lax';
  }
  if (isCrossSiteIframe) {
    return '; Secure; SameSite=None; Partitioned';
  }
  return '; Secure; SameSite=Lax';
}

export async function setAdminSessionCookie(
  req: Request,
  res: Response,
  subject: string,
): Promise<void> {
  const token = await createSignedAdminToken(subject);
  const attrs = buildSessionCookieAttributes(req);
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_COOKIE_NAME}=${token}; HttpOnly; Path=/; Max-Age=${SESSION_TTL_SECONDS}${attrs}`,
  );
}

export function clearAdminSessionCookie(req: Request, res: Response): void {
  const attrs = buildSessionCookieAttributes(req);
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0${attrs}`,
  );
}

export async function getAdminAuthMode(): Promise<{
  needsFirstRunClaim: boolean;
  envPasswordConfigured: boolean;
}> {
  const envPass = process.env['ADMIN_PASSWORD']?.trim();
  if (envPass) {
    return { needsFirstRunClaim: false, envPasswordConfigured: true };
  }
  const config = await getServerStoreConfig();
  return {
    needsFirstRunClaim: !config.adminPasswordHash,
    envPasswordConfigured: false,
  };
}

export async function claimInitialAdminPassword(password: string): Promise<boolean> {
  if (process.env['ADMIN_PASSWORD']?.trim()) {
    return false;
  }
  const config = await getServerStoreConfig();
  if (config.adminPasswordHash) {
    return false;
  }
  const hashed = hashPassword(password);
  await db
    .update(siteSettings)
    .set({ adminPasswordHash: hashed, updatedAt: new Date() })
    .where(eq(siteSettings.id, 'default'));
  return true;
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const envPass = process.env['ADMIN_PASSWORD']?.trim();
  if (envPass) {
    return timingSafeCompare(password, envPass);
  }
  const config = await getServerStoreConfig();
  if (!config.adminPasswordHash) return false;
  return verifyPasswordHash(password, config.adminPasswordHash);
}

export function normalizeAdminEmail(raw: unknown): string {
  const cleaned = String(raw ?? '').trim().slice(0, 160);
  return cleaned || OWNER_ADMIN_EMAIL;
}

export async function verifyAdminCredentials(
  identifier: unknown,
  password: string,
): Promise<{ valid: boolean; email?: string }> {
  const passwordValid = await verifyAdminPassword(password);
  if (!passwordValid) {
    return { valid: false };
  }

  const configuredEmail = process.env['ADMIN_EMAIL']?.trim().toLowerCase();
  const submitted = String(identifier ?? '').trim().slice(0, 160);

  if (configuredEmail) {
    if (!submitted || !timingSafeCompare(submitted.toLowerCase(), configuredEmail)) {
      return { valid: false };
    }
    return { valid: true, email: configuredEmail };
  }

  return {
    valid: true,
    email: submitted || OWNER_ADMIN_EMAIL,
  };
}

export async function verifyFirebaseAdminBearer(
  authHeader: string | undefined,
): Promise<{ valid: boolean; email?: string; uid?: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) return { valid: false };

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email ?? '').toLowerCase();
    const isOwner = email === OWNER_ADMIN_EMAIL.toLowerCase();

    // Sync Firebase user into users table via atomic upsert
    const synced = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        role: isOwner ? 'admin' : 'customer',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    const role = synced[0]?.role ?? (isOwner ? 'admin' : 'customer');
    if (role !== 'admin' && !isOwner) {
      return { valid: false };
    }
    return { valid: true, email, uid: decoded.uid };
  } catch (error) {
    console.error('Firebase admin token verification failed:', error);
    return { valid: false };
  }
}

export async function getAdminSession(
  req: Request,
): Promise<{ authenticated: boolean; email?: string }> {
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined;
  const verifiedCookie = await verifySignedAdminToken(cookieToken);
  if (verifiedCookie.valid) {
    const subject = verifiedCookie.subject?.trim();
    const email =
      subject && subject !== 'admin-password' && subject !== 'admin'
        ? subject
        : process.env['ADMIN_EMAIL']?.trim() || OWNER_ADMIN_EMAIL;
    return { authenticated: true, email };
  }
  const firebaseRes = await verifyFirebaseAdminBearer(req.headers.authorization);
  if (firebaseRes.valid) {
    return {
      authenticated: true,
      email: firebaseRes.email || OWNER_ADMIN_EMAIL,
    };
  }
  return { authenticated: false };
}

export async function isAdminRequest(req: Request): Promise<boolean> {
  const session = await getAdminSession(req);
  return session.authenticated;
}

/**
 * Protects cookie-authenticated state-changing requests against cross-site request forgery
 * by checking Origin/Referer against Host/X-Forwarded-Host and trusted custom domains,
 * or requiring X-Requested-With / Authorization: Bearer.
 */
export function passesCsrfCheck(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  // Requests authenticated via Authorization: Bearer are inherently CSRF-safe
  if (req.headers.authorization?.startsWith('Bearer ')) {
    return true;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }

  const trustedHosts = getTrustedHosts();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  const originHost = extractUrlHost(req.headers.origin);
  if (originHost) {
    return originHost === host || trustedHosts.has(originHost);
  }

  const refererHost = extractUrlHost(req.headers.referer);
  if (refererHost) {
    return refererHost === host || trustedHosts.has(refererHost);
  }

  return false;
}

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!passesCsrfCheck(req)) {
    res.status(403).json({ error: 'בקשה נדחתה (אימות מקור נכשל)' });
    return;
  }
  const ok = await isAdminRequest(req);
  if (!ok) {
    res.status(401).json({ error: 'נדרשת התחברות מנהל' });
    return;
  }
  next();
}
