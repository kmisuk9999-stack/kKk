/**
 * Offline licence check.
 *
 * A licence is `SV1.<base64url(payload)>.<base64url(r||s signature)>`, signed with
 * ECDSA P-256 / SHA-256. Verification uses WebCrypto only — no network call, so a
 * licence keeps working offline and buying one never reveals a device or a query.
 *
 * The key embedded below is the DEVELOPMENT key (see tools/dev-keys/README.md).
 * Rotate it with `python3 tools/rotate-keys.py` before selling anything.
 */

export const LICENCE_PUBLIC_JWK = {
  kty: 'EC',
  crv: 'P-256',
  x: 'NvlEdJ27wi2m3J6aFi7g4J9UAuJ0eYDPqJcVMa4O6RA',
  y: '5lt007cMJ97pL0UEbyk_cIA_LivNnvlCWJ5p2mOWQSA',
};

const PRODUCT = 'sieve-pro';

/** A long-lived key signed with the development key — lets anyone try Pro in this build. */
export const DEMO_LICENCE = 'SV1.eyJleHAiOjE5NTE2MDQ5NzgsImlhdCI6MTc5NjA4NDk3OCwicCI6InNpZXZlLXBybyIsInN1YiI6ImRlbW9Ac2lldmUubG9jYWwiLCJ2IjoxfQ.OvYZMBGaSb82rb2C7UoMj71QysRC5U176KITTwEdbGtEEYwUdgSB6eI2eKFk-td1v5-2J5ML5E8MJdd2Mn-vHA';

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
  if (!trimmed) return { ok: false, reason: 'Paste the licence key from your purchase email.' };
  const parts = trimmed.replace(/\s+/g, '').split('.');
  if (parts.length !== 3 || parts[0] !== 'SV1') {
    return { ok: false, reason: 'That does not look like a Sieve licence key (expected SV1.…) ' };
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
  const expires = payload.exp ? new Date(payload.exp * 1000).toISOString().slice(0, 10) : 'never';
  return `${payload.sub || payload.email || 'licensed user'} · expires ${expires}`;
}
