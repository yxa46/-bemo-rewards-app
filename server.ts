import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { DecodedIdToken } from 'firebase-admin/auth';
import JSZip from 'jszip';

dotenv.config();

const ROOT_DIR = path.resolve(import.meta.dirname || process.cwd());
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'pphhffddss2156@gmail.com').toLowerCase();

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadProjectId(): string | undefined {
  try {
    const configPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return undefined;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
    if (!raw.projectId || raw.projectId === 'remixed-project-id') return undefined;
    return raw.projectId;
  } catch {
    return undefined;
  }
}

const projectId = loadProjectId();
const firebaseAdminApp = projectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId })
  : null;

interface AuthedRequest extends Request {
  authUser?: DecodedIdToken;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!firebaseAdminApp) {
    res.status(503).json({ error: 'Firebase project is not configured.' });
    return;
  }

  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  try {
    const decoded = await getAuth(firebaseAdminApp).verifyIdToken(match[1]);
    req.authUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const email = (req.authUser?.email || '').toLowerCase();
  const verified = req.authUser?.email_verified === true;
  if (!verified || email !== ADMIN_EMAIL) {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}

// In-memory AdMob SSV session store (bounded TTL)
interface AdSession {
  id: string;
  uid: string;
  createdAt: number;
  ssvVerified: boolean;
  claimed: boolean;
}

const adSessions = new Map<string, AdSession>();
const seenSsvTransactions = new Set<string>();
let cachedAdMobKeys: { fetchedAt: number; keys: Record<string, string> } | null = null;

function pruneAdSessions(): void {
  const now = Date.now();
  for (const [key, sess] of adSessions.entries()) {
    if (now - sess.createdAt > 15 * 60 * 1000) {
      adSessions.delete(key);
    }
  }
  if (adSessions.size > 5000) {
    const oldestKey = adSessions.keys().next().value;
    if (oldestKey) adSessions.delete(oldestKey);
  }
  if (seenSsvTransactions.size > 20000) {
    const oldestTx = seenSsvTransactions.values().next().value;
    if (oldestTx) seenSsvTransactions.delete(oldestTx);
  }
}

async function getAdMobVerifierKeys(): Promise<Record<string, string>> {
  if (cachedAdMobKeys && Date.now() - cachedAdMobKeys.fetchedAt < 6 * 60 * 60 * 1000) {
    return cachedAdMobKeys.keys;
  }
  const resp = await fetch('https://www.gstatic.com/admob/reward/verifier-keys.json');
  if (!resp.ok) {
    throw new Error('Failed to fetch Google AdMob verifier keys');
  }
  const body = (await resp.json()) as { keys?: Array<{ keyId: number; pem: string }> };
  const map: Record<string, string> = {};
  for (const entry of body.keys || []) {
    map[String(entry.keyId)] = entry.pem;
  }
  cachedAdMobKeys = { fetchedAt: Date.now(), keys: map };
  return map;
}

function isAdMobConfigured(): boolean {
  return (
    Boolean(process.env.ADMOB_APP_ID?.trim()) &&
    Boolean(process.env.ADMOB_REWARDED_AD_UNIT_ID?.trim()) &&
    process.env.ADMOB_SSV_ENABLED === 'true'
  );
}

const GAME_RECEIPT_SECRET =
  process.env.GAME_RECEIPT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const WHEEL_SEGMENTS_SERVER = [
  { prize: 500, weight: 26 },
  { prize: 1200, weight: 16 },
  { prize: 250, weight: 24 },
  { prize: 5000, weight: 6 },
  { prize: 100, weight: 18 },
  { prize: 2000, weight: 10 },
  { prize: 750, weight: 14 },
  { prize: 50000, weight: 1 },
] as const;

const WHEEL_TOTAL_WEIGHT = WHEEL_SEGMENTS_SERVER.reduce((sum, s) => sum + s.weight, 0);

const lastGamePlayAt = new Map<string, number>();
const dailyFreeSpins = new Map<string, string>();

function getServerTodayKey(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function pruneGameMaps(): void {
  const today = getServerTodayKey();
  const now = Date.now();
  if (lastGamePlayAt.size > 5000) {
    for (const [uid, ts] of lastGamePlayAt.entries()) {
      if (now - ts > 60 * 60 * 1000) {
        lastGamePlayAt.delete(uid);
      }
    }
  }
  if (dailyFreeSpins.size > 5000) {
    for (const [uid, day] of dailyFreeSpins.entries()) {
      if (day !== today) {
        dailyFreeSpins.delete(uid);
      }
    }
  }
}

function signGameReceipt(payload: string): string {
  return crypto.createHmac('sha256', GAME_RECEIPT_SECRET).update(payload).digest('hex');
}

const ZIP_EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.aistudio',
  '.gradle',
  'build',
]);

