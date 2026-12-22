import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/app.ts';

let cachedApp: ReturnType<typeof createApp>['app'] | null = null;

function getExpressApp() {
  if (!cachedApp) {
    cachedApp = createApp().app;
  }
  return cachedApp;
}

/**
 * Single Vercel Node.js Function adapter for the shared Express backend.
 * Preserves all existing routes (/api/*, /oauth/*, /.well-known/*, /mcp)
 * without duplicating route definitions across dozens of individual functions.
 */
export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const app = getExpressApp();
  app(req, res);
}
