// Minimal HTTP layer on node:http (no framework dependency): JSON bodies with a size cap,
// explicit routes, security headers on every response, and errors mapped to the SSC-ARC-003 §6 catalogue.
import type { IncomingMessage, ServerResponse } from 'node:http';

export type Handler = (req: IncomingMessage, body: unknown, params: Record<string, string>) => Promise<{ status: number; body: unknown }>;
interface Route { method: string; pattern: RegExp; keys: string[]; handler: Handler }

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const MAX_BODY_BYTES = 256 * 1024;

export class Router {
  private readonly routes: Route[] = [];

  add(method: string, path: string, handler: Handler): this {
    const keys: string[] = [];
    const pattern = new RegExp(`^${path.replace(/:([a-z_]+)/g, (_m, key: string) => { keys.push(key); return '([^/]+)'; })}$`);
    this.routes.push({ method, pattern, keys, handler });
    return this;
  }

  async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('cache-control', 'no-store');
    // The API serves JSON only: nothing may load, frame or refer from it (VER-P8-CISO-008).
    res.setHeader('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('x-frame-options', 'DENY');
    res.setHeader('referrer-policy', 'no-referrer');
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      let path: string;
      try { path = decodeURIComponent(url.pathname); } catch { throw new HttpError(400, 'INVALID_REQUEST', 'Malformed URI'); }
      for (const route of this.routes) {
        const match = route.method === req.method ? route.pattern.exec(path) : null;
        if (!match) continue;
        const params = Object.fromEntries(route.keys.map((k, i) => [k, match[i + 1] ?? '']));
        const { status, body } = await route.handler(req, await readJson(req), params);
        res.writeHead(status).end(JSON.stringify(body));
        return;
      }
      throw new HttpError(404, 'INVALID_REQUEST', 'No such route');
    } catch (error) {
      const e = error instanceof HttpError ? error : new HttpError(500, 'INTERNAL_ERROR', 'Internal error');
      if (!(error instanceof HttpError)) console.error(error);
      res.writeHead(e.status).end(JSON.stringify({ error: e.code, message: e.message }));
    }
  }
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'INVALID_REQUEST', 'Body too large');
    chunks.push(chunk as Buffer);
  }
  if (!size) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new HttpError(400, 'INVALID_REQUEST', 'Malformed JSON');
  }
}
