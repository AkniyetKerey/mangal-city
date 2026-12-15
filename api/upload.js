import { checkSameOrigin, getEnv, json, verifyAdminSession } from './_supabase.js';

const ALLOWED_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export default {
  async fetch(request) {
    if (request.method !== 'POST') {
      return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
    }
    if (!checkSameOrigin(request)) {
      return json({ error: 'forbidden' }, 403);
    }

    const auth = await verifyAdminSession(request);
    if (!auth.ok) {
      return json({ error: auth.status === 503 ? 'unavailable' : 'unauthorized' }, auth.status);
    }

    const { url, secretKey } = getEnv();
    if (!url || !secretKey) return json({ error: 'not_configured' }, 503);

    const contentType = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    const ext = ALLOWED_TYPES[contentType];
    if (!ext) {
      return json({ error: 'unsupported_type' }, 400);
    }

    const buffer = await request.arrayBuffer();
    if (!buffer.byteLength || buffer.byteLength > 4.5 * 1024 * 1024) {
      return json({ error: 'file_too_large' }, 413);
    }

    const filename = `dish-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const uploadUrl = new URL(`/storage/v1/object/menu-images/${filename}`, url);

    try {
      const res = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          apikey: secretKey,
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': contentType,
          'x-upsert': 'false',
        },
        body: buffer,
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        return json({ error: 'upload_failed', detail }, 502);
      }

      const publicUrl = new URL(`/storage/v1/object/public/menu-images/${filename}`, url).toString();
      return json({ ok: true, url: publicUrl });
    } catch {
      return json({ error: 'unavailable' }, 503);
    }
  },
};
