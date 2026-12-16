import React from 'react';
import { X, BookOpen, FileText, ShoppingBag, ExternalLink, ShieldCheck } from 'lucide-react';
import { Ebook } from '../../types';
import { getProductionApiUrl } from '../../services/apiConfig';

interface EbookPreviewModalProps {
  book: Ebook;
  onClose: () => void;
  onBuyNow: (book: Ebook) => void;
}

export const EbookPreviewModal: React.FC<EbookPreviewModalProps> = ({ book, onClose, onBuyNow }) => {
  const previewSrc = book.samplePreviewUrl
    ? book.samplePreviewUrl.startsWith('http')
      ? book.samplePreviewUrl
      : getProductionApiUrl(book.samplePreviewUrl)
    : getProductionApiUrl(`/api/ebooks.php?action=preview&id=${encodeURIComponent(book.id)}`);

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(6px)',
        zIndex: 10040,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '920px',
          background: '#FFFFFF',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92vh',
        }}
      >
        <div
          style={{
            background: 'linear-gradient(135deg, #5B2C48 0%, #3E1C31 100%)',
            color: '#FFFFFF',
            padding: '1.1rem 1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div className="flex items-center gap-3" style={{ minWidth: 0 }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(255,255,255,0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <BookOpen size={20} color="#FDE68A" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#FDE68A', fontWeight: 700 }}>
                Sample Preview • {book.samplePreviewPages || 5} Pages Excerpt
              </div>
              <h3 style={{ color: '#FFFFFF', fontSize: '1.05rem', fontWeight: 700, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {book.title}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Preview"
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              color: '#FFFFFF',
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1rem 1.5rem', background: '#FAF5F8', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div className="flex items-center gap-2" style={{ fontSize: '0.82rem', color: '#475569' }}>
            <FileText size={16} color="#5B2C48" />
            <span>
              <strong>{book.pages} Pages</strong> total in full PDF • Author: <strong>{book.author}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={previewSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline btn-sm"
              style={{ borderColor: '#5B2C48', color: '#5B2C48', fontSize: '0.8rem' }}
            >
              <ExternalLink size={14} /> Open Sample PDF in New Tab
            </a>
            <button
              onClick={() => {
                onClose();
                onBuyNow(book);
              }}
              className="btn btn-sm"
              style={{
                background: '#5B2C48',
                color: '#FFFFFF',
                border: 'none',
                fontWeight: 700,
                padding: '0.45rem 1rem',
                borderRadius: '8px',
              }}
            >
              <ShoppingBag size={14} /> Buy Full E-Book (₹{book.sellingPrice.toLocaleString('en-IN')})
            </button>
          </div>
        </div>

        <div style={{ flex: 1, minHeight: '460px', background: '#1E293B', position: 'relative' }}>
          <iframe
            src={previewSrc.includes('#') ? previewSrc : `${previewSrc}#toolbar=0&navpanes=0&view=FitH`}
            title={`Sample preview of ${book.title}`}
            style={{ width: '100%', height: '520px', border: 'none', display: 'block', background: '#FFFFFF' }}
          />
        </div>

        <div style={{ padding: '0.85rem 1.5rem', background: '#F8FAFC', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div className="flex items-center gap-2" style={{ fontSize: '0.78rem', color: '#64748B' }}>
            <ShieldCheck size={15} color="#059669" />
            <span>Instant encrypted download & GST Tax Invoice issued immediately after payment verification.</span>
          </div>
          <span style={{ fontSize: '0.76rem', color: '#5B2C48', fontWeight: 700 }}>
            KOGNITI MINDS PRIVATE LIMITED
          </span>
        </div>
      </div>
    </div>
  );
};
