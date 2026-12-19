import React, { useState, useEffect } from 'react';
import {
  Activity,
  Users,
  ShoppingCart,
  CreditCard,
  ShoppingBag,
  Eye,
  Monitor,
  Smartphone,
  Tablet,
  Globe,
  RefreshCw,
  Pause,
  Play,
  Clock,
  TrendingUp,
  Layers,
  MapPin,
  ArrowUpRight,
} from 'lucide-react';
import { LiveTrafficSnapshot } from '../../services/liveTrafficService';

interface LiveTrafficPanelProps {
  snapshot: LiveTrafficSnapshot | null;
  loading: boolean;
  error: string | null;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onRefreshNow: () => void;
}

const formatDuration = (sec: number): string => {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
};

const formatAgo = (sec: number): string => {
  if (sec <= 3) return 'Just now';
  if (sec < 60) return `${sec}s ago`;
  return `${Math.floor(sec / 60)}m ago`;
};

const PORTAL_COLORS: Record<string, { bg: string; text: string; bar: string }> = {
  B2C: { bg: '#EFF6FF', text: '#1D4ED8', bar: '#2563EB' },
  B2B: { bg: '#F0FDF4', text: '#15803D', bar: '#16A34A' },
  'E-Books': { bg: '#FAF5F8', text: '#5B2C48', bar: '#5B2C48' },
  'Offline ERP': { bg: '#FEF3C7', text: '#B45309', bar: '#D97706' },
  Support: { bg: '#F1F5F9', text: '#334155', bar: '#64748B' },
};

