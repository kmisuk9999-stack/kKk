/**
 * Offline licence check.
 *
 * A licence is `SV1.<base64url(payload)>.<base64url(r||s signature)>`, signed with
 * ECDSA P-256 / SHA-256. Verification uses WebCrypto only — no network call, so a
 * licence keeps working offline and buying one never reveals a device or a query.
 *
 * The key embedded below is the PRODUCTION signing key (rotated 2026-12-27 with
 * tools/rotate-keys.py). The matching private key lives only in tools/dev-keys/,
 * which is git-ignored and never published. Re-run tools/rotate-keys.py only
 * after re-issuing demo and buyer licences for the new key.
 */

export const LICENCE_PUBLIC_JWK = {
  kty: 'EC',
  crv: 'P-256',
  x: 'g_RKxGVnv13GC7_sLYqzAJuMs5xaV8qJd_QTzwT4lOA',
  y: '3LMVpgv7ebvjnOt1PjCbmLyI-FMEQF6lOhFx0A9ViWY',
};

const PRODUCT = 'sieve-pro';

/** A long-lived key signed with the production key — lets anyone try Pro in this build. */
export const DEMO_LICENCE = 'SV1.eyJleHAiOjE5NTE2MDQ5NzgsImlhdCI6MTc5NjA4NDk3OCwicCI6InNpZXZlLXBybyIsInN1YiI6ImRlbW9Ac2lldmUubG9jYWwiLCJ2IjoxfQ.OFTaVlITGz0_8KWO0Lefl2qsktdTASUKQRBlJkclc4z93fLG9X2T3AD49bNcyVwZP7lwfBNR1SMIfVUKieYF-Q';

/**
 * The two Gumroad products that sell Sieve Pro. A Gumroad licence key is checked with
 * Gumroad's public API once, when the buyer pastes it; only the key and the product id
 * are sent — never a file, a table name or a query.
 */
export const GUMROAD_PRODUCTS = [
  { id: 'eUuVW6uRLu_aOr4rSdVLWw==', name: 'Sieve Pro — Monthly', plan: 'monthly' },
  { id: 'ObJAOlAQp4evklVOUhcdnA==', name: 'Sieve Pro — Lifetime', plan: 'lifetime' },
];

export const GUMROAD_MONTHLY_URL = 'https://kismet43.gumroad.com/l/sieve-pro';
export const GUMROAD_LIFETIME_URL = 'https://kismet43.gumroad.com/l/sieve-pro-lifetime';

const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';
const GUMROAD_KEY = /^[0-9A-Z]{8}(?:-[0-9A-Z]{8}){3}$/i;

/** Gumroad licence keys look like 6F0E4C97-B72A4E69-A11BF6C4-AF6517E7. */
export function looksLikeGumroadKey(token) {
  return GUMROAD_KEY.test(String(token || '').trim());
}

/**
 * Verify a Gumroad licence key with Gumroad's verify API (CORS-open, public).
 * @returns {Promise<{ok:boolean, reason?:string, payload?:object}>}
 */
export async function verifyGumroadLicence(token, { fetchImpl = fetch } = {}) {
  const key = String(token || '').trim();
  if (!looksLikeGumroadKey(key)) {
    return { ok: false, reason: 'That does not look like a Gumroad licence key.' };
  }
  let lastMessage = '';
  for (const product of GUMROAD_PRODUCTS) {
    let data;
    try {
      const res = await fetchImpl(GUMROAD_VERIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          product_id: product.id,
          license_key: key,
          increment_uses_count: 'false',
        }),
      });
      data = await res.json();
    } catch {
      return { ok: false, reason: 'Gumroad could not be reached. Check your connection and press Apply key again.' };
    }
    if (!data || !data.success || !data.purchase) {
      if (data && data.message) lastMessage = data.message;
      continue;
    }
    const purchase = data.purchase;
    if (purchase.refunded) return { ok: false, reason: 'That licence was refunded.' };
    if (purchase.chargebacked || purchase.disputed) {
      return { ok: false, reason: 'That payment is disputed, so the licence is not active.' };
    }
    if (product.plan === 'monthly' && purchase.subscription_ended_at) {
      return { ok: false, reason: 'That monthly membership has ended. Resubscribe to switch Pro back on.' };
    }
    return {
      ok: true,
      payload: {
        v: 1,
        p: PRODUCT,
        sub: purchase.email || purchase.full_name || 'Gumroad customer',
        plan: product.plan,
        product: product.name,
        iat: purchase.created_at ? Math.floor(new Date(purchase.created_at).getTime() / 1000) : undefined,
      },
    };
  }
  return { ok: false, reason: lastMessage || 'Gumroad did not accept that licence key.' };
}

function b64urlToBytes(text) {
  const normalized = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodePayload(text) {
  try {
    const bytes = b64urlToBytes(text);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

/** @returns {Promise<{ok:boolean, reason?:string, payload?:object}>} */
export async function verifyLicence(token) {
  const trimmed = String(token || '').trim();
  if (!trimmed) return { ok: false, reason: 'Paste your Sieve licence key.' };
  const parts = trimmed.replace(/\s+/g, '').split('.');
  if (parts.length !== 3 || parts[0] !== 'SV1') {
    return { ok: false, reason: 'That does not look like a Sieve licence key (expected SV1.…)' };
  }
  const payload = decodePayload(parts[1]);
  if (!payload) return { ok: false, reason: 'The licence body is damaged.' };

  let key;
  try {
    key = await crypto.subtle.importKey('jwk', LICENCE_PUBLIC_JWK, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  } catch {
    return { ok: false, reason: 'This browser cannot verify licences (WebCrypto unavailable).' };
  }

  let valid = false;
  try {
    const body = b64urlToBytes(parts[1]);
    valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      b64urlToBytes(parts[2]),
      body,
    );
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: 'The licence signature is not valid.' };

  if (payload.p !== PRODUCT) return { ok: false, reason: 'This key belongs to a different product.' };
  if (payload.exp && payload.exp * 1000 < Date.now()) {
    return { ok: false, reason: `This licence expired on ${new Date(payload.exp * 1000).toISOString().slice(0, 10)}.`, payload };
  }
  return { ok: true, payload };
}

export function formatLicenceSummary(payload) {
  if (!payload) return '';
  const who = payload.sub || payload.email || 'licensed user';
  if (payload.plan === 'lifetime') return `${who} · lifetime licence`;
  if (payload.plan === 'monthly') return `${who} · monthly membership`;
  const expires = payload.exp ? new Date(payload.exp * 1000).toISOString().slice(0, 10) : 'never';
  return `${who} · expires ${expires}`;
}
