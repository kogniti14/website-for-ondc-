import React, { useState, useEffect } from 'react';
import {
  Mail,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  ExternalLink,
  Bell,
} from 'lucide-react';
import { OrderAlertLog, OrderAlertSettings, WhatsAppProviderType } from '../../types';
import { orderAlertService } from '../../services/orderAlertService';
import { getWhatsAppUrl } from '../../config/whatsappConfig';

interface OrderAlertSettingsPanelProps {
  currentAdminName: string;
}

export const OrderAlertSettingsPanel: React.FC<OrderAlertSettingsPanelProps> = ({
  currentAdminName,
}) => {
  const [settings, setSettings] = useState<OrderAlertSettings>({
    emailEnabled: true,
    adminEmails: ['support@kognitiminds.com'],
    sendCustomerOrderEmail: true,
    whatsappEnabled: true,
    whatsappNumber: '919931648595',
    whatsappProvider: 'none',
    callmebotApiKey: '',
    metaPhoneNumberId: '',
    metaAccessToken: '',
    metaTemplateName: '',
    metaTemplateLang: 'en',
    twilioAccountSid: '',
    twilioAuthToken: '',
    twilioFromNumber: '',
    webhookUrl: '',
    webhookSecret: '',
  });
  const [emailsInput, setEmailsInput] = useState('support@kognitiminds.com');
  const [logs, setLogs] = useState<OrderAlertLog[]>([]);
  const [resendConfigured, setResendConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    const data = await orderAlertService.fetchAdminSettingsAndLogs();
    if (data) {
      setSettings(data.settings);
      setEmailsInput((data.settings.adminEmails || ['support@kognitiminds.com']).join(', '));
      setLogs(data.logs || []);
      setResendConfigured(data.resendConfigured);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const parsedEmails = emailsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: OrderAlertSettings = {
      ...settings,
      adminEmails: parsedEmails.length > 0 ? parsedEmails : ['support@kognitiminds.com'],
      updatedBy: currentAdminName,
    };

    const res = await orderAlertService.saveSettings(payload);
    setSaving(false);
    if (!res.success || !res.settings) {
      setFeedback({ type: 'error', message: res.error || 'Failed to save Order Alert settings.' });
      return;
    }
    setSettings(res.settings);
    setEmailsInput((res.settings.adminEmails || []).join(', '));
    setFeedback({
      type: 'success',
      message: 'Real-time Email & WhatsApp Order Alert settings saved to live production server.',
    });
  };

  const handleSendTest = async () => {
    setTesting(true);
    setFeedback(null);
    const res = await orderAlertService.sendTestAlert();
    setTesting(false);
    if (res.log) {
      setLogs((prev) => [res.log!, ...prev]);
      const parts = [
        `Email Alert: ${res.log.emailSent ? 'Delivered ✓' : `Failed (${res.log.emailError || 'error'})`}`,
        `WhatsApp Push: ${res.log.whatsappSent ? 'Delivered ✓' : `${res.log.whatsappError || 'Not sent'}`}`,
      ];
      setFeedback({
        type: res.log.emailSent || res.log.whatsappSent ? 'success' : 'error',
        message: `Test alert processed — ${parts.join(' | ')}`,
      });
    } else {
      setFeedback({ type: 'error', message: res.error || 'Test alert failed.' });
    }
  };

  const orderTypeLabel: Record<string, { label: string; bg: string; color: string }> = {
    ebook: { label: 'E-Book Sale', bg: '#FAF5F8', color: '#5B2C48' },
    b2c: { label: 'B2C Order', bg: '#E0F2FE', color: '#0369A1' },
    b2b: { label: 'B2B Order', bg: '#FEF3C7', color: '#B45309' },
    ondc: { label: 'ONDC Order', bg: '#DCFCE7', color: '#15803D' },
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header Banner */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #0B2348 0%, #059669 100%)',
          color: '#FFFFFF',
          padding: '1.5rem',
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h2 style={{ color: '#FFFFFF', fontSize: '1.35rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Bell size={22} /> Real-Time Order & E-Book Sale Alerts (Email + WhatsApp)
          </h2>
          <p style={{ color: '#D1FAE5', fontSize: '0.84rem', margin: '0.3rem 0 0' }}>
            Automatically alerts you on Email & WhatsApp whenever any B2C order, B2B bulk order, ONDC order, or Digital E-Book purchase completes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadData}
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.16)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.28)' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Logs
          </button>
          <button
            type="button"
            onClick={handleSendTest}
            disabled={testing}
            className="btn btn-sm"
            style={{ background: '#FBBF24', color: '#0B2348', border: 'none', fontWeight: 800 }}
          >
            <Send size={14} /> {testing ? 'Sending Test...' : 'Send Test Email & WhatsApp'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '10px',
            background: feedback.type === 'success' ? '#DCFCE7' : '#FEE2E2',
            color: feedback.type === 'success' ? '#166534' : '#991B1B',
            border: `1px solid ${feedback.type === 'success' ? '#86EFAC' : '#FCA5A5'}`,
            fontSize: '0.84rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* Left: Configuration Form */}
        <form onSubmit={handleSave} className="card" style={{ padding: '1.35rem', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0B2348', margin: 0 }}>
            Notification Channels Setup
          </h3>

          {/* Email Configuration */}
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '1rem' }}>
            <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginBottom: '0.7rem' }}>
              <span className="flex items-center gap-2" style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0B2348' }}>
                <Mail size={16} color="#0284C7" /> Email Order Alerts
              </span>
              <span className={`badge ${resendConfigured ? 'badge-green' : 'badge-amber'}`}>
                Resend API: {resendConfigured ? 'Active ✓' : 'Not Configured'}
              </span>
            </div>

            <label className="flex items-center gap-2" style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.65rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.emailEnabled}
                onChange={(e) => setSettings({ ...settings, emailEnabled: e.target.checked })}
              />
              Send real-time Email alert for every B2C, B2B, ONDC & E-Book order
            </label>

            <div className="form-group" style={{ marginBottom: '0.65rem' }}>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>
                Admin Alert Email(s) — comma-separated
              </label>
              <input
                type="text"
                className="form-input"
                value={emailsInput}
                onChange={(e) => setEmailsInput(e.target.value)}
                placeholder="support@kognitiminds.com, sales@kognitiminds.com"
              />
            </div>

            <label className="flex items-center gap-2" style={{ fontSize: '0.8rem', color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.sendCustomerOrderEmail}
                onChange={(e) => setSettings({ ...settings, sendCustomerOrderEmail: e.target.checked })}
              />
              Also email Order Confirmation receipt to B2C/B2B customers
            </label>
          </div>

          {/* Automated WhatsApp Configuration */}
          <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '10px', padding: '1rem' }}>
            <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginBottom: '0.7rem' }}>
              <span className="flex items-center gap-2" style={{ fontWeight: 800, fontSize: '0.88rem', color: '#166534' }}>
                <MessageSquare size={16} color="#16A34A" /> Automated WhatsApp Alerts
              </span>
              <span className={`badge ${settings.whatsappProvider !== 'none' && settings.whatsappEnabled ? 'badge-green' : 'badge-amber'}`}>
                {settings.whatsappProvider !== 'none' && settings.whatsappEnabled
                  ? `Provider: ${settings.whatsappProvider.toUpperCase()}`
                  : 'Provider Setup Needed'}
              </span>
            </div>

            <label className="flex items-center gap-2" style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.75rem', cursor: 'pointer', color: '#14532D' }}>
              <input
                type="checkbox"
                checked={settings.whatsappEnabled}
                onChange={(e) => setSettings({ ...settings, whatsappEnabled: e.target.checked })}
              />
              Enable automatic WhatsApp push on every Order & E-Book sale
            </label>

            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div>
                <label className="form-label" style={{ fontSize: '0.76rem' }}>
                  Recipient WhatsApp Number (with 91)
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={settings.whatsappNumber}
                  onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                  placeholder="919931648595"
                />
              </div>
              <div>
                <label className="form-label" style={{ fontSize: '0.76rem' }}>
                  WhatsApp API Provider
                </label>
                <select
                  className="form-select"
                  value={settings.whatsappProvider}
                  onChange={(e) => setSettings({ ...settings, whatsappProvider: e.target.value as WhatsAppProviderType })}
                >
                  <option value="callmebot">CallMeBot (Free • 30-sec setup)</option>
                  <option value="meta_cloud">Meta Official WhatsApp Cloud API</option>
                  <option value="webhook">Custom Webhook (AiSensy / WATI / Interakt / n8n)</option>
                  <option value="twilio">Twilio WhatsApp API</option>
                  <option value="none">Disabled (Manual Logs Only)</option>
                </select>
              </div>
            </div>

            {settings.whatsappProvider === 'callmebot' && (
              <div style={{ background: '#FFFFFF', border: '1px solid #86EFAC', borderRadius: '8px', padding: '0.75rem', fontSize: '0.78rem' }}>
                <div style={{ fontWeight: 700, color: '#166534', marginBottom: '0.35rem' }}>
                  Quick 30-Second CallMeBot Activation (Free Personal/Business WhatsApp Bot):
                </div>
                <ol style={{ paddingLeft: '1.1rem', margin: '0 0 0.6rem', color: '#334155', lineHeight: 1.5 }}>
                  <li>Add contact <strong>+34 644 71 98 39</strong> on WhatsApp.</li>
                  <li>Send message: <code>I allow callmebot to send me messages</code> to that contact.</li>
                  <li>Paste the API Key it replies with below and click Save:</li>
                </ol>
                <input
                  type="text"
                  className="form-input"
                  value={settings.callmebotApiKey || ''}
                  onChange={(e) => setSettings({ ...settings, callmebotApiKey: e.target.value })}
                  placeholder="Enter CallMeBot API Key (e.g. 1234567)"
                />
              </div>
            )}

            {settings.whatsappProvider === 'meta_cloud' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', background: '#FFFFFF', border: '1px solid #86EFAC', borderRadius: '8px', padding: '0.75rem' }}>
                <input
                  type="text"
                  className="form-input"
                  value={settings.metaPhoneNumberId || ''}
                  onChange={(e) => setSettings({ ...settings, metaPhoneNumberId: e.target.value })}
                  placeholder="Meta Phone Number ID"
                />
                <input
                  type="password"
                  className="form-input"
                  value={settings.metaAccessToken || ''}
                  onChange={(e) => setSettings({ ...settings, metaAccessToken: e.target.value })}
                  placeholder="Meta Permanent Access Token"
                />
                <div className="grid" style={{ gridTemplateColumns: '1fr 110px', gap: '0.5rem' }}>
                  <input
                    type="text"
                    className="form-input"
                    value={settings.metaTemplateName || ''}
                    onChange={(e) => setSettings({ ...settings, metaTemplateName: e.target.value })}
                    placeholder="Approved Template Name (optional)"
                  />
                  <input
                    type="text"
                    className="form-input"
                    value={settings.metaTemplateLang || 'en'}
                    onChange={(e) => setSettings({ ...settings, metaTemplateLang: e.target.value })}
                    placeholder="Lang (en)"
                  />
                </div>
              </div>
            )}

            {settings.whatsappProvider === 'webhook' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', background: '#FFFFFF', border: '1px solid #86EFAC', borderRadius: '8px', padding: '0.75rem' }}>
                <input
                  type="url"
                  className="form-input"
                  value={settings.webhookUrl || ''}
                  onChange={(e) => setSettings({ ...settings, webhookUrl: e.target.value })}
                  placeholder="https://your-provider-or-n8n-webhook.com/order-alert"
                />
                <input
                  type="password"
                  className="form-input"
                  value={settings.webhookSecret || ''}
                  onChange={(e) => setSettings({ ...settings, webhookSecret: e.target.value })}
                  placeholder="Optional Bearer Authorization Token"
                />
              </div>
            )}

            {settings.whatsappProvider === 'twilio' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', background: '#FFFFFF', border: '1px solid #86EFAC', borderRadius: '8px', padding: '0.75rem' }}>
                <input
                  type="text"
                  className="form-input"
                  value={settings.twilioAccountSid || ''}
                  onChange={(e) => setSettings({ ...settings, twilioAccountSid: e.target.value })}
                  placeholder="Twilio Account SID (AC...)"
                />
                <input
                  type="password"
                  className="form-input"
                  value={settings.twilioAuthToken || ''}
                  onChange={(e) => setSettings({ ...settings, twilioAuthToken: e.target.value })}
                  placeholder="Twilio Auth Token"
                />
                <input
                  type="text"
                  className="form-input"
                  value={settings.twilioFromNumber || ''}
                  onChange={(e) => setSettings({ ...settings, twilioFromNumber: e.target.value })}
                  placeholder="From WhatsApp Number (e.g. +14155238886)"
                />
              </div>
            )}
          </div>

          <button type="submit" disabled={saving} className="btn btn-primary" style={{ justifyContent: 'center' }}>
            <ShieldCheck size={16} />
            {saving ? 'Saving Alert Settings...' : 'Save Order Alert Settings'}
          </button>
        </form>

        {/* Right: Recent Order & E-Book Sale Alert Logs */}
        <div className="card" style={{ padding: '1.35rem', background: '#FFFFFF' }}>
          <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginBottom: '0.85rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0B2348', margin: 0 }}>
              Recent Order Alert Dispatch Logs ({logs.length})
            </h3>
          </div>

          {logs.length === 0 ? (
            <p style={{ fontSize: '0.84rem', color: '#64748B', margin: 0 }}>
              No order alerts dispatched yet. Place a B2C/B2B/ONDC/E-Book order or click <strong>Send Test Email & WhatsApp</strong> above.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '620px', overflowY: 'auto' }}>
              {logs.map((log) => {
                const badge = orderTypeLabel[log.orderType] || orderTypeLabel.b2c;
                const waShareUrl = getWhatsAppUrl(
                  log.whatsappPreviewText || `New Order #${log.orderNumber} (${log.customerName}) - Rs. ${log.totalAmount}`,
                  settings.whatsappNumber
                );
                return (
                  <div key={log.id} style={{ padding: '0.85rem', borderRadius: '10px', border: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: '0.8rem' }}>
                    <div className="flex items-center justify-between gap-2 flex-wrap" style={{ marginBottom: '0.35rem' }}>
                      <div className="flex items-center gap-2">
                        <strong style={{ fontFamily: 'monospace', color: '#0B2348' }}>#{log.orderNumber}</strong>
                        <span style={{ padding: '0.12rem 0.48rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 800, background: badge.bg, color: badge.color }}>
                          {badge.label}
                        </span>
                      </div>
                      <strong style={{ color: '#059669' }}>₹{Number(log.totalAmount || 0).toLocaleString('en-IN')}</strong>
                    </div>

                    <div style={{ color: '#334155', fontWeight: 600 }}>
                      {log.customerName} {log.customerPhone ? `• ${log.customerPhone}` : ''}
                    </div>
                    <div style={{ color: '#64748B', fontSize: '0.75rem', marginTop: '0.15rem' }}>
                      {log.itemsSummary}
                    </div>

                    <div className="flex flex-wrap items-center gap-2" style={{ marginTop: '0.55rem' }}>
                      <span className={`badge ${log.emailSent ? 'badge-green' : 'badge-amber'}`} style={{ fontSize: '0.65rem' }}>
                        Email: {log.emailSent ? 'Sent ✓' : `Error (${log.emailError || 'Failed'})`}
                      </span>
                      <span className={`badge ${log.whatsappSent ? 'badge-green' : 'badge-amber'}`} style={{ fontSize: '0.65rem' }}>
                        WhatsApp Push: {log.whatsappSent ? 'Sent ✓' : (log.whatsappError || 'Not Sent')}
                      </span>
                      <a
                        href={waShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          marginLeft: 'auto',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: '#15803D',
                        }}
                      >
                        Open WhatsApp <ExternalLink size={11} />
                      </a>
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#94A3B8', marginTop: '0.3rem' }}>
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
