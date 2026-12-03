export type TelemetryEventType =
  | 'page_view'
  | 'slide_view'
  | 'product_inspect'
  | 'calculator_used'
  | 'cta_click'
  | 'form_submit';

function getSessionId(): string {
  if (typeof window === 'undefined') return 'ssr';
  const existing = window.sessionStorage.getItem('mb_sid');
  if (existing) return existing;
  const created = `mb_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
  window.sessionStorage.setItem('mb_sid', created);
  return created;
}

function getDeviceType(): string {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent;
  if (/Mobi|Android|iPhone/i.test(ua)) return 'Mobile';
  if (/iPad|Tablet/i.test(ua)) return 'Tablet';
  return 'Desktop';
}

function getBrowserName(): string {
  if (typeof navigator === 'undefined') return 'Chrome';
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  return 'Other';
}

function getReferrerSource(): string {
  if (typeof document === 'undefined' || !document.referrer) return 'Direct';
  try {
    const url = new URL(document.referrer);
    if (url.hostname.includes('google')) return 'Organic Search';
    if (url.hostname.includes('facebook') || url.hostname.includes('instagram')) {
      return 'Social';
    }
    return url.hostname;
  } catch {
    return 'Direct';
  }
}

export function getTelemetrySessionId(): string {
  return getSessionId();
}

export function trackTelemetryEvent(
  eventType: TelemetryEventType,
  options: {
    slideIndex?: number;
    productId?: number | null;
    durationMs?: number;
  } = {}
) {
  if (typeof window === 'undefined') return;
  const sessionId = getSessionId();
  const payload = {
    sessionId,
    visitorHash: sessionId,
    eventType,
    slideIndex: options.slideIndex ?? 1,
    productId: options.productId ?? null,
    deviceType: getDeviceType(),
    browser: getBrowserName(),
    country: 'Egypt',
    city: 'Alexandria / North Coast',
    referrer: getReferrerSource(),
    durationMs: Math.round(options.durationMs ?? 0),
  };

  try {
    const json = JSON.stringify(payload);
    if (navigator.sendBeacon && eventType === 'slide_view') {
      const blob = new Blob([json], { type: 'application/json' });
      navigator.sendBeacon('/api/public/analytics', blob);
      return;
    }
    fetch('/api/public/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: json,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-blocking telemetry
  }
}