export const LiveTrafficPanel: React.FC<LiveTrafficPanelProps> = ({
  snapshot,
  loading,
  error,
  autoRefresh,
  onToggleAutoRefresh,
  onRefreshNow,
}) => {
  const [portalFilter, setPortalFilter] = useState<string>('ALL');
  const [tickOffset, setTickOffset] = useState<number>(0);

  useEffect(() => {
    setTickOffset(0);
    if (!autoRefresh) return;
    const t = window.setInterval(() => {
      setTickOffset((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [snapshot?.serverTimestamp, autoRefresh]);

  const visitorsRightNow = snapshot?.visitorsRightNow ?? 0;
  const activeLast60s = snapshot?.activeLast60s ?? 0;
  const activeCarts = snapshot?.activeCarts ?? 0;
  const activeCheckouts = snapshot?.activeCheckouts ?? 0;
  const todayUnique = snapshot?.todayUniqueVisitors ?? 0;
  const todayViews = snapshot?.todayPageViews ?? 0;
  const todayPeak = snapshot?.todayPeakVisitors ?? 0;
  const todayOrders = snapshot?.todayOrders ?? 0;
  const todayRevenue = snapshot?.todayRevenue ?? 0;

  const totalDevices = Math.max(
    1,
    (snapshot?.deviceBreakdown?.Desktop ?? 0) +
      (snapshot?.deviceBreakdown?.Mobile ?? 0) +
      (snapshot?.deviceBreakdown?.Tablet ?? 0)
  );

  const minutePoints = snapshot?.minuteActivity || [];
  const maxMinuteViews = Math.max(1, ...minutePoints.map((m) => Math.max(m.pageViews, m.visitors)));

  const filteredSessions = (snapshot?.activeSessions || []).filter(
    (s) => portalFilter === 'ALL' || s.portal === portalFilter
  );

  const formattedLastUpdated = snapshot?.serverTimestamp
    ? new Date(snapshot.serverTimestamp).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <style>{`
        @keyframes kmLivePulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 10px rgba(16, 185, 129, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
        }
      `}</style>

      {/* Shopify Live View Dark Hero Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0B1120 0%, #172554 55%, #3B1830 100%)',
          borderRadius: '20px',
          padding: '1.75rem',
          color: '#FFFFFF',
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.2)',
        }}
      >
        <div className="flex items-center justify-between flex-wrap gap-4" style={{ marginBottom: '1.5rem' }}>
          <div className="flex items-center gap-3">
            <div
              style={{
                width: '14px',
                height: '14px',
                borderRadius: '999px',
                background: autoRefresh ? '#10B981' : '#F59E0B',
                animation: autoRefresh ? 'kmLivePulse 2s infinite' : 'none',
                flexShrink: 0,
              }}
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#FFFFFF' }}>
                  Live Website Traffic
                </h2>
                <span
                  style={{
                    background: 'rgba(16, 185, 129, 0.18)',
                    border: '1px solid rgba(16, 185, 129, 0.45)',
                    color: '#6EE7B7',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    padding: '0.18rem 0.6rem',
                    borderRadius: '999px',
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                  }}
                >
                  Admin Only · Live View
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: '#CBD5E1' }}>
                Real-time active visitors across Storefront, B2B, E-Books &amp; Offline Store ERP (5-minute active window · IST {snapshot?.todayDateIst || ''})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span style={{ fontSize: '0.76rem', color: '#94A3B8', marginRight: '0.35rem' }}>
              Updated: <strong style={{ color: '#E2E8F0' }}>{formattedLastUpdated}</strong>
            </span>
            <button
              type="button"
              onClick={onToggleAutoRefresh}
              className="btn btn-sm"
              style={{
                background: autoRefresh ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                color: autoRefresh ? '#A7F3D0' : '#FDE68A',
                border: `1px solid ${autoRefresh ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)'}`,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                borderRadius: '8px',
              }}
            >
              {autoRefresh ? <Pause size={13} /> : <Play size={13} />}
              {autoRefresh ? 'Live 2s Sync ON' : 'Paused'}
            </button>
            <button
              type="button"
              onClick={onRefreshNow}
              disabled={loading}
              className="btn btn-sm"
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.22)',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                borderRadius: '8px',
              }}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.16)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              color: '#FECACA',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              fontSize: '0.84rem',
              marginBottom: '1rem',
            }}
          >
            {error}
          </div>
        )}

        {/* Primary Live Counters Grid */}
        <div
          className="grid"
          style={{
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '1rem',
          }}
        >
          {/* Visitors Right Now */}
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              backdropFilter: 'blur(8px)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              borderRadius: '16px',
              padding: '1.25rem',
            }}
          >
            <div className="flex items-center justify-between" style={{ marginBottom: '0.45rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#CBD5E1', textTransform: 'uppercase' }}>
                Visitors Right Now
              </span>
              <Users size={18} style={{ color: '#34D399' }} />
            </div>
            <div style={{ fontSize: '2.5rem', fontWeight: 900, lineHeight: 1.05, color: '#FFFFFF' }}>
              {visitorsRightNow.toLocaleString('en-IN')}
            </div>
            <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: '0.55rem', fontSize: '0.75rem', color: '#A7F3D0' }}>
              <span>● {activeLast60s} active in last 60s</span>
              <span style={{ color: '#94A3B8' }}>• Peak today: {todayPeak}</span>
            </div>
          </div>

          {/* Active Carts & Checkouts (Live Customer Behavior) */}
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: '16px',
              padding: '1.25rem',
            }}
          >
            <div className="flex items-center justify-between" style={{ marginBottom: '0.45rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#CBD5E1', textTransform: 'uppercase' }}>
                Live Funnel Behavior
              </span>
              <ShoppingCart size={18} style={{ color: '#38BDF8' }} />
            </div>
            <div className="flex items-baseline gap-4" style={{ margin: '0.2rem 0' }}>
              <div>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#38BDF8' }}>{activeCarts}</div>
                <div style={{ fontSize: '0.72rem', color: '#CBD5E1' }}>Active Carts</div>
              </div>
              <div style={{ width: '1px', height: '32px', background: 'rgba(255,255,255,0.16)' }} />
              <div>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#FBBF24' }}>{activeCheckouts}</div>
                <div style={{ fontSize: '0.72rem', color: '#CBD5E1' }}>In Checkout</div>
              </div>
            </div>
            <div style={{ fontSize: '0.73rem', color: '#94A3B8', marginTop: '0.35rem' }}>
              Live shopper intent right now
            </div>
          </div>

          {/* Today's Total Sessions & Page Views */}
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: '16px',
              padding: '1.25rem',
            }}
          >
            <div className="flex items-center justify-between" style={{ marginBottom: '0.45rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#CBD5E1', textTransform: 'uppercase' }}>
                Traffic Today (IST)
              </span>
              <Eye size={18} style={{ color: '#C084FC' }} />
            </div>
            <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.1 }}>
              {todayViews.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: '0.76rem', color: '#E9D5FF', marginTop: '0.5rem' }}>
              {todayUnique.toLocaleString('en-IN')} unique visitors today
            </div>
          </div>

          {/* Live Orders & Sales Today */}
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: '16px',
              padding: '1.25rem',
            }}
          >
            <div className="flex items-center justify-between" style={{ marginBottom: '0.45rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#CBD5E1', textTransform: 'uppercase' }}>
                Sales Today (All Portals)
              </span>
              <ShoppingBag size={18} style={{ color: '#FDE047' }} />
            </div>
            <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.1 }}>
              ₹{todayRevenue.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: '0.76rem', color: '#FEF08A', marginTop: '0.5rem' }}>
              {todayOrders} orders placed today (B2C · B2B · E-Books)
            </div>
          </div>
        </div>
      </div>

      {/* Minute-by-Minute Activity Chart (Last 15 Minutes) */}
      <div className="card" style={{ padding: '1.5rem', background: '#FFFFFF', borderRadius: '16px' }}>
        <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginBottom: '1.25rem' }}>
          <div className="flex items-center gap-2">
            <Activity size={18} style={{ color: '#5B2C48' }} />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0F172A' }}>
              Page Views &amp; Activity — Last 15 Minutes
            </h3>
          </div>
          <span style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: 600 }}>
            Real-time minute buckets (IST)
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.max(1, minutePoints.length)}, minmax(0, 1fr))`,
            gap: '0.45rem',
            alignItems: 'end',
            height: '140px',
            paddingTop: '1rem',
            borderBottom: '1px solid #E2E8F0',
          }}
        >
          {minutePoints.map((pt, idx) => {
            const pct = Math.max(6, Math.round((pt.pageViews / maxMinuteViews) * 100));
            const isLatest = idx === minutePoints.length - 1;
            return (
              <div
                key={pt.label}
                title={`${pt.label} IST: ${pt.pageViews} views · ${pt.visitors} visitors`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  height: '100%',
                  gap: '0.25rem',
                }}
              >
                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: pt.pageViews > 0 ? '#0F172A' : '#CBD5E1' }}>
                  {pt.pageViews > 0 ? pt.pageViews : ''}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: '28px',
                    height: `${pt.pageViews > 0 ? pct : 6}%`,
                    background: isLatest
                      ? 'linear-gradient(180deg, #10B981 0%, #059669 100%)'
                      : pt.pageViews > 0
                      ? 'linear-gradient(180deg, #3B82F6 0%, #1D4ED8 100%)'
                      : '#E2E8F0',
                    borderRadius: '6px 6px 2px 2px',
                    transition: 'height 0.35s ease',
                  }}
                />
              </div>
            );
          })}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.max(1, minutePoints.length)}, minmax(0, 1fr))`,
            gap: '0.45rem',
            marginTop: '0.4rem',
          }}
        >
          {minutePoints.map((pt, idx) => (
            <div
              key={pt.label}
              style={{
                textAlign: 'center',
                fontSize: '0.65rem',
                color: idx === minutePoints.length - 1 ? '#059669' : '#64748B',
                fontWeight: idx === minutePoints.length - 1 ? 800 : 500,
              }}
            >
              {idx % 2 === 0 || idx === minutePoints.length - 1 ? pt.label : ''}
            </div>
          ))}
        </div>
      </div>

      {/* Breakdown Row: Active Pages, Devices & Portals, Traffic Sources & Locations */}
      <div
        className="grid"
        style={{
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {/* 1. Top Active Pages Right Now */}
        <div className="card" style={{ padding: '1.35rem', background: '#FFFFFF', borderRadius: '16px' }}>
          <div className="flex items-center justify-between" style={{ marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <TrendingUp size={17} style={{ color: '#2563EB' }} /> Active Pages Right Now
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600 }}>Live view</span>
          </div>
          {(snapshot?.topActivePages || []).length === 0 ? (
            <div style={{ padding: '1.5rem 0', textAlign: 'center', color: '#94A3B8', fontSize: '0.86rem' }}>
              No public visitors active in the last 5 minutes.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {(snapshot?.topActivePages || []).map((pg) => {
                const share = Math.round((pg.count / Math.max(1, visitorsRightNow)) * 100);
                const pStyle = PORTAL_COLORS[pg.portal] || PORTAL_COLORS.B2C;
                return (
                  <div key={pg.path}>
                    <div className="flex items-center justify-between gap-2" style={{ marginBottom: '0.25rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '0.84rem',
                            fontWeight: 700,
                            color: '#0F172A',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {pg.title}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{pg.path}</div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span
                          style={{
                            background: pStyle.bg,
                            color: pStyle.text,
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            padding: '0.12rem 0.45rem',
                            borderRadius: '6px',
                          }}
                        >
                          {pg.portal}
                        </span>
                        <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>{pg.count}</strong>
                      </div>
                    </div>
                    <div style={{ height: '6px', background: '#F1F5F9', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${share}%`, height: '100%', background: pStyle.bar, borderRadius: '999px' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Devices & Portal Split */}
        <div className="card" style={{ padding: '1.35rem', background: '#FFFFFF', borderRadius: '16px' }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Layers size={17} style={{ color: '#5B2C48' }} /> Devices &amp; Portals
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', marginBottom: '1.25rem' }}>
            {[
              { label: 'Mobile', count: snapshot?.deviceBreakdown?.Mobile ?? 0, icon: <Smartphone size={15} />, color: '#10B981' },
              { label: 'Desktop', count: snapshot?.deviceBreakdown?.Desktop ?? 0, icon: <Monitor size={15} />, color: '#2563EB' },
              { label: 'Tablet', count: snapshot?.deviceBreakdown?.Tablet ?? 0, icon: <Tablet size={15} />, color: '#8B5CF6' },
            ].map((d) => {
              const pct = visitorsRightNow > 0 ? Math.round((d.count / totalDevices) * 100) : 0;
              return (
                <div key={d.label}>
                  <div className="flex items-center justify-between" style={{ fontSize: '0.82rem', marginBottom: '0.25rem' }}>
                    <span className="flex items-center gap-1.5" style={{ fontWeight: 700, color: '#334155' }}>
                      {d.icon} {d.label}
                    </span>
                    <span style={{ fontWeight: 700, color: '#0F172A' }}>
                      {d.count} <span style={{ color: '#64748B', fontWeight: 500 }}>({pct}%)</span>
                    </span>
                  </div>
                  <div style={{ height: '7px', background: '#F1F5F9', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: d.color, borderRadius: '999px' }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '0.9rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.6rem' }}>
              Active Visitors by Portal
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(snapshot?.portalBreakdown || {}).map(([portal, count]) => {
                const c = PORTAL_COLORS[portal] || PORTAL_COLORS.B2C;
                return (
                  <span
                    key={portal}
                    style={{
                      background: c.bg,
                      color: c.text,
                      padding: '0.32rem 0.65rem',
                      borderRadius: '8px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}
                  >
                    {portal}: {count}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. Traffic Sources & Regions */}
        <div className="card" style={{ padding: '1.35rem', background: '#FFFFFF', borderRadius: '16px' }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Globe size={17} style={{ color: '#0D9488' }} /> Traffic Sources &amp; Regions
          </h3>

          <div style={{ marginBottom: '1.15rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
              Top Referrers
            </div>
            {(snapshot?.trafficSources || []).length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: '#94A3B8' }}>Waiting for visitor sessions...</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {(snapshot?.trafficSources || []).map((src) => (
                  <div
                    key={src.source}
                    className="flex items-center justify-between"
                    style={{ padding: '0.45rem 0.65rem', background: '#F8FAFC', borderRadius: '8px', fontSize: '0.82rem' }}
                  >
                    <span className="flex items-center gap-1.5" style={{ fontWeight: 600, color: '#1E293B' }}>
                      <ArrowUpRight size={13} style={{ color: '#0D9488' }} /> {src.source}
                    </span>
                    <strong style={{ color: '#0F172A' }}>{src.count}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '0.9rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
              Active Regions
            </div>
            <div className="flex flex-wrap gap-2">
              {(snapshot?.topLocations || []).length === 0 ? (
                <span style={{ fontSize: '0.8rem', color: '#94A3B8' }}>No active regions yet</span>
              ) : (
                (snapshot?.topLocations || []).map((loc) => (
                  <span
                    key={loc.location}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      background: '#F1F5F9',
                      color: '#334155',
                      padding: '0.28rem 0.6rem',
                      borderRadius: '8px',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                    }}
                  >
                    <MapPin size={12} style={{ color: '#5B2C48' }} /> {loc.location} ({loc.count})
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Active Visitor Sessions Table & Live Event Stream */}
      <div className="card" style={{ padding: '1.5rem', background: '#FFFFFF', borderRadius: '16px' }}>
        <div className="flex items-center justify-between flex-wrap gap-3" style={{ marginBottom: '1rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0F172A' }}>
              Currently Active Visitors ({filteredSessions.length})
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748B' }}>
              Live anonymized sessions currently browsing Kogniti Minds
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {['ALL', 'B2C', 'B2B', 'E-Books', 'Offline ERP', 'Support'].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPortalFilter(p)}
                className="btn btn-sm"
                style={{
                  padding: '0.32rem 0.7rem',
                  borderRadius: '8px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  background: portalFilter === p ? '#0F172A' : '#F1F5F9',
                  color: portalFilter === p ? '#FFFFFF' : '#475569',
                  border: 'none',
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <div
            style={{
              padding: '2.25rem 1rem',
              textAlign: 'center',
              background: '#F8FAFC',
              borderRadius: '12px',
              color: '#64748B',
              fontSize: '0.88rem',
            }}
          >
            No active customer sessions matching this filter in the last 5 minutes.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: '0.74rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Visitor</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Current Page</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Portal</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Cart / Checkout</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Device &amp; OS</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Source / Region</th>
                  <th style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>Activity</th>
                </tr>
              </thead>
              <tbody>
                {filteredSessions.map((sess) => {
                  const pStyle = PORTAL_COLORS[sess.portal] || PORTAL_COLORS.B2C;
                  return (
                    <tr key={sess.shortId + sess.path + sess.secondsAgo} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '0.7rem 0.75rem', fontWeight: 700, color: '#0F172A' }}>
                        <div className="flex items-center gap-2">
                          <span
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '999px',
                              background: sess.secondsAgo <= 60 ? '#10B981' : '#F59E0B',
                              display: 'inline-block',
                            }}
                          />
                          <span>Visitor #{sess.shortId}</span>
                        </div>
                        {sess.isAuthenticated && (
                          <span style={{ fontSize: '0.68rem', color: '#059669', fontWeight: 600 }}>Signed In</span>
                        )}
                      </td>
                      <td style={{ padding: '0.7rem 0.75rem' }}>
                        <div style={{ fontWeight: 700, color: '#1E293B' }}>{sess.title}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{sess.path}</div>
                      </td>
                      <td style={{ padding: '0.7rem 0.75rem' }}>
                        <span
                          style={{
                            background: pStyle.bg,
                            color: pStyle.text,
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '0.2rem 0.55rem',
                            borderRadius: '6px',
                          }}
                        >
                          {sess.portal}
                        </span>
                      </td>
                      <td style={{ padding: '0.7rem 0.75rem' }}>
                        {sess.isCheckout ? (
                          <span style={{ background: '#FEF3C7', color: '#B45309', fontWeight: 700, fontSize: '0.72rem', padding: '0.2rem 0.55rem', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <CreditCard size={12} /> Checking Out
                          </span>
                        ) : sess.cartCount > 0 ? (
                          <span style={{ background: '#E0F2FE', color: '#0369A1', fontWeight: 700, fontSize: '0.72rem', padding: '0.2rem 0.55rem', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <ShoppingCart size={12} /> {sess.cartCount} in cart
                          </span>
                        ) : (
                          <span style={{ color: '#94A3B8', fontSize: '0.76rem' }}>Browsing</span>
                        )}
                      </td>
                      <td style={{ padding: '0.7rem 0.75rem' }}>
                        <div style={{ fontWeight: 600, color: '#334155' }}>{sess.deviceType}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{sess.browserOs}</div>
                      </td>
                      <td style={{ padding: '0.7rem 0.75rem' }}>
                        <div style={{ fontWeight: 600, color: '#334155' }}>{sess.source}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{sess.location}</div>
                      </td>
                      <td style={{ padding: '0.7rem 0.75rem', textAlign: 'right' }}>
                        <div style={{ fontWeight: 700, color: sess.secondsAgo + tickOffset <= 60 ? '#059669' : '#64748B' }}>
                          {formatAgo(sess.secondsAgo + tickOffset)}
                        </div>
                        <div style={{ fontSize: '0.71rem', color: '#94A3B8', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                          <Clock size={11} /> {formatDuration(sess.durationSeconds + tickOffset)} on site
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
