import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from './app';

const app = createApiApp();

function restoreOriginalUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl, 'http://localhost');
  const forwardedPath = parsed.searchParams.get('__cf_path');

  if (!forwardedPath) {
    return rawUrl;
  }

  parsed.searchParams.delete('__cf_path');
  const qs = parsed.searchParams.toString();

  // Only allow safe internal API or upload paths
  if (
    (forwardedPath.startsWith('/api/') || forwardedPath.startsWith('/uploads/')) &&
    !forwardedPath.includes('..') &&
    !forwardedPath.includes('\\')
  ) {
    return qs ? `${forwardedPath}?${qs}` : forwardedPath;
  }

  return qs ? `${parsed.pathname}?${qs}` : parsed.pathname;
}

// Vercel Serverless Function entrypoint for /api/* and /uploads/*
export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.url) {
    req.url = restoreOriginalUrl(req.url);
  }
  const maybePreparsed = req as IncomingMessage & {
    body?: unknown;
    _body?: boolean;
    readableEnded?: boolean;
  };
  if (maybePreparsed.body !== undefined && maybePreparsed.readableEnded && !maybePreparsed._body) {
    maybePreparsed._body = true;
  }
  app(req as never, res as never);
}
