import { existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The built game page (`npm run build`), next to packages/server. */
export const CLIENT_DIST = join(dirname(fileURLToPath(import.meta.url)), '../../client/dist');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2',
};

/**
 * Tells the page it was served by the game server itself, so co-op connects back to this same
 * address (`/ws`) instead of looking for a server on port 8787.
 */
export const SAME_ORIGIN_META = '<meta name="coop-server" content="same-origin" />';

/**
 * Serves the built game page and its files, so one address is both the game and the co-op
 * server. Returns a request handler, or null when there is no build to serve.
 */
export function staticFiles(dir: string): ((req: IncomingMessage, res: ServerResponse) => boolean) | null {
  const indexPath = join(dir, 'index.html');
  if (!existsSync(indexPath)) return null;
  const index = readFileSync(indexPath, 'utf8').replace(/<head>/i, `<head>\n    ${SAME_ORIGIN_META}`);
  const root = normalize(dir + sep);

  return (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      return false;
    }
    const sendIndex = () => {
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : index);
      return true;
    };
    if (path === '/' || path === '/index.html') return sendIndex();
    const file = normalize(join(dir, path));
    if (!file.startsWith(root)) return false; // ../ tricks
    const isFile = (() => {
      try {
        return statSync(file).isFile();
      } catch {
        return false;
      }
    })();
    if (!isFile) return false;
    const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    // Vite names built files by their contents, so those can be kept a long time.
    const cache = path.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=3600';
    res.writeHead(200, { 'content-type': type, 'cache-control': cache });
    res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
    return true;
  };
}
