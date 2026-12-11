import { RedirectRecord } from '../types';

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * Normalizes a phone number into E.164 digits (without leading '+').
 * Automatically prepends Brazil country code '55' when 10 or 11 digits are provided.
 */
export function normalizePhoneDigits(raw: string, defaultCountryCode = '55'): string {
  const digits = digitsOnly(raw);
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `${defaultCountryCode}${digits}`;
  }
  return digits.slice(0, 20);
}

export function isValidPhoneDigits(digits: string): boolean {
  return /^[0-9]{8,20}$/.test(digits);
}

export function isValidSlugFormat(slug: string): boolean {
  return /^[a-z0-9-]{2,64}$/.test(slug);
}

export function slugifyText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function maskBrazilianPhoneInput(raw: string): string {
  const digits = digitsOnly(raw).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function formatPhoneDisplay(digits: string): string {
  const clean = digitsOnly(digits);
  if (clean.startsWith('55') && clean.length === 13) {
    return `+55 (${clean.slice(2, 4)}) ${clean.slice(4, 9)}-${clean.slice(9, 13)}`;
  }
  if (clean.startsWith('55') && clean.length === 12) {
    return `+55 (${clean.slice(2, 4)}) ${clean.slice(4, 8)}-${clean.slice(8, 12)}`;
  }
  if (clean.length === 11) {
    return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7, 11)}`;
  }
  if (clean.length === 10) {
    return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6, 10)}`;
  }
  return clean ? `+${clean}` : '—';
}

export async function sha256Hex(value: string): Promise<string> {
  const normalized = value.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateEventId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `zap_${Date.now()}_${rand}`;
}

export function buildWhatsAppUrl(
  destinationPhone: string,
  defaultMessage: string,
  _leadPhone?: string,
  leadName?: string
): string {
  const dest = digitsOnly(destinationPhone);
  let text = defaultMessage.trim();
  if (leadName && leadName.trim()) {
    text = text
      ? `${text}\n\nMe chamo ${leadName.trim()}`
      : `Olá! Me chamo ${leadName.trim()}.`;
  }
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${dest}${query}`;
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

function ensureFbqLoaded(): void {
  if (typeof window === 'undefined' || window.fbq) return;
  const n = function (...args: unknown[]) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fn = n as any;
    if (fn.callMethod) {
      fn.callMethod(...args);
    } else {
      fn.queue.push(args);
    }
  } as unknown as {
    (...args: unknown[]): void;
    push: (...args: unknown[]) => number;
    loaded: boolean;
    version: string;
    queue: unknown[];
  };
  n.push = n as unknown as (...args: unknown[]) => number;
  n.loaded = true;
  n.version = '2.0';
  n.queue = [];
  window.fbq = n;
  if (!window._fbq) window._fbq = n;

  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(script);
}

export function fireMetaPixelEvent(params: {
  pixelId: string;
  eventName: string;
  eventId: string;
  phoneDigits?: string;
  linkTitle: string;
  linkSlug: string;
}): boolean {
  const cleanPixelId = digitsOnly(params.pixelId);
  if (!cleanPixelId) return false;
  try {
    ensureFbqLoaded();
    if (!window.fbq) return false;
    const advancedMatching: Record<string, string> = {};
    if (params.phoneDigits && isValidPhoneDigits(params.phoneDigits)) {
      advancedMatching.ph = params.phoneDigits;
    }
    window.fbq('init', cleanPixelId, advancedMatching);
    window.fbq(
      'track',
      params.eventName || 'Lead',
      {
        content_name: params.linkTitle,
        content_category: 'whatsapp_redirect',
        content_ids: [params.linkSlug],
      },
      { eventID: params.eventId }
    );
    return true;
  } catch {
    return false;
  }
}

export function formatRecordDate(record: RedirectRecord): string {
  if (!record.createdAt || typeof record.createdAt.toDate !== 'function') {
    return 'Agora';
  }
  return record.createdAt.toDate().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '').replace(/"/g, '""');
  return `"${safe}"`;
}

export function generateMetaCsv(
  records: RedirectRecord[],
  mode: 'audience_raw' | 'audience_hashed' | 'offline_events'
): string {
  if (mode === 'audience_raw') {
    const header = ['phone', 'fn', 'country', 'link_slug', 'utm_source', 'utm_campaign', 'event_time'];
    const rows = records.map((r) => {
      const unixTime = r.createdAt?.toDate ? Math.floor(r.createdAt.toDate().getTime() / 1000) : Math.floor(Date.now() / 1000);
      return [
        escapeCsvCell(r.phoneNumber),
        escapeCsvCell(r.leadName),
        escapeCsvCell('BR'),
        escapeCsvCell(r.linkSlug),
        escapeCsvCell(r.utmSource),
        escapeCsvCell(r.utmCampaign),
        escapeCsvCell(String(unixTime)),
      ].join(',');
    });
    return [header.join(','), ...rows].join('\n');
  }

  if (mode === 'audience_hashed') {
    const header = ['phone', 'country', 'event_id', 'utm_campaign'];
    const rows = records.map((r) =>
      [
        escapeCsvCell(r.phoneSha256),
        escapeCsvCell('BR'),
        escapeCsvCell(r.eventId),
        escapeCsvCell(r.utmCampaign),
      ].join(',')
    );
    return [header.join(','), ...rows].join('\n');
  }

  // offline_events
  const header = ['match_keys.phone', 'event_name', 'event_time', 'event_id', 'fbc', 'custom_data.link_slug', 'custom_data.utm_campaign'];
  const rows = records.map((r) => {
    const unixTime = r.createdAt?.toDate ? Math.floor(r.createdAt.toDate().getTime() / 1000) : Math.floor(Date.now() / 1000);
    const fbc = r.fbclid ? `fb.1.${unixTime}.${r.fbclid}` : '';
    return [
      escapeCsvCell(r.phoneSha256),
      escapeCsvCell(r.metaEventName),
      escapeCsvCell(String(unixTime)),
      escapeCsvCell(r.eventId),
      escapeCsvCell(fbc),
      escapeCsvCell(r.linkSlug),
      escapeCsvCell(r.utmCampaign),
    ].join(',');
  });
  return [header.join(','), ...rows].join('\n');
}

export function buildMetaCapiPayload(records: RedirectRecord[]) {
  return {
    data: records.map((r) => {
      const unixTime = r.createdAt?.toDate ? Math.floor(r.createdAt.toDate().getTime() / 1000) : Math.floor(Date.now() / 1000);
      const userData: Record<string, unknown> = {
        ph: [r.phoneSha256],
      };
      if (r.fbclid) {
        userData.fbc = `fb.1.${unixTime}.${r.fbclid}`;
      }
      return {
        event_name: r.metaEventName || 'Lead',
        event_time: unixTime,
        event_id: r.eventId,
        action_source: 'website',
        user_data: userData,
        custom_data: {
          link_slug: r.linkSlug,
          link_title: r.linkTitle,
          utm_source: r.utmSource || undefined,
          utm_medium: r.utmMedium || undefined,
          utm_campaign: r.utmCampaign || undefined,
        },
      };
    }),
  };
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
