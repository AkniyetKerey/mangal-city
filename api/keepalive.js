import { getEnv, json, sbFetch } from './_supabase.js';

export default {
  async fetch(request) {
    if (request.method !== 'GET') {
      return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
    }

    const cronSecret = process.env.CRON_SECRET?.trim();
    if (cronSecret && request.headers.get('Authorization') !== `Bearer ${cronSecret}`) {
      return json({ error: 'unauthorized' }, 401);
    }

    const { url, secretKey } = getEnv();
    if (!url || !secretKey) {
      return json({ ok: false, error: 'not_configured' }, 503);
    }

    try {
      const res = await sbFetch('/rest/v1/menu_categories?select=id&limit=1', secretKey);
      if (!res.ok) return json({ ok: false, status: res.status }, 503);
      return json({ ok: true, timestamp: new Date().toISOString() }, 200);
    } catch {
      return json({ ok: false, error: 'unavailable' }, 503);
    }
  },
};
