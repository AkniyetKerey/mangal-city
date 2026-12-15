import {
  checkSameOrigin,
  cleanStr,
  getEnv,
  json,
  sbFetch,
  sessionCookie,
  slugify,
  verifyAdminSession,
} from './_supabase.js';

async function readJson(request) {
  try {
    const text = await request.text();
    if (Buffer.byteLength(text) > 128000) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function handleLogin(request) {
  const { url, publishableKey, adminIds } = getEnv();
  if (!url || !publishableKey || !adminIds.length) {
    return json({ error: 'not_configured' }, 503);
  }
  const body = await readJson(request);
  const email = cleanStr(body?.email, 200);
  const password = String(body?.password ?? '').slice(0, 256);
  if (!email || !password) return json({ error: 'invalid_credentials' }, 400);

  const authRes = await fetch(new URL('/auth/v1/token?grant_type=password', url), {
    method: 'POST',
    headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(8000),
  });

  if (authRes.status === 429) return json({ error: 'rate_limited' }, 429);
  if (authRes.status >= 500) return json({ error: 'unavailable' }, 503);
  if (!authRes.ok) return json({ error: 'unauthorized' }, 401);

  const session = await authRes.json();
  if (!session?.user?.id || !adminIds.includes(session.user.id)) {
    return json({ error: 'forbidden' }, 403);
  }

  return json(
    { ok: true, email: session.user.email },
    200,
    { 'Set-Cookie': sessionCookie(session.access_token, Math.min(session.expires_in || 3600, 3600 * 8)) }
  );
}

async function loadAllData() {
  const { secretKey } = getEnv();
  const [catsRes, itemsRes, settingsRes] = await Promise.all([
    sbFetch('/rest/v1/menu_categories?order=sort_order.asc,id.asc', secretKey),
    sbFetch('/rest/v1/menu_items?order=sort_order.asc,id.asc', secretKey),
    sbFetch('/rest/v1/site_settings?id=eq.1&limit=1', secretKey),
  ]);
  if (!catsRes.ok || !itemsRes.ok) return null;
  const [categories, items, settingsRows] = await Promise.all([
    catsRes.json(),
    itemsRes.json(),
    settingsRes.ok ? settingsRes.json() : [],
  ]);
  return { categories, items, settings: settingsRows[0] || null };
}

function sanitizeVariants(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v, idx) => ({
      id: cleanStr(v?.id, 40) || `v-${idx + 1}`,
      label: cleanStr(v?.label, 60),
      price: Math.max(0, Math.round(Number(v?.price) || 0)),
    }))
    .filter(v => v.label)
    .slice(0, 16);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const action = url.searchParams.get('action') || '';

    if (request.method !== 'GET' && !checkSameOrigin(request)) {
      return json({ error: 'forbidden' }, 403);
    }

    if (request.method === 'POST' && action === 'login') {
      return await handleLogin(request);
    }

    if (request.method === 'POST' && action === 'logout') {
      return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
    }

    const auth = await verifyAdminSession(request);
    if (!auth.ok) {
      return json({ error: auth.status === 503 ? 'unavailable' : 'unauthorized' }, auth.status);
    }

    const { secretKey } = getEnv();
    if (!secretKey) return json({ error: 'not_configured' }, 503);

    try {
      if (request.method === 'GET' && (action === '' || action === 'data')) {
        const data = await loadAllData();
        if (!data) return json({ error: 'db_error' }, 503);
        return json({ ok: true, user: { email: auth.user.email }, ...data });
      }

      if (request.method !== 'POST') {
        return json({ error: 'method_not_allowed' }, 405);
      }

      const body = await readJson(request);
      if (!body || typeof body !== 'object') return json({ error: 'invalid_body' }, 400);

      /* ---------- SAVE ITEM (CREATE / UPDATE) ---------- */
      if (action === 'save-item') {
        const name = cleanStr(body.name, 140);
        const categoryId = cleanStr(body.category_id, 60);
        const variants = sanitizeVariants(body.variants);
        const rawPrice = Math.max(0, Math.round(Number(body.price) || 0));
        const price = variants.length ? Math.min(...variants.map(v => v.price)) : rawPrice;
        if (!name || !categoryId) return json({ error: 'missing_fields' }, 400);

        const id = cleanStr(body.id, 60) || slugify(name, 'dish');
        const record = {
          id,
          category_id: categoryId,
          name,
          description: cleanStr(body.description, 1000),
          price,
          unit: cleanStr(body.unit, 60),
          image_url: cleanStr(body.image_url, 600) || 'assets/img/shashlik-lamb.jpg',
          variants,
          is_hit: Boolean(body.is_hit),
          is_available: body.is_available !== false,
          sort_order: Math.max(0, Math.round(Number(body.sort_order) || 100)),
        };

        const res = await sbFetch('/rest/v1/menu_items?on_conflict=id', secretKey, {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
          body: JSON.stringify(record),
        });
        if (!res.ok) {
          const detail = await res.text().catch(() => '');
          return json({ error: 'save_failed', detail }, 502);
        }
        const [saved] = await res.json();
        return json({ ok: true, item: saved });
      }

      /* ---------- QUICK TOGGLE (FREEZE / UNFREEZE / HIT) ---------- */
      if (action === 'toggle-item') {
        const id = cleanStr(body.id, 60);
        if (!id) return json({ error: 'missing_id' }, 400);
        const patch = {};
        if (typeof body.is_available === 'boolean') patch.is_available = body.is_available;
        if (typeof body.is_hit === 'boolean') patch.is_hit = body.is_hit;
        if (typeof body.price === 'number' && Number.isFinite(body.price)) {
          patch.price = Math.max(0, Math.round(body.price));
        }
        if (!Object.keys(patch).length) return json({ error: 'nothing_to_update' }, 400);

        const res = await sbFetch(`/rest/v1/menu_items?id=eq.${encodeURIComponent(id)}`, secretKey, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) return json({ error: 'update_failed' }, 502);
        const [updated] = await res.json();
        return json({ ok: true, item: updated });
      }

      /* ---------- DELETE ITEM ---------- */
      if (action === 'delete-item') {
        const id = cleanStr(body.id, 60);
        if (!id) return json({ error: 'missing_id' }, 400);
        const res = await sbFetch(`/rest/v1/menu_items?id=eq.${encodeURIComponent(id)}`, secretKey, {
          method: 'DELETE',
        });
        if (!res.ok) return json({ error: 'delete_failed' }, 502);
        return json({ ok: true, id });
      }

      /* ---------- SAVE CATEGORY (CREATE / UPDATE) ---------- */
      if (action === 'save-category') {
        const nameRu = cleanStr(body.name_ru, 80);
        const nameKz = cleanStr(body.name_kz, 80) || nameRu;
        if (!nameRu) return json({ error: 'missing_fields' }, 400);
        const id = cleanStr(body.id, 60) || slugify(nameRu, 'cat');

        const record = {
          id,
          name_ru: nameRu,
          name_kz: nameKz,
          image_url: cleanStr(body.image_url, 600) || 'assets/img/combo-platter.jpg',
          sort_order: Math.max(0, Math.round(Number(body.sort_order) || 100)),
          is_active: body.is_active !== false,
        };

        const res = await sbFetch('/rest/v1/menu_categories?on_conflict=id', secretKey, {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
          body: JSON.stringify(record),
        });
        if (!res.ok) return json({ error: 'save_failed' }, 502);
        const [saved] = await res.json();
        return json({ ok: true, category: saved });
      }

      /* ---------- DELETE CATEGORY ---------- */
      if (action === 'delete-category') {
        const id = cleanStr(body.id, 60);
        if (!id) return json({ error: 'missing_id' }, 400);
        const res = await sbFetch(`/rest/v1/menu_categories?id=eq.${encodeURIComponent(id)}`, secretKey, {
          method: 'DELETE',
        });
        if (!res.ok) return json({ error: 'delete_failed' }, 502);
        return json({ ok: true, id });
      }

      /* ---------- SAVE RESTAURANT SETTINGS ---------- */
      if (action === 'save-settings') {
        const record = {
          id: 1,
          whatsapp_phone: cleanStr(body.whatsapp_phone, 20).replace(/\D/g, '') || '77761121005',
          phone_primary: cleanStr(body.phone_primary, 30) || '+7 776 112 1005',
          phone_secondary: cleanStr(body.phone_secondary, 30) || '+7 778 127 7136',
          address_ru: cleanStr(body.address_ru, 120) || '27-й микрорайон, 71',
          address_kz: cleanStr(body.address_kz, 120) || '27-ші шағын аудан, 71',
          hours: cleanStr(body.hours, 40) || '11:00 – 23:00',
          delivery_threshold: Math.max(0, Math.round(Number(body.delivery_threshold) || 5000)),
          delivery_fee_standard: Math.max(0, Math.round(Number(body.delivery_fee_standard) || 800)),
          delivery_fee_discounted: Math.max(0, Math.round(Number(body.delivery_fee_discounted) || 500)),
          updated_at: new Date().toISOString(),
        };

        const res = await sbFetch('/rest/v1/site_settings?on_conflict=id', secretKey, {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
          body: JSON.stringify(record),
        });
        if (!res.ok) return json({ error: 'save_failed' }, 502);
        const [saved] = await res.json();
        return json({ ok: true, settings: saved });
      }

      return json({ error: 'unknown_action' }, 400);
    } catch {
      return json({ error: 'unavailable' }, 503);
    }
  },
};
