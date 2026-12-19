import { getAdminAuthHeaders, getProductionApiUrl } from './apiConfig';

export interface LiveTrafficPageStat {
  path: string;
  title: string;
  portal: string;
  count: number;
}

export interface LiveTrafficSourceStat {
  source: string;
  count: number;
}

export interface LiveTrafficLocationStat {
  location: string;
  count: number;
}

export interface LiveTrafficMinutePoint {
  label: string;
  pageViews: number;
  visitors: number;
}

export interface LiveTrafficSession {
  shortId: string;
  path: string;
  title: string;
  portal: string;
  deviceType: string;
  browserOs: string;
  source: string;
  location: string;
  cartCount: number;
  isCheckout: boolean;
  isAuthenticated: boolean;
  secondsAgo: number;
  durationSeconds: number;
}

export interface LiveTrafficEvent {
  id: string;
  shortId: string;
  action: string;
  path: string;
  title: string;
  portal: string;
  deviceType: string;
  location: string;
  timestamp: string;
}

export interface LiveTrafficSnapshot {
  success: boolean;
  activeWindowSeconds: number;
  visitorsRightNow: number;
  activeLast60s: number;
  activeCarts: number;
  activeCheckouts: number;
  todayDateIst: string;
  todayUniqueVisitors: number;
  todayPageViews: number;
  todayPeakVisitors: number;
  todayPeakTime: string | null;
  todayOrders: number;
  todayRevenue: number;
  topActivePages: LiveTrafficPageStat[];
  deviceBreakdown: {
    Desktop: number;
    Mobile: number;
    Tablet: number;
    [key: string]: number;
  };
  portalBreakdown: Record<string, number>;
  trafficSources: LiveTrafficSourceStat[];
  topLocations: LiveTrafficLocationStat[];
  minuteActivity: LiveTrafficMinutePoint[];
  activeSessions: LiveTrafficSession[];
  recentEvents: LiveTrafficEvent[];
  serverTimestamp: string;
}

const VISITOR_ID_KEY = 'km_live_vid';
const SESSION_ID_KEY = 'km_live_sid';
const SOURCE_KEY = 'km_live_src';

const generateId = (prefix: string): string => {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
};

const getVisitorId = (): string => {
  if (typeof window === 'undefined') return 'srv_vid';
  try {
    let vid = window.localStorage.getItem(VISITOR_ID_KEY);
    if (!vid) {
      vid = generateId('v');
      window.localStorage.setItem(VISITOR_ID_KEY, vid);
    }
    return vid;
  } catch {
    return generateId('v');
  }
};

const getSessionId = (): string => {
  if (typeof window === 'undefined') return 'srv_sid';
  try {
    let sid = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (!sid) {
      sid = generateId('s');
      window.sessionStorage.setItem(SESSION_ID_KEY, sid);
    }
    return sid;
  } catch {
    return generateId('s');
  }
};

const detectDeviceType = (): 'Mobile' | 'Tablet' | 'Desktop' => {
  if (typeof window === 'undefined') return 'Desktop';
  const w = window.innerWidth || 1280;
  if (w < 640) return 'Mobile';
  if (w < 1024) return 'Tablet';
  return 'Desktop';
};

const detectTrafficSource = (): string => {
  if (typeof window === 'undefined') return 'Direct';
  try {
    const cached = window.sessionStorage.getItem(SOURCE_KEY);
    if (cached) return cached;

    let detected = 'Direct';
    const ref = (document.referrer || '').toLowerCase();
    const params = new URLSearchParams(window.location.search || '');
    const utmSource = params.get('utm_source');

    if (utmSource) {
      detected = utmSource.charAt(0).toUpperCase() + utmSource.slice(1).slice(0, 24);
    } else if (ref) {
      if (ref.includes('google.')) detected = 'Google Search';
      else if (ref.includes('bing.')) detected = 'Bing Search';
      else if (ref.includes('whatsapp') || ref.includes('wa.me')) detected = 'WhatsApp';
      else if (ref.includes('instagram.')) detected = 'Instagram';
      else if (ref.includes('facebook.') || ref.includes('fb.')) detected = 'Facebook';
      else if (ref.includes('linkedin.')) detected = 'LinkedIn';
      else if (ref.includes('youtube.')) detected = 'YouTube';
      else if (ref.includes('kognitiminds.com')) detected = 'Direct';
      else {
        try {
          detected = new URL(document.referrer).hostname.replace(/^www\./, '');
        } catch {
          detected = 'Referral';
        }
      }
    }

    window.sessionStorage.setItem(SOURCE_KEY, detected);
    return detected;
  } catch {
    return 'Direct';
  }
};

const getTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
};

export interface TrafficPingInput {
  path: string;
  title: string;
  portal: string;
  cartCount: number;
  isCheckout: boolean;
  isAuthenticated: boolean;
  eventType?: 'page_view' | 'heartbeat' | 'leave';
}

class LiveTrafficService {
  private lastPingMs = 0;

  async sendPing(input: TrafficPingInput): Promise<void> {
    if (typeof window === 'undefined') return;
    const cleanPath = (input.path || '/').trim() || '/';
    if (cleanPath.toLowerCase().startsWith('/admin')) return;

    const now = Date.now();
    if (input.eventType === 'heartbeat' && now - this.lastPingMs < 8000) {
      return;
    }
    this.lastPingMs = now;

    const payload = {
      sessionId: getSessionId(),
      visitorId: getVisitorId(),
      path: cleanPath,
      title: input.title || document.title || 'Kogniti Minds',
      portal: input.portal || 'B2C',
      deviceType: detectDeviceType(),
      source: detectTrafficSource(),
      cartCount: Math.max(0, Number(input.cartCount || 0)),
      isCheckout: Boolean(input.isCheckout),
      isAuthenticated: Boolean(input.isAuthenticated),
      timezone: getTimezone(),
      eventType: input.eventType || 'heartbeat',
      leaving: input.eventType === 'leave',
    };

    const url = getProductionApiUrl('/api/live-traffic.php?action=ping');

    if (input.eventType === 'leave' && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([JSON.stringify(payload)], { type: 'text/plain;charset=UTF-8' });
        navigator.sendBeacon(url, blob);
        return;
      } catch {
        // fallback below
      }
    }

    try {
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: input.eventType === 'leave',
      });
    } catch {
      // Non-blocking background telemetry
    }
  }

  async getAdminLiveSnapshot(): Promise<LiveTrafficSnapshot> {
    const url = getProductionApiUrl(`/api/live-traffic.php?action=snapshot&_t=${Date.now()}`);
    const res = await fetch(url, {
      method: 'GET',
      headers: getAdminAuthHeaders(),
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || 'Unable to fetch live traffic metrics.');
    }
    return data as LiveTrafficSnapshot;
  }
}

export const liveTrafficService = new LiveTrafficService();
