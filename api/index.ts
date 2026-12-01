import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from '../server/apiApp.js';

let appInstance: ReturnType<typeof createApiApp> | null = null;
let initError: Error | null = null;

try {
  appInstance = createApiApp(true);
} catch (err: unknown) {
  initError = err instanceof Error ? err : new Error(String(err));
  console.error('Failed to initialize API app:', initError);
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (initError || !appInstance) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: initError?.message || 'API initialization failed.',
      }),
    );
    return;
  }

  // Restore original /api/... path if Vercel rewrite targeted /api/index?__path=...
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const rewrittenPath = parsed.searchParams.get('__path');
      if (rewrittenPath !== null) {
        parsed.searchParams.delete('__path');
        const remainingQuery = parsed.searchParams.toString();
        const normalizedPath = rewrittenPath.replace(/^\/+/, '');
        req.url = `/api/${normalizedPath}${remainingQuery ? `?${remainingQuery}` : ''}`;
      }
    } catch {
      // Keep req.url as-is if URL parsing fails
    }
  }

  return (appInstance as unknown as (req: IncomingMessage, res: ServerResponse) => void)(req, res);
}
