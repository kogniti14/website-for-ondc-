import React from 'react';
import { Wrench, Lock, ShieldCheck, Clock } from 'lucide-react';
import { MaintenanceSettings } from '../../types';

interface MaintenancePageProps {
  maintenance: MaintenanceSettings;
  onOpenAdminLogin: () => void;
}

export const MaintenancePage: React.FC<MaintenancePageProps> = ({
  maintenance,
  onOpenAdminLogin,
}) => {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(145deg, #0B2348 0%, #1E1B4B 52%, #5B2C48 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1.25rem',
        color: '#FFFFFF',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '620px',
          background: 'rgba(255, 255, 255, 0.98)',
          color: '#0F172A',
          borderRadius: '22px',
          padding: '2.5rem 2rem',
          boxShadow: '0 30px 60px -15px rgba(0, 0, 0, 0.5)',
          textAlign: 'center',
          border: '1px solid rgba(255, 255, 255, 0.25)',
        }}
      >
        <img
          src="/logo.png"
          alt="Kogniti Minds Private Limited"
          style={{ height: '54px', width: 'auto', margin: '0 auto 1.25rem', objectFit: 'contain' }}
        />

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: '#FEF3C7',
            color: '#92400E',
            border: '1px solid #FDE68A',
            padding: '0.35rem 0.9rem',
            borderRadius: '999px',
            fontSize: '0.75rem',
            fontWeight: 800,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            marginBottom: '1.1rem',
          }}
        >
          <Wrench size={14} /> Scheduled Maintenance Active
        </div>

        <h1
          style={{
            fontSize: 'clamp(1.65rem, 3.6vw, 2.15rem)',
            fontWeight: 900,
            color: '#0B2348',
            margin: '0 0 0.75rem',
            lineHeight: 1.2,
          }}
        >
          {maintenance.title || 'Website is Under Maintenance'}
        </h1>

        <p
          style={{
            fontSize: '0.96rem',
            color: '#475569',
            lineHeight: 1.65,
            maxWidth: '500px',
            margin: '0 auto 1.35rem',
          }}
        >
          {maintenance.message ||
            'We are currently upgrading Kogniti Minds to serve you better. Normal customer and business services will resume shortly.'}
        </p>

        {maintenance.estimatedReturn && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: '#FAF5F8',
              border: '1px solid rgba(91, 44, 72, 0.2)',
              color: '#5B2C48',
              padding: '0.5rem 1rem',
              borderRadius: '10px',
              fontSize: '0.84rem',
              fontWeight: 700,
              marginBottom: '1.4rem',
            }}
          >
            <Clock size={15} /> Expected Resume: {maintenance.estimatedReturn}
          </div>
        )}

        <div
          style={{
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '12px',
            padding: '0.95rem 1.1rem',
            fontSize: '0.82rem',
            color: '#475569',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
          }}
        >
          <Lock size={15} color="#5B2C48" />
          <span>
            Public logins, orders, and storefront browsing are temporarily paused during maintenance. Only authorized{' '}
            <strong>Admin Login</strong> is permitted.
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenAdminLogin}
          className="btn"
          style={{
            background: 'linear-gradient(135deg, #0B2348 0%, #5B2C48 100%)',
            color: '#FFFFFF',
            border: 'none',
            padding: '0.85rem 1.75rem',
            borderRadius: '10px',
            fontWeight: 800,
            fontSize: '0.92rem',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            cursor: 'pointer',
            boxShadow: '0 8px 20px rgba(11, 35, 72, 0.28)',
          }}
        >
          <ShieldCheck size={17} /> Admin Login
        </button>

        <div style={{ marginTop: '1.5rem', fontSize: '0.75rem', color: '#94A3B8' }}>
          KOGNITI MINDS PRIVATE LIMITED • CIN: U46496UP2024PTC213997
        </div>
      </div>
    </div>
  );
};
