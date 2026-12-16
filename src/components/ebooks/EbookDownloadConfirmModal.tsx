import React from 'react';
import { Download, BookOpen, X, ShieldCheck, AlertCircle } from 'lucide-react';

interface EbookDownloadConfirmModalProps {
  bookTitle: string;
  fileSizeHint?: string;
  onConfirmDownload: () => void;
  onReadOnline?: () => void;
  onCancel: () => void;
}

export const triggerConfirmedPdfDownload = (url: string, filename?: string) => {
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  if (filename) {
    link.download = filename;
  }
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const EbookDownloadConfirmModal: React.FC<EbookDownloadConfirmModalProps> = ({
  bookTitle,
  fileSizeHint,
  onConfirmDownload,
  onReadOnline,
  onCancel,
}) => {
  return (
    <div
      className="modal-overlay"
      onClick={onCancel}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(4px)',
        zIndex: 10120,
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
          maxWidth: '460px',
          background: '#FFFFFF',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
          border: '1px solid #E2E8F0',
        }}
      >
        <div
          style={{
            background: '#5B2C48',
            color: '#FFFFFF',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div className="flex items-center gap-2">
            <Download size={18} color="#FDE68A" />
            <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#FFFFFF' }}>
              Confirm E-Book PDF Download
            </h4>
          </div>
          <button
            onClick={onCancel}
            aria-label="Cancel download"
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              color: '#FFFFFF',
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '1.35rem' }}>
          <div
            style={{
              background: '#FAF5F8',
              border: '1px solid rgba(91, 44, 72, 0.2)',
              borderRadius: '10px',
              padding: '0.85rem 1rem',
              marginBottom: '1rem',
            }}
          >
            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0B2348' }}>{bookTitle}</div>
            {fileSizeHint && (
              <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.2rem' }}>{fileSizeHint}</div>
            )}
          </div>

          <p style={{ fontSize: '0.86rem', color: '#475569', lineHeight: 1.55, marginBottom: '0.9rem' }}>
            Do you want to download this licensed E-Book PDF to your device? Nothing is downloaded automatically without your confirmation.
          </p>

          <div
            className="flex items-start gap-2"
            style={{
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              borderRadius: '8px',
              padding: '0.65rem 0.85rem',
              fontSize: '0.78rem',
              color: '#065F46',
              marginBottom: '1.2rem',
            }}
          >
            <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>
              You can also open and read this E-Book directly on our website anytime from <strong>My Library</strong> without downloading.
            </span>
          </div>

          <div className="flex flex-wrap gap-2 justify-end">
            {onReadOnline && (
              <button
                type="button"
                onClick={onReadOnline}
                className="btn btn-outline btn-sm"
                style={{
                  borderColor: '#5B2C48',
                  color: '#5B2C48',
                  fontWeight: 700,
                  borderRadius: '8px',
                  marginRight: 'auto',
                }}
              >
                <BookOpen size={14} /> Read on Website
              </button>
            )}
            <button
              type="button"
              onClick={onCancel}
              className="btn btn-outline btn-sm"
              style={{ borderColor: '#CBD5E1', color: '#475569', fontWeight: 700, borderRadius: '8px' }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirmDownload}
              className="btn btn-sm"
              style={{
                background: '#5B2C48',
                color: '#FFFFFF',
                border: 'none',
                fontWeight: 700,
                borderRadius: '8px',
                padding: '0.5rem 1rem',
              }}
            >
              <Download size={14} /> Yes, Download PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
