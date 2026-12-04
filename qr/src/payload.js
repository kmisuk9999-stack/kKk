/* ==========================================================================
   Waypost — payload builders for each QR content type
   ========================================================================== */

function escapeWifi(value) {
  return String(value).replace(/([\\;,:"])/g, '\\$1');
}

function escapeVcard(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function compactNumber(value) {
  return String(value || '').replace(/[^\d+]/g, '');
}

const emailOk = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());

/**
 * @param {'link'|'text'|'wifi'|'email'|'sms'|'vcard'} type
 * @param {Record<string,string>} v
 * @returns {{text: string, error?: string}}
 */
export function buildPayload(type, v = {}) {
  switch (type) {
    case 'link': {
      const raw = String(v.url || '').trim();
      if (!raw) return { text: '', error: 'Paste a link to encode.' };
      const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
      try {
        const url = new URL(withScheme);
        if (!/^https?:$/.test(url.protocol)) return { text: '', error: 'Only http and https links can be encoded.' };
        return { text: url.toString() };
      } catch (_) {
        return { text: '', error: 'That does not look like a valid URL.' };
      }
    }
    case 'text': {
      const text = String(v.text || '');
      if (!text.trim()) return { text: '', error: 'Type the text to encode.' };
      return { text };
    }
    case 'wifi': {
      const ssid = String(v.ssid || '').trim();
      if (!ssid) return { text: '', error: 'The network name (SSID) is required.' };
      const auth = v.auth || 'WPA';
      const pass = String(v.password || '');
      if (auth !== 'nopass' && !pass) return { text: '', error: 'Add the password, or choose an open network.' };
      const hidden = v.hidden ? 'H:true;' : '';
      const payload = `WIFI:T:${auth};S:${escapeWifi(ssid)};${auth === 'nopass' ? '' : `P:${escapeWifi(pass)};`}${hidden};`;
      return { text: payload };
    }
    case 'email': {
      const to = String(v.to || '').trim();
      if (!emailOk(to)) return { text: '', error: 'Add a valid recipient address.' };
      const params = new URLSearchParams();
      if (v.subject) params.set('subject', v.subject);
      if (v.body) params.set('body', v.body);
      const query = params.toString();
      return { text: `mailto:${to}${query ? `?${query}` : ''}` };
    }
    case 'sms': {
      const number = compactNumber(v.number);
      if (number.replace(/\+/g, '').length < 5) return { text: '', error: 'Add a phone number with country code.' };
      return { text: `SMSTO:${number}:${String(v.message || '')}` };
    }
    case 'vcard': {
      if (!String(v.first || '').trim() && !String(v.last || '').trim() && !String(v.org || '').trim()) {
        return { text: '', error: 'A contact card needs at least a name or an organisation.' };
      }
      const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
      if (name) lines.push(`N:${escapeVcard(v.last || '')};${escapeVcard(v.first || '')};;;`);
      const full = [v.first, v.last].filter(Boolean).join(' ').trim();
      lines.push(`FN:${escapeVcard(full || v.org || '')}`);
      if (v.org) lines.push(`ORG:${escapeVcard(v.org)}`);
      if (v.title) lines.push(`TITLE:${escapeVcard(v.title)}`);
      if (v.phone) lines.push(`TEL;TYPE=CELL:${compactNumber(v.phone)}`);
      if (v.email) lines.push(`EMAIL:${escapeVcard(v.email)}`);
      if (v.url) lines.push(`URL:${escapeVcard(v.url)}`);
      lines.push('END:VCARD');
      return { text: lines.join('\r\n') };
    }
    default:
      return { text: '', error: 'Unknown content type.' };
  }
}

export const TYPE_HINTS = {
  link: 'https:// is added when the scheme is missing.',
  text: 'Plain text, up to about 2,900 bytes in a single code.',
  wifi: 'Phones offer to join the network; the password travels inside the code.',
  email: 'Opens a draft message with the recipient, subject and body filled in.',
  sms: 'Opens the messaging app with the number and text ready to send.',
  vcard: 'Most phones offer “Add contact” after scanning.',
};
