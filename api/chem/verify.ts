import type { IncomingMessage, ServerResponse } from 'http';
import { verifyMoleculeExternal } from '../../server/chemStore.ts';
import { isAllowedApiOrigin } from '../../server/runtimeConfig.ts';

type VercelReq = IncomingMessage & {
  body?: unknown;
};

type VercelRes = ServerResponse & {
  status?: (code: number) => VercelRes;
  json?: (body: unknown) => void;
};

function sendJson(res: VercelRes, statusCode: number, body: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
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
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  }
}

async function readJsonBody(req: VercelReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    if (!req.body.trim()) return {};
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      throw new Error('Invalid JSON request body.');
    }
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    total += buf.length;
    if (total > 65536) {
      throw new Error('Payload quá lớn.');
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid JSON request body.');
  }
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  applyCors(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err instanceof Error ? err.message : 'Dữ liệu không hợp lệ.' });
    return;
  }

  const formula = typeof body.formula === 'string' ? body.formula.trim() : '';
  if (!formula) {
    sendJson(res, 400, { error: 'Thiếu công thức phân tử (formula) để kiểm chứng.' });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.slice(0, 80) : undefined;
  const atomCount =
    typeof body.atomCount === 'number' && Number.isFinite(body.atomCount) && body.atomCount >= 0
      ? Math.floor(body.atomCount)
      : undefined;
  const bondCount =
    typeof body.bondCount === 'number' && Number.isFinite(body.bondCount) && body.bondCount >= 0
      ? Math.floor(body.bondCount)
      : undefined;

  try {
    const report = await verifyMoleculeExternal({ formula, name, atomCount, bondCount });
    sendJson(res, 200, { report });
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Lỗi khi kiểm chứng cấu trúc phân tử.',
    });
  }
}
