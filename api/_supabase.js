export const COOKIE_NAME = 'mangal_admin';

export function json(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}

export function getEnv() {
  const rawUrl = process.env.SUPABASE_URL?.trim() || '';
  const url = rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  return {
    url,
    secretKey: process.env.SUPABASE_SECRET_KEY?.trim() || '',
    publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || '',
    adminIds: (process.env.ADMIN_USER_ID || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  };
}

export function authHeaders(key) {
  // Legacy JWT keys (eyJ...) also use Authorization: Bearer; new sb_secret_ / sb_publishable_ keys use apikey only.
  return key.startsWith('eyJ')
    ? { apikey: key, Authorization: `Bearer ${key}` }
    : { apikey: key };
}

export function sbFetch(path, key, init = {}) {
  const { url } = getEnv();
  return fetch(new URL(path, url), {
    ...init,
    headers: {
      ...authHeaders(key),
      'Content-Type': 'application/json',
      ...init.headers,
    },
    signal: AbortSignal.timeout(9000),
  });
}

export function sessionCookie(value, maxAgeSeconds) {
  return `${COOKIE_NAME}=${value}; Max-Age=${maxAgeSeconds}; Path=/api; HttpOnly; Secure; SameSite=Strict`;
}

export function readCookie(request, name = COOKIE_NAME) {
  const raw = request.headers.get('Cookie') || '';
  const match = raw.split(/;\s*/).find(part => part.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : '';
}

export async function verifyAdminSession(request) {
  const { url, publishableKey, adminIds } = getEnv();
  const token = readCookie(request);
  if (!url || !publishableKey || !token || !adminIds.length) {
    return { ok: false, status: 401 };
  }

  try {
    const authRes = await fetch(new URL('/auth/v1/user', url), {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(7000),
    });
    if (authRes.status >= 500 || authRes.status === 429) {
      return { ok: false, status: 503 };
    }
    if (!authRes.ok) {
      return { ok: false, status: 401 };
    }
    const user = await authRes.json();
    if (!user?.id || !adminIds.includes(user.id)) {
      return { ok: false, status: 403 };
    }
    return { ok: true, user };
  } catch {
    return { ok: false, status: 503 };
  }
}

export function checkSameOrigin(request) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  return origin === url.origin;
}

export function cleanStr(value, max) {
  return String(value ?? '').replaceAll('\u0000', '').trim().slice(0, max);
}

export function slugify(value, prefix = 'item') {
  const map = {
    а: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'y', і: 'i', к: 'k', қ: 'q', л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o',
    ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'u', ү: 'u', ф: 'f', х: 'h',
    һ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e',
    ә: 'a', ю: 'yu', я: 'ya',
  };
  const base = String(value || '')
    .toLowerCase()
    .split('')
    .map(ch => (ch in map ? map[ch] : ch))
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${base || prefix}-${rand}`;
}
