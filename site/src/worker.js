/**
 * Krezvilo / EZ LAUNCHER resmî site çalışanı.
 *
 * - krezvilo.com.tr/          → launcher ana sayfası (Terravex /games/terravex/ altında kalır)
 * - /launcher/                → aynı ana sayfa
 * - /launcher/latest.json     → R2'deki güncelleme manifesti
 * - /launcher/releases.json   → sürüm geçmişi
 * - /launcher/download/*.exe  → R2'deki setup dosyası (Range destekli)
 */

const RELEASE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.exe$/i;
const DOWNLOAD_PREFIX = '/launcher/download/';

function htmlHeaders(headers) {
  const next = new Headers(headers);
  next.set('X-Content-Type-Options', 'nosniff');
  next.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next.set('X-Frame-Options', 'DENY');
  next.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next.set(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; font-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
  );
  return next;
}

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*',
      ...extraHeaders,
    },
  });
}

async function serveManifest(env, key, fallback) {
  if (!env.RELEASES) return json({ error: 'Sürüm deposu bağlı değil.' }, 503);
  const object = await env.RELEASES.get(key);
  if (!object) {
    if (fallback !== undefined) return json(fallback, 200);
    return json({ error: 'Henüz yayınlanmış bir sürüm yok.' }, 503);
  }
  const headers = new Headers();
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Access-Control-Allow-Origin', '*');
  if (object.httpEtag) headers.set('ETag', object.httpEtag);
  return new Response(object.body, { status: 200, headers });
}

function parseRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(value || '').trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;
  let start;
  let end;
  if (!rawStart) {
    const suffix = parseInt(rawEnd, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = parseInt(rawStart, 10);
    end = rawEnd ? parseInt(rawEnd, 10) : size - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size) return null;
  end = Math.min(end, size - 1);
  if (end < start) return null;
  return { start, end };
}

async function serveDownload(request, env, url) {
  if (!env.RELEASES) return json({ error: 'Sürüm deposu bağlı değil.' }, 503);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'Yöntem desteklenmiyor.' }, 405, { Allow: 'GET, HEAD' });
  }
  let name;
  try {
    name = decodeURIComponent(url.pathname.slice(DOWNLOAD_PREFIX.length));
  } catch {
    return json({ error: 'Geçersiz dosya adı.' }, 400);
  }
  if (!name || name.includes('/') || name.includes('\\') || !RELEASE_FILE.test(name)) {
    return json({ error: 'Dosya bulunamadı.' }, 404);
  }

  const key = `releases/${name}`;
  const head = await env.RELEASES.head(key);
  if (!head) return json({ error: 'Dosya bulunamadı.' }, 404);

  const size = head.size;
  const headers = new Headers();
  headers.set('Content-Type', 'application/vnd.microsoft.portable-executable');
  headers.set('Content-Disposition', `attachment; filename="${name}"`);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Access-Control-Allow-Origin', '*');
  if (head.httpEtag) headers.set('ETag', head.httpEtag);

  const rangeHeader = request.headers.get('Range');
  if (rangeHeader) {
    const range = parseRange(rangeHeader, size);
    if (!range) {
      headers.set('Content-Range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    const length = range.end - range.start + 1;
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    headers.set('Content-Length', String(length));
    if (request.method === 'HEAD') return new Response(null, { status: 206, headers });
    const part = await env.RELEASES.get(key, { range: { offset: range.start, length } });
    if (!part) return json({ error: 'Dosya bulunamadı.' }, 404);
    return new Response(part.body, { status: 206, headers });
  }

  headers.set('Content-Length', String(size));
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  const object = await env.RELEASES.get(key);
  if (!object) return json({ error: 'Dosya bulunamadı.' }, 404);
  return new Response(object.body, { status: 200, headers });
}

async function servePage(request, env, url) {
  const assetUrl = new URL('/', url);
  const assetRequest = new Request(assetUrl.toString(), {
    method: 'GET',
    headers: request.headers,
  });
  const asset = await env.ASSETS.fetch(assetRequest);
  const headers = htmlHeaders(asset.headers);
  if (request.method === 'HEAD') return new Response(null, { status: asset.status, headers });
  return new Response(asset.body, { status: asset.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Kanonik alan adı: www → apex
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }

    // Ana sayfa ve /launcher/ aynı launcher sayfasını gösterir.
    if (url.pathname === '/' || url.pathname === '/launcher/' || url.pathname === '/launcher/index.html') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Yöntem desteklenmiyor.', { status: 405, headers: { Allow: 'GET, HEAD' } });
      }
      return servePage(request, env, url);
    }
    if (url.pathname === '/launcher') {
      return Response.redirect(new URL('/launcher/', url).toString(), 308);
    }

    if (url.pathname === '/launcher/latest.json') {
      return serveManifest(env, 'latest.json');
    }
    if (url.pathname === '/launcher/beta.json') {
      const beta = env.RELEASES ? await env.RELEASES.get('beta.json') : null;
      return serveManifest(env, beta ? 'beta.json' : 'latest.json');
    }
    if (url.pathname === '/launcher/releases.json') {
      return serveManifest(env, 'releases.json', []);
    }
    if (url.pathname.startsWith(DOWNLOAD_PREFIX)) {
      return serveDownload(request, env, url);
    }

    // Site varlıkları: /launcher/site.css, /launcher/site.js, /launcher/screens/*, /launcher/icon.png
    if (url.pathname.startsWith('/launcher/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Yöntem desteklenmiyor.', { status: 405, headers: { Allow: 'GET, HEAD' } });
      }
      const asset = await env.ASSETS.fetch(request);
      const headers = htmlHeaders(asset.headers);
      if (url.pathname.endsWith('.png') || url.pathname.endsWith('.ico')) {
        headers.set('Cache-Control', 'public, max-age=86400');
      } else {
        headers.set('Cache-Control', 'public, max-age=300, must-revalidate');
      }
      return new Response(asset.body, { status: asset.status, headers });
    }

    return json({ error: 'Bulunamadı.' }, 404);
  },
};
