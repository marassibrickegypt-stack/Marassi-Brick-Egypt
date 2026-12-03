import { trackTelemetryEvent } from './tracker';
import type { TrackingMode } from '../types/marassi';

export type ConversionEventName =
  | 'quote_request'
  | 'whatsapp_click'
  | 'phone_click';

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown> | unknown[]>;
    gtag?: (...args: unknown[]) => void;
    __MARASSI_TRACKING__?: {
      mode?: TrackingMode;
      ga4Id?: string;
      gtmId?: string;
    };
  }
}

// Short-window deduplication map prevents accidental double clicks / multi-handler duplicate firing
const recentEventTimestamps = new Map<string, number>();
const DEDUPE_WINDOW_MS = 800;

export function trackConversionEvent(
  eventName: ConversionEventName,
  params: {
    location?: string;
    channel?: string;
    productId?: number | null;
    value?: number;
  } = {}
): void {
  if (typeof window === 'undefined') return;

  const dedupeKey = `${eventName}:${params.location || 'global'}:${params.channel || ''}:${params.productId ?? ''}`;
  const now = Date.now();
  const lastFiredAt = recentEventTimestamps.get(dedupeKey) ?? 0;
  if (now - lastFiredAt < DEDUPE_WINDOW_MS) {
    return;
  }
  recentEventTimestamps.set(dedupeKey, now);

  const eventId = `mb_${eventName}_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const mode: TrackingMode = window.__MARASSI_TRACKING__?.mode || 'ga4_only';

  const eventPayload = {
    event_id: eventId,
    event_category: 'conversion',
    page_location: window.location.href,
    page_path: window.location.pathname,
    ...(params.location ? { placement: params.location } : {}),
    ...(params.channel ? { channel: params.channel } : {}),
    ...(params.productId ? { product_id: params.productId } : {}),
    ...(typeof params.value === 'number' ? { value: params.value } : {}),
  };

  try {
    if (mode === 'gtm_only') {
      // Only push to dataLayer for Google Tag Manager (never also call gtag() to avoid duplicate GA4 events)
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: eventName,
        ...eventPayload,
      });
    } else if (typeof window.gtag === 'function') {
      // Direct GA4 gtag (gtag itself pushes to dataLayer under the hood)
      window.gtag('event', eventName, eventPayload);
    } else if (mode === 'ga4_and_gtm') {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: eventName,
        ...eventPayload,
      });
    }
  } catch {
    // Non-blocking analytics dispatch
  }

  // First-party Marassi Telemetry Mirror
  if (eventName === 'quote_request') {
    trackTelemetryEvent('form_submit', {
      slideIndex: 7,
      productId: params.productId ?? null,
    });
  } else {
    trackTelemetryEvent('cta_click', {
      slideIndex: eventName === 'whatsapp_click' ? 7 : 1,
      productId: params.productId ?? null,
    });
  }
}