const ZIP_EXCLUDED_FILES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  'bun.lock',
]);

function addDirectoryToZip(zip: JSZip, currentDir: string, relBase = ''): void {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (ZIP_EXCLUDED_DIRS.has(entry.name)) continue;
      const nextDir = path.resolve(currentDir, entry.name);
      if (!nextDir.startsWith(ROOT_DIR + path.sep)) continue;
      const nextRel = relBase ? `${relBase}/${entry.name}` : entry.name;
      addDirectoryToZip(zip, nextDir, nextRel);
    } else if (entry.isFile()) {
      if (ZIP_EXCLUDED_FILES.has(entry.name)) continue;
      const filePath = path.resolve(currentDir, entry.name);
      if (!filePath.startsWith(ROOT_DIR + path.sep)) continue;
      const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
      zip.file(relPath, fs.readFileSync(filePath));
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: process.env.NODE_ENV || 'development',
      firebaseConfigured: Boolean(projectId),
      authVerifierReady: Boolean(firebaseAdminApp),
      adMobConfigured: isAdMobConfigured(),
    });
  });

  // Public AdMob readiness status (no secrets exposed)
  app.get('/api/ads/status', (_req: Request, res: Response) => {
    const appIdConfigured = Boolean(process.env.ADMOB_APP_ID?.trim());
    const unitIdConfigured = Boolean(process.env.ADMOB_REWARDED_AD_UNIT_ID?.trim());
    const ssvEnabled = process.env.ADMOB_SSV_ENABLED === 'true';
    res.json({
      configured: appIdConfigured && unitIdConfigured && ssvEnabled,
      appIdConfigured,
      unitIdConfigured,
      ssvEnabled,
      provider: appIdConfigured && unitIdConfigured ? 'Google AdMob' : 'unconfigured',
      testMode: !ssvEnabled || !appIdConfigured || !unitIdConfigured,
      testAppId: 'ca-app-pub-3940256099942544~3347511713',
      testRewardedUnitId: 'ca-app-pub-3940256099942544/5224354917',
      ssvCallbackPath: '/api/admob/ssv',
    });
  });

  // Start an ad-watch verification session
  app.post('/api/ads/session', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (!isAdMobConfigured()) {
      res.status(412).json({
        configured: false,
        reason: 'ADMOB_NOT_CONFIGURED',
        message: 'لم يتم ربط Google AdMob والتحقق الخادمي (SSV) بعد.',
      });
      return;
    }

    pruneAdSessions();
    const sessionId = crypto.randomUUID();
    adSessions.set(sessionId, {
      id: sessionId,
      uid,
      createdAt: Date.now(),
      ssvVerified: false,
      claimed: false,
    });

    res.json({
      configured: true,
      sessionId,
      minWatchSeconds: 5,
    });
  });

  // Official Google AdMob SSV callback endpoint
  app.get('/api/admob/ssv', async (req: Request, res: Response) => {
    if (!isAdMobConfigured()) {
      res.status(503).send('AdMob SSV not configured');
      return;
    }

    const rawUrl = req.originalUrl;
    const queryIdx = rawUrl.indexOf('?');
    if (queryIdx === -1) {
      res.status(400).send('Missing query');
      return;
    }

    const queryStr = rawUrl.slice(queryIdx + 1);
    const sigIdx = queryStr.indexOf('&signature=');
    if (sigIdx === -1) {
      res.status(400).send('Missing signature');
      return;
    }

    const contentToVerify = queryStr.slice(0, sigIdx);
    const signature = String(req.query.signature || '');
    const keyId = String(req.query.key_id || '');
    const transactionId = String(req.query.transaction_id || '');
    const adUnit = String(req.query.ad_unit || '');
    const customData = String(req.query.custom_data || '');
    const ssvUserId = String(req.query.user_id || '');

    if (!signature || !keyId || !transactionId || !customData) {
      res.status(400).send('Invalid SSV parameters');
      return;
    }

    if (adUnit !== process.env.ADMOB_REWARDED_AD_UNIT_ID) {
      res.status(403).send('Unexpected ad_unit');
      return;
    }

    if (seenSsvTransactions.has(transactionId)) {
      res.status(200).send('Already processed');
      return;
    }

    try {
      const keys = await getAdMobVerifierKeys();
      const pem = keys[keyId];
      if (!pem) {
        res.status(400).send('Unknown key_id');
        return;
      }

      const verifier = crypto.createVerify('SHA256');
      verifier.update(contentToVerify);
      const sigBuffer = Buffer.from(signature, 'base64url');
      const isValid = verifier.verify(pem, sigBuffer);

      if (!isValid) {
        res.status(403).send('Invalid SSV signature');
        return;
      }

      const session = adSessions.get(customData);
      if (session && ssvUserId && session.uid !== ssvUserId) {
        res.status(403).send('Mismatched SSV user_id');
        return;
      }

      seenSsvTransactions.add(transactionId);
      if (session) {
        session.ssvVerified = true;
      }
      res.status(200).send('OK');
    } catch {
      res.status(500).send('SSV verification error');
    }
  });

  // Verify completed ad session before granting points
  app.post('/api/ads/verify', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';

    if (!uid || !sessionId) {
      res.status(400).json({ verified: false, message: 'بيانات الجلسة غير مكتملة.' });
      return;
    }

    if (!isAdMobConfigured()) {
      res.status(412).json({
        verified: false,
        reason: 'ADMOB_NOT_CONFIGURED',
        message: 'لا يمكن منح نقاط قبل ربط Google AdMob وتفعيل التحقق الخادمي SSV.',
      });
      return;
    }

    const session = adSessions.get(sessionId);
    if (!session || session.uid !== uid) {
      res.status(404).json({ verified: false, message: 'جلسة الإعلان غير صالحة.' });
      return;
    }
    if (session.claimed) {
      res.status(409).json({ verified: false, message: 'تم استلام مكافأة هذه الجلسة مسبقاً.' });
      return;
    }
    if (!session.ssvVerified) {
      res.status(403).json({
        verified: false,
        message: 'لم يصل تأكيد مشاهدة الإعلان من مزود الإعلانات (SSV) بعد.',
      });
      return;
    }

    session.claimed = true;
    res.json({ verified: true, coinsEarned: 50 });
  });

  // Server-authoritative daily free-spin availability for signed-in users
  app.get('/api/games/free-spin-status', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const today = getServerTodayKey();
    res.json({
      today,
      canFreeSpin: dailyFreeSpins.get(uid) !== today,
    });
  });

  // Server-authoritative mini-game RNG & payout verification
  app.post('/api/games/play', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.authUser?.email_verified !== true) {
      res.status(403).json({ error: 'يرجى تأكيد البريد الإلكتروني للحساب أولاً.' });
      return;
    }

    const body = req.body as {
      gameType?: unknown;
      choice?: unknown;
      isFreeSpin?: unknown;
    } | null;

    const gameType = typeof body?.gameType === 'string' ? body.gameType : '';
    if (!['coin_flip', 'guess_number', 'lucky_wheel', 'pick_card'].includes(gameType)) {
      res.status(400).json({ error: 'نوع اللعبة غير صالح.' });
      return;
    }

    const now = Date.now();
    const lastPlay = lastGamePlayAt.get(uid) || 0;
    if (now - lastPlay < 500) {
      res.status(429).json({ error: 'الرجاء الانتظار قليلاً بين الجولات.' });
      return;
    }

    pruneGameMaps();
    const today = getServerTodayKey();
    const roundId = crypto.randomUUID();

    if (gameType === 'coin_flip') {
      const choice = body?.choice;
      if (choice !== 'heads' && choice !== 'tails') {
        res.status(400).json({ error: 'اختر الوجه أو الذيل بشكل صحيح.' });
        return;
      }
      lastGamePlayAt.set(uid, now);
      const outcome: 'heads' | 'tails' = crypto.randomInt(0, 2) === 0 ? 'heads' : 'tails';
      const cost = 100;
      const won = outcome === choice ? 190 : 0;
      const receipt = signGameReceipt(`${roundId}:${uid}:${gameType}:${cost}:${won}:${outcome}`);
      res.json({
        roundId,
        gameType,
        cost,
        won,
        netDelta: won - cost,
        outcome: { result: outcome },
        receipt,
      });
      return;
    }

    if (gameType === 'guess_number') {
      const choice = body?.choice;
      if (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 1 || choice > 5) {
        res.status(400).json({ error: 'اختر رقماً صحيحاً من 1 إلى 5.' });
        return;
      }
      lastGamePlayAt.set(uid, now);
      const target = crypto.randomInt(1, 6);
      const cost = 200;
      const won = target === choice ? 900 : 0;
      const receipt = signGameReceipt(`${roundId}:${uid}:${gameType}:${cost}:${won}:${target}`);
      res.json({
        roundId,
        gameType,
        cost,
        won,
        netDelta: won - cost,
        outcome: { target },
        receipt,
      });
      return;
    }

    if (gameType === 'pick_card') {
      const choice = body?.choice;
      if (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice > 2) {
        res.status(400).json({ error: 'اختر بطاقة صالحة (0 إلى 2).' });
        return;
      }
      lastGamePlayAt.set(uid, now);
      const winningIndex = crypto.randomInt(0, 3);
      const cost = 150;
      const won = winningIndex === choice ? 450 : 0;
      const receipt = signGameReceipt(`${roundId}:${uid}:${gameType}:${cost}:${won}:${winningIndex}`);
      res.json({
        roundId,
        gameType,
        cost,
        won,
        netDelta: won - cost,
        outcome: { winningIndex, chosenIndex: choice },
        receipt,
      });
      return;
    }

    // lucky_wheel
    const wantsFreeSpin = body?.isFreeSpin === true;
    if (wantsFreeSpin) {
      if (dailyFreeSpins.get(uid) === today) {
        res.status(409).json({
          error: 'تم استخدام التدوير المجاني اليومي بالفعل على هذا الحساب.',
          canFreeSpin: false,
        });
        return;
      }
      dailyFreeSpins.set(uid, today);
    }

    lastGamePlayAt.set(uid, now);
    let roll = crypto.randomInt(0, WHEEL_TOTAL_WEIGHT);
    let segmentIndex = 0;
    for (let i = 0; i < WHEEL_SEGMENTS_SERVER.length; i += 1) {
      roll -= WHEEL_SEGMENTS_SERVER[i].weight;
      if (roll < 0) {
        segmentIndex = i;
        break;
      }
    }
    const cost = wantsFreeSpin ? 0 : 300;
    const won = WHEEL_SEGMENTS_SERVER[segmentIndex].prize;
    const receipt = signGameReceipt(`${roundId}:${uid}:${gameType}:${cost}:${won}:${segmentIndex}`);
    res.json({
      roundId,
      gameType,
      cost,
      won,
      netDelta: won - cost,
      isFreeSpin: wantsFreeSpin,
      canFreeSpin: dailyFreeSpins.get(uid) !== today,
      outcome: { segmentIndex, prize: won },
      receipt,
    });
  });

  // Owner-only full project ZIP export
  app.get('/api/export-project-zip', requireAuth, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    try {
      const zip = new JSZip();
      addDirectoryToZip(zip, ROOT_DIR);
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="bemo-rewards-project.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Failed to generate project ZIP archive.' });
    }
  });

  // API 404 & error handlers (always return JSON for /api/*)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    next(err);
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const enableHmr = process.env.ENABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? { server: httpServer } : false,
      },
      appType: 'spa',
    });

    if (!enableHmr) {
      app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
        res.type('application/manifest+json; charset=utf-8');
        res.json({
          id: '/',
          name: 'Bemo Rewards — بيمو للمكافآت',
          short_name: 'Bemo',
          description: 'اكسب النقاط، شاهد الإعلانات، العب واربح العملات يومياً مع تطبيق بيمو.',
          theme_color: '#17154A',
          background_color: '#F5F7FB',
          display: 'standalone',
          orientation: 'portrait',
          dir: 'rtl',
          lang: 'ar',
          start_url: '/',
          scope: '/',
          icons: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        });
      });

      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.type('application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay {
  constructor(err) {
    console.error('[vite]', err);
  }
}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Bemo Rewards server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    httpServer.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

void startServer();
