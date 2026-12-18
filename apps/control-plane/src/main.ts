import { createServer } from 'node:http';
import { Router } from './http.ts';

export function buildRouter(): Router {
  return new Router().add('GET', '/health', async () => ({ status: 200, body: { status: 'ok', service: 'control-plane' } }));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) {
  const router = buildRouter();
  const port = Number(process.env.SSCORPS_CONTROL_PORT ?? 8787);
  createServer((req, res) => void router.handle(req, res)).listen(port, '127.0.0.1', () => console.log(`control-plane listening on 127.0.0.1:${port}`));
}
