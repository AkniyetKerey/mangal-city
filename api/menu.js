import { getEnv, json, sbFetch } from './_supabase.js';

export default {
  async fetch(request) {
    if (request.method !== 'GET') {
      return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
    }

    const { url, secretKey } = getEnv();
    if (!url || !secretKey) {
      return json({ error: 'not_configured' }, 503);
    }

    try {
      const [catsRes, itemsRes, settingsRes] = await Promise.all([
        sbFetch('/rest/v1/menu_categories?is_active=eq.true&order=sort_order.asc,id.asc', secretKey),
        sbFetch('/rest/v1/menu_items?order=sort_order.asc,id.asc', secretKey),
        sbFetch('/rest/v1/site_settings?id=eq.1&limit=1', secretKey),
      ]);

      if (!catsRes.ok || !itemsRes.ok) {
        return json({ error: 'db_unavailable' }, 503);
      }

      const [catsRaw, itemsRaw, settingsRaw] = await Promise.all([
        catsRes.json(),
        itemsRes.json(),
        settingsRes.ok ? settingsRes.json() : [],
      ]);

      const categories = catsRaw.map(c => ({
        id: c.id,
        name: { ru: c.name_ru, kz: c.name_kz },
        image: c.image_url,
        sortOrder: c.sort_order,
      }));

      const activeCatIds = new Set(categories.map(c => c.id));
      const items = itemsRaw
        .filter(i => activeCatIds.has(i.category_id))
        .map(i => ({
          id: i.id,
          category: i.category_id,
          name: i.name,
          desc: i.description || '',
          price: Number(i.price) || 0,
          unit: i.unit || '',
          image: i.image_url,
          variants: Array.isArray(i.variants) && i.variants.length ? i.variants : undefined,
          hit: Boolean(i.is_hit),
          available: i.is_available !== false,
        }));

      const s = Array.isArray(settingsRaw) && settingsRaw[0] ? settingsRaw[0] : null;
      const settings = s
        ? {
            whatsappPhone: s.whatsapp_phone,
            phonePrimary: s.phone_primary,
            phoneSecondary: s.phone_secondary,
            address: { ru: s.address_ru, kz: s.address_kz },
            hours: s.hours,
            delivery: {
              threshold: Number(s.delivery_threshold) || 5000,
              feeStandard: Number(s.delivery_fee_standard) || 800,
              feeDiscounted: Number(s.delivery_fee_discounted) || 500,
            },
          }
        : null;

      return Response.json(
        { source: 'supabase', categories, items, settings },
        {
          status: 200,
          headers: { 'Cache-Control': 's-maxage=10, stale-while-revalidate=30' },
        }
      );
    } catch {
      return json({ error: 'unavailable' }, 503);
    }
  },
};
