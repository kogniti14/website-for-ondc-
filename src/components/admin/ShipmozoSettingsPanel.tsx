import React, { useEffect, useState } from 'react';
import {
  Truck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  MapPin,
  Package,
  KeyRound,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  shipmozoService,
  ShipmozoRateQuote,
  ShipmozoSettings,
  ShipmozoShipmentRecord,
  ShipmozoWarehouse,
} from '../../services/shipmozoService';

interface ShipmozoSettingsPanelProps {
  currentAdminName?: string;
}

export const ShipmozoSettingsPanel: React.FC<ShipmozoSettingsPanelProps> = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [publicKeyMasked, setPublicKeyMasked] = useState('');
  const [privateKeyMasked, setPrivateKeyMasked] = useState('');
  const [newPublicKey, setNewPublicKey] = useState('');
  const [newPrivateKey, setNewPrivateKey] = useState('');
  const [warehouses, setWarehouses] = useState<ShipmozoWarehouse[]>([]);
  const [shipments, setShipments] = useState<ShipmozoShipmentRecord[]>([]);
  const [settings, setSettings] = useState<ShipmozoSettings>({
    enabled: true,
    autoPushOnConfirm: true,
    autoAssignCourierOnShip: true,
    warehouseId: 80432,
    warehouseLabel: 'Kogniti Minds Private Limited (Greater Noida West - 201306)',
    pickupPincode: '201306',
    defaultWeightGrams: 1000,
    defaultLengthCm: 30,
    defaultWidthCm: 22,
    defaultHeightCm: 6,
    typeOfPackage: 'SPS',
    preferredCourierId: '',
  });
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Rate calculator state
  const [rateDestPin, setRateDestPin] = useState('110001');
  const [rateWeight, setRateWeight] = useState('1000');
  const [rateAmount, setRateAmount] = useState('500');
  const [rateLoading, setRateLoading] = useState(false);
  const [rates, setRates] = useState<ShipmozoRateQuote[]>([]);
  const [busyOrderRef, setBusyOrderRef] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    const res = await shipmozoService.getAdminSettings();
    if (res && res.success) {
      setConfigured(Boolean(res.configured));
      setPublicKeyMasked(res.publicKeyMasked || '');
      setPrivateKeyMasked(res.privateKeyMasked || '');
      if (res.settings) setSettings(res.settings);
      setWarehouses(Array.isArray(res.warehouses) ? res.warehouses : []);
      setShipments(Array.isArray(res.shipments) ? res.shipments : []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    const res = await shipmozoService.saveAdminSettings({
      publicKey: newPublicKey.trim() || undefined,
      privateKey: newPrivateKey.trim() || undefined,
      settings,
    });
    setSaving(false);
    if (res.success) {
      setConfigured(true);
      if (res.publicKeyMasked) setPublicKeyMasked(res.publicKeyMasked);
      if (res.privateKeyMasked) setPrivateKeyMasked(res.privateKeyMasked);
      if (res.warehouses) setWarehouses(res.warehouses);
      if (res.settings) setSettings(res.settings);
      setNewPublicKey('');
      setNewPrivateKey('');
      setBanner({ type: 'success', text: res.message || 'Shipmozo settings & warehouse saved and verified.' });
    } else {
      setBanner({ type: 'error', text: res.error || 'Failed to save Shipmozo configuration.' });
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setBanner(null);
    const res = await shipmozoService.testConnection();
    setTesting(false);
    if (res.success) {
      if (res.warehouses) setWarehouses(res.warehouses);
      setConfigured(true);
      setBanner({
        type: 'success',
        text: `${res.message || 'Connected to Shipmozo!'} (${(res.warehouses || []).length} active warehouses synced)`,
      });
    } else {
      setBanner({ type: 'error', text: res.error || 'Shipmozo connection failed.' });
    }
  };

  const handleCalculateRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setRateLoading(true);
    setBanner(null);
    const res = await shipmozoService.calculateRates({
      pickupPincode: settings.pickupPincode || '201306',
      deliveryPincode: rateDestPin,
      weightGrams: Number(rateWeight) || 1000,
      orderAmount: Number(rateAmount) || 500,
      paymentType: 'PREPAID',
    });
    setRateLoading(false);
    if (res.success && Array.isArray(res.rates)) {
      setRates(res.rates);
    } else {
      setRates([]);
      setBanner({ type: 'error', text: res.error || 'Could not fetch Shipmozo courier rates.' });
    }
  };

  const handleAssignCourier = async (shipmozoOrderId: string) => {
    setBusyOrderRef(shipmozoOrderId);
    setBanner(null);
    const res = await shipmozoService.assignCourier({
      shipmozoOrderId,
      courierId: settings.preferredCourierId || undefined,
    });
    setBusyOrderRef(null);
    if (res.success) {
      setBanner({
        type: 'success',
        text: `Courier assigned (${res.shipment?.courierPartner || 'Booked'}${res.shipment?.awbNumber ? ` • AWB: ${res.shipment.awbNumber}` : ''}).`,
      });
      loadData();
    } else {
      setBanner({ type: 'error', text: res.error || 'Courier assignment failed.' });
    }
  };

  const handleRefreshTrack = async (orderNumber: string) => {
    setBusyOrderRef(orderNumber);
    const tr = await shipmozoService.trackOrder(orderNumber);
    setBusyOrderRef(null);
    if (tr.success) {
      setBanner({
        type: 'success',
        text: `Live Track [${orderNumber}]: Status=${tr.currentStatus}${tr.awbNumber ? `, AWB=${tr.awbNumber}` : ''}, Carrier=${tr.courierPartner}`,
      });
      loadData();
    } else {
      setBanner({ type: 'error', text: tr.error || `No Shipmozo telemetry yet for ${orderNumber}` });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header Card */}
      <div
        className="card"
        style={{
          padding: '1.5rem',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, #FFFFFF 0%, #F0F9FF 100%)',
          border: '1px solid #BAE6FD',
        }}
      >
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: '#0284C7',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Truck size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                Shipmozo Logistics &amp; Automated Shipment Tracking
              </h2>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: '#475569' }}>
                Automatically pushes confirmed &amp; shipped B2C, B2B &amp; ONDC physical orders to Shipmozo and syncs live courier tracking &amp; AWBs.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`badge ${configured ? 'badge-green' : 'badge-amber'}`}
              style={{ fontWeight: 700, padding: '0.35rem 0.75rem' }}
            >
              {configured ? '✓ Shipmozo Live Connected' : 'Keys Required'}
            </span>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="btn btn-outline btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <RefreshCw size={14} className={testing ? 'animate-spin' : ''} />
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        </div>
      </div>

      {banner && (
        <div
          style={{
            padding: '0.9rem 1.15rem',
            borderRadius: '10px',
            background: banner.type === 'success' ? '#ECFDF5' : '#FEF2F2',
            border: `1px solid ${banner.type === 'success' ? '#A7F3D0' : '#FECACA'}`,
            color: banner.type === 'success' ? '#065F46' : '#991B1B',
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            fontWeight: 600,
            fontSize: '0.9rem',
          }}
        >
          {banner.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="card" style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
          Loading Shipmozo configuration &amp; warehouse list...
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.5rem' }}>
          {/* Configuration Form */}
          <form onSubmit={handleSave} className="card" style={{ padding: '1.5rem', borderRadius: '16px', background: '#FFFFFF' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <KeyRound size={18} color="#0284C7" /> Credentials &amp; Pickup Warehouse
            </h3>

            <div style={{ display: 'grid', gap: '1rem' }}>
              <div style={{ padding: '0.75rem', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '0.82rem' }}>
                <div><strong>Stored Public Key:</strong> {publicKeyMasked || 'Not set'}</div>
                <div><strong>Stored Private Key:</strong> {privateKeyMasked || 'Encrypted in server vault'}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>
                    Update Public Key (Optional)
                  </label>
                  <input
                    type="text"
                    value={newPublicKey}
                    onChange={(e) => setNewPublicKey(e.target.value)}
                    placeholder={publicKeyMasked || 'Enter Shipmozo Public Key'}
                    className="form-input"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>
                    Update Private Key (Optional)
                  </label>
                  <input
                    type="password"
                    value={newPrivateKey}
                    onChange={(e) => setNewPrivateKey(e.target.value)}
                    placeholder="••••••••••••"
                    className="form-input"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>
                  <MapPin size={13} style={{ display: 'inline', marginRight: '4px' }} />
                  Active Shipmozo Pickup Warehouse
                </label>
                {warehouses.length > 0 ? (
                  <select
                    className="form-input"
                    value={settings.warehouseId}
                    onChange={(e) => {
                      const wid = Number(e.target.value);
                      const wh = warehouses.find((w) => Number(w.id) === wid);
                      setSettings((prev) => ({
                        ...prev,
                        warehouseId: wid,
                        warehouseLabel: wh ? `${wh.name} (${wh.city} - ${wh.pincode})` : prev.warehouseLabel,
                        pickupPincode: wh?.pincode || prev.pickupPincode,
                      }));
                    }}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        #{w.id} — {w.name} ({w.city}, {w.state} - {w.pincode}) {w.default === 'YES' ? '[Default]' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    className="form-input"
                    value={settings.warehouseId}
                    onChange={(e) => setSettings((prev) => ({ ...prev, warehouseId: Number(e.target.value) || 80432 }))}
                  />
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.6rem' }}>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block' }}>Wt/Unit (g)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={settings.defaultWeightGrams}
                    onChange={(e) => setSettings((p) => ({ ...p, defaultWeightGrams: Number(e.target.value) || 1000 }))}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block' }}>Length (cm)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={settings.defaultLengthCm}
                    onChange={(e) => setSettings((p) => ({ ...p, defaultLengthCm: Number(e.target.value) || 30 }))}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block' }}>Width (cm)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={settings.defaultWidthCm}
                    onChange={(e) => setSettings((p) => ({ ...p, defaultWidthCm: Number(e.target.value) || 22 }))}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block' }}>Height (cm)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={settings.defaultHeightCm}
                    onChange={(e) => setSettings((p) => ({ ...p, defaultHeightCm: Number(e.target.value) || 6 }))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.75rem', borderRadius: '10px', background: '#F8FAFC' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(e) => setSettings((p) => ({ ...p, enabled: e.target.checked }))}
                  />
                  Enable Shipmozo Logistics Integration
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.autoPushOnConfirm}
                    onChange={(e) => setSettings((p) => ({ ...p, autoPushOnConfirm: e.target.checked }))}
                  />
                  Auto-Push Physical Orders to Shipmozo when Confirmed
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.autoAssignCourierOnShip}
                    onChange={(e) => setSettings((p) => ({ ...p, autoAssignCourierOnShip: e.target.checked }))}
                  />
                  Auto-Assign Best Courier AWB when Order Marked Shipped
                </label>
              </div>

              <button type="submit" disabled={saving} className="btn btn-primary" style={{ justifyContent: 'center' }}>
                <ShieldCheck size={16} />
                {saving ? 'Verifying & Saving...' : 'Verify & Save Shipmozo Settings'}
              </button>
            </div>
          </form>

          {/* Live Rate Calculator */}
          <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', background: '#FFFFFF' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Package size={18} color="#059669" /> Live Shipmozo Courier Rate Calculator
            </h3>
            <form onSubmit={handleCalculateRates} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: '0.6rem', marginBottom: '1rem' }}>
              <input
                type="text"
                className="form-input"
                value={rateDestPin}
                onChange={(e) => setRateDestPin(e.target.value)}
                placeholder="Dest Pincode"
              />
              <input
                type="number"
                className="form-input"
                value={rateWeight}
                onChange={(e) => setRateWeight(e.target.value)}
                placeholder="Weight (g)"
              />
              <input
                type="number"
                className="form-input"
                value={rateAmount}
                onChange={(e) => setRateAmount(e.target.value)}
                placeholder="Amount ₹"
              />
              <button type="submit" disabled={rateLoading} className="btn btn-secondary">
                <Search size={15} /> {rateLoading ? '...' : 'Rates'}
              </button>
            </form>

            {rates.length > 0 ? (
              <div style={{ maxHeight: '290px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {rates.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      background: '#F8FAFC',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#0F172A' }}>{r.name}</div>
                      <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                        ETA: {r.estimated_delivery || '2-4 Days'} • Min Wt: {r.minimum_chargeable_weight || '-'} • ID #{r.id}
                      </div>
                    </div>
                    <div style={{ fontWeight: 800, color: '#059669', fontSize: '0.92rem' }}>
                      ₹{Number(r.total_charges || 0).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: '1.5rem', textAlign: 'center', background: '#F8FAFC', borderRadius: '12px', color: '#64748B', fontSize: '0.85rem' }}>
                Enter any Indian delivery pincode and click <strong>Rates</strong> to check live BlueDart, Delhivery, XpressBees &amp; Shadowfax rates from your Shipmozo account.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Synced Shipments Ledger */}
      <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', background: '#FFFFFF' }}>
        <div className="flex items-center justify-between flex-wrap gap-3" style={{ marginBottom: '1rem' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>
            Synced Shipmozo Orders &amp; Tracking Ledger ({shipments.length})
          </h3>
          <button type="button" onClick={loadData} className="btn btn-outline btn-sm">
            <RefreshCw size={14} /> Refresh Ledger
          </button>
        </div>

        {shipments.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B', background: '#F8FAFC', borderRadius: '12px' }}>
            Confirmed B2C, B2B, and ONDC physical orders will appear here automatically once pushed to Shipmozo.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}>
                  <th style={{ padding: '0.7rem' }}>Order #</th>
                  <th style={{ padding: '0.7rem' }}>Customer / Dest</th>
                  <th style={{ padding: '0.7rem' }}>Shipmozo ID</th>
                  <th style={{ padding: '0.7rem' }}>AWB &amp; Courier</th>
                  <th style={{ padding: '0.7rem' }}>Status</th>
                  <th style={{ padding: '0.7rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shipments.map((s, idx) => (
                  <tr key={`${s.orderNumber}-${idx}`} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '0.7rem', fontWeight: 700 }}>
                      {s.orderNumber}
                      <div style={{ fontSize: '0.7rem', color: '#64748B', textTransform: 'uppercase' }}>{s.orderType}</div>
                    </td>
                    <td style={{ padding: '0.7rem' }}>
                      <div style={{ fontWeight: 600 }}>{s.consigneeName}</div>
                      <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                        {s.city ? `${s.city}, ` : ''}PIN {s.deliveryPincode}
                      </div>
                    </td>
                    <td style={{ padding: '0.7rem', fontFamily: 'monospace', fontWeight: 700, color: '#0369A1' }}>
                      {s.shipmozoOrderId || '-'}
                    </td>
                    <td style={{ padding: '0.7rem' }}>
                      <div style={{ fontWeight: 600 }}>{s.courierPartner || 'Pending Courier'}</div>
                      <div style={{ fontSize: '0.74rem', fontFamily: 'monospace', color: '#475569' }}>
                        {s.awbNumber ? `AWB: ${s.awbNumber}` : 'No AWB yet'}
                      </div>
                    </td>
                    <td style={{ padding: '0.7rem' }}>
                      <span className={`badge ${s.shipmozoStatus === 'SYNC_ERROR' ? 'badge-red' : 'badge-blue'}`}>
                        {s.shipmozoStatus || 'NEW_ORDER'}
                      </span>
                      {s.lastError && <div style={{ fontSize: '0.7rem', color: '#DC2626', marginTop: '0.2rem' }}>{s.lastError}</div>}
                    </td>
                    <td style={{ padding: '0.7rem', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                        {s.shipmozoOrderId && !s.awbNumber && s.shipmozoStatus !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => handleAssignCourier(s.shipmozoOrderId)}
                            disabled={busyOrderRef === s.shipmozoOrderId}
                            className="btn btn-primary btn-sm"
                          >
                            <Send size={12} /> Book AWB
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRefreshTrack(s.orderNumber)}
                          disabled={busyOrderRef === s.orderNumber}
                          className="btn btn-outline btn-sm"
                        >
                          <RefreshCw size={12} /> Track
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
