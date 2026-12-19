import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ErpProduct } from '../../types';

export interface DraftLineItem {
  product_id: string;
  name: string;
  sku?: string;
  hsn_sac: string;
  unit: string;
  item_type: 'product' | 'service';
  quantity: number;
  unit_price: number;
  discount_percent: number;
  gst_rate: number;
}

interface ErpLineItemsBuilderProps {
  products: ErpProduct[];
  items: DraftLineItem[];
  onChange: (items: DraftLineItem[]) => void;
  priceTier?: 'selling_price' | 'wholesale_price' | 'retail_price';
  isInterstate?: boolean;
  shippingCharge?: number;
  amountPaid?: number;
}

export const ErpLineItemsBuilder: React.FC<ErpLineItemsBuilderProps> = ({
  products,
  items,
  onChange,
  priceTier = 'selling_price',
  isInterstate = false,
  shippingCharge = 0,
  amountPaid,
}) => {
  const addLine = () => {
    const first = products[0];
    onChange([
      ...items,
      {
        product_id: first?.id || '',
        name: first?.name || '',
        sku: first?.sku || '',
        hsn_sac: first?.hsn_sac || '4820',
        unit: first?.unit || 'PCS',
        item_type: first?.item_type || 'product',
        quantity: 1,
        unit_price: first ? Number(first[priceTier] ?? first.selling_price ?? 0) : 0,
        discount_percent: 0,
        gst_rate: first?.gst_rate ?? 18,
      },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<DraftLineItem>) => {
    const next = [...items];
    next[idx] = { ...next[idx], ...patch };
    onChange(next);
  };

  const handleSelectProduct = (idx: number, prodId: string) => {
    const p = products.find((x) => x.id === prodId);
    if (!p) {
      updateLine(idx, { product_id: '' });
      return;
    }
    updateLine(idx, {
      product_id: p.id,
      name: p.name,
      sku: p.sku,
      hsn_sac: p.hsn_sac,
      unit: p.unit,
      item_type: p.item_type,
      unit_price: Number(p[priceTier] ?? p.selling_price ?? 0),
      gst_rate: p.gst_rate ?? 18,
    });
  };

  const totals = items.reduce(
    (acc, it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unit_price) || 0);
      const disc = (base * (Number(it.discount_percent) || 0)) / 100;
      const taxable = Math.max(0, base - disc);
      const gst = (taxable * (Number(it.gst_rate) || 0)) / 100;
      acc.taxable += taxable;
      acc.gst += gst;
      acc.total += taxable + gst;
      return acc;
    },
    { taxable: 0, gst: 0, total: 0 }
  );

  return (
    <div style={{ border: '1px solid #CBD5E1', borderRadius: '10px', padding: '0.85rem', background: '#F8FAFC' }}>
      <div className="flex items-center justify-between" style={{ marginBottom: '0.65rem' }}>
        <strong style={{ fontSize: '0.84rem', color: '#0B2348' }}>Line Items &amp; GST Calculation</strong>
        <button type="button" onClick={addLine} className="btn btn-secondary btn-xs">
          <Plus size={13} /> Add Item Row
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {items.map((it, idx) => {
          const lineBase = (it.quantity || 0) * (it.unit_price || 0);
          const taxable = Math.max(0, lineBase - (lineBase * (it.discount_percent || 0)) / 100);
          const lineTotal = taxable + (taxable * (it.gst_rate || 0)) / 100;
          return (
            <div
              key={idx}
              className="grid"
              style={{
                gridTemplateColumns: 'minmax(180px, 2fr) 85px 75px 90px 75px 75px 95px 34px',
                gap: '0.45rem',
                alignItems: 'center',
                background: '#FFFFFF',
                padding: '0.5rem',
                borderRadius: '8px',
                border: '1px solid #E2E8F0',
              }}
            >
              <div>
                <select
                  className="form-select"
                  style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem' }}
                  value={it.product_id}
                  onChange={(e) => handleSelectProduct(idx, e.target.value)}
                >
                  <option value="">-- Custom / Select Product --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Stock: {p.current_stock} {p.unit})
                    </option>
                  ))}
                </select>
                {!it.product_id && (
                  <input
                    type="text"
                    className="form-input"
                    style={{ marginTop: '0.3rem', padding: '0.3rem 0.5rem', fontSize: '0.78rem' }}
                    placeholder="Custom item name"
                    value={it.name}
                    onChange={(e) => updateLine(idx, { name: e.target.value })}
                  />
                )}
              </div>
              <input
                type="text"
                className="form-input"
                style={{ padding: '0.35rem 0.45rem', fontSize: '0.78rem' }}
                placeholder="HSN"
                value={it.hsn_sac}
                onChange={(e) => updateLine(idx, { hsn_sac: e.target.value })}
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="form-input"
                style={{ padding: '0.35rem 0.45rem', fontSize: '0.8rem' }}
                placeholder="Qty"
                value={it.quantity}
                onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
              />
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                style={{ padding: '0.35rem 0.45rem', fontSize: '0.8rem' }}
                placeholder="Rate"
                value={it.unit_price}
                onChange={(e) => updateLine(idx, { unit_price: Number(e.target.value) })}
              />
              <input
                type="number"
                min="0"
                max="100"
                className="form-input"
                style={{ padding: '0.35rem 0.45rem', fontSize: '0.8rem' }}
                placeholder="Disc%"
                value={it.discount_percent}
                onChange={(e) => updateLine(idx, { discount_percent: Number(e.target.value) })}
              />
              <select
                className="form-select"
                style={{ padding: '0.35rem 0.35rem', fontSize: '0.78rem' }}
                value={it.gst_rate}
                onChange={(e) => updateLine(idx, { gst_rate: Number(e.target.value) })}
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>{r}%</option>
                ))}
              </select>
              <div style={{ fontWeight: 800, fontSize: '0.82rem', textAlign: 'right', color: '#0B2348' }}>
                ₹{lineTotal.toFixed(2)}
              </div>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="btn btn-outline btn-xs"
                style={{ color: '#DC2626', borderColor: '#FECDD3', padding: '0.3rem' }}
                disabled={items.length <= 1}
              >
                <Trash2 size={13} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-between items-center gap-3" style={{ marginTop: '0.75rem', paddingTop: '0.6rem', borderTop: '1px solid #CBD5E1', fontSize: '0.82rem' }}>
        <span style={{ color: '#475569' }}>
          Tax Regime: <strong>{isInterstate ? 'Interstate (IGST)' : 'Intrastate (CGST + SGST)'}</strong>
        </span>
        <div className="flex flex-wrap gap-4">
          <span>Taxable: <strong>₹{totals.taxable.toFixed(2)}</strong></span>
          {isInterstate ? (
            <span>IGST: <strong>₹{totals.gst.toFixed(2)}</strong></span>
          ) : (
            <>
              <span>CGST: <strong>₹{(totals.gst / 2).toFixed(2)}</strong></span>
              <span>SGST: <strong>₹{(totals.gst / 2).toFixed(2)}</strong></span>
            </>
          )}
          {shippingCharge > 0 && <span>Shipping: <strong>₹{Number(shippingCharge).toFixed(2)}</strong></span>}
          <span style={{ color: '#0B2348', fontSize: '0.92rem' }}>
            Grand Total: <strong>₹{(totals.total + (Number(shippingCharge) || 0)).toFixed(2)}</strong>
          </span>
          {typeof amountPaid === 'number' && amountPaid > 0 && (
            <span style={{ color: '#D97706' }}>
              Balance Due: <strong>₹{Math.max(0, totals.total + (Number(shippingCharge) || 0) - amountPaid).toFixed(2)}</strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
