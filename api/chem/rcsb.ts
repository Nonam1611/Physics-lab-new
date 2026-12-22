import type { IncomingMessage, ServerResponse } from 'http';
import { searchRcsbLigands } from '../../server/chemStore.ts';
import { isAllowedApiOrigin } from '../../server/runtimeConfig.ts';

type VercelReq = IncomingMessage & {
  query?: Record<string, string | string[] | undefined>;
};

type VercelRes = ServerResponse & {
  status?: (code: number) => VercelRes;
  json?: (body: unknown) => void;
};

function sendJson(res: VercelRes, statusCode: number, body: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  if (typeof res.status === 'function') {
    const next = res.status(statusCode);
    if (typeof next?.json === 'function') {
      next.json(body);
      return;
    }
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(body));
}

function applyCors(req: VercelReq, res: VercelRes): void {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  if (origin && isAllowedApiOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  }
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  applyCors(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { found: false, items: [], message: 'Method not allowed' });
    return;
  }

  let q = '';
  const rawQueryParam = req.query?.q;
  if (typeof rawQueryParam === 'string') {
    q = rawQueryParam;
  } else if (Array.isArray(rawQueryParam) && typeof rawQueryParam[0] === 'string') {
    q = rawQueryParam[0];
  } else if (req.url) {
    try {
      const parsed = new URL(req.url, 'https://localhost');
      q = parsed.searchParams.get('q') || '';
    } catch {
      q = '';
    }
  }

  try {
    const result = await searchRcsbLigands(q);
    sendJson(res, 200, result);
  } catch (err) {
    sendJson(res, 400, {
      found: false,
      items: [],
      message: err instanceof Error ? err.message : 'Lỗi truy vấn RCSB PDB.',
    });
  }
}
