import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Download,
  ShieldCheck,
  Maximize2,
  Minimize2,
  ListOrdered,
  FileText,
} from 'lucide-react';
import { Ebook } from '../../types';
import { EbookDownloadConfirmModal, triggerConfirmedPdfDownload } from './EbookDownloadConfirmModal';

interface EbookReaderModalProps {
  book: Ebook;
  readUrl: string;
  downloadUrl: string;
  invoiceNumber?: string;
  onClose: () => void;
  onDownloaded?: () => void;
}

export const EbookReaderModal: React.FC<EbookReaderModalProps> = ({
  book,
  readUrl,
  downloadUrl,
  invoiceNumber,
  onClose,
  onDownloaded,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showToc, setShowToc] = useState(false);
  const [confirmDownloadOpen, setConfirmDownloadOpen] = useState(false);

  const inlineViewerSrc = readUrl.includes('#') ? readUrl : `${readUrl}#toolbar=0&navpanes=0&view=FitH`;

  const handleConfirmedDownload = () => {
    setConfirmDownloadOpen(false);
    triggerConfirmedPdfDownload(downloadUrl, `${book.slug || book.id}.pdf`);
    if (onDownloaded) {
      setTimeout(onDownloaded, 1200);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(6px)',
        zIndex: 10080,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isFullscreen ? '0' : '0.85rem',
      }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: isFullscreen ? '100vw' : '1140px',
          height: isFullscreen ? '100vh' : '92vh',
          background: '#FFFFFF',
          borderRadius: isFullscreen ? '0' : '16px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.55)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Top Reader Toolbar */}
        <div
          style={{
            background: 'linear-gradient(135deg, #5B2C48 0%, #3E1C31 100%)',
            color: '#FFFFFF',
            padding: '0.85rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <div className="flex items-center gap-3" style={{ minWidth: 0, flex: '1 1 260px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(255,255,255,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <BookOpen size={20} color="#FDE68A" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.68rem', color: '#FDE68A', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Kogniti Minds On-Site E-Book Reader • {book.pages} Pages
              </div>
              <h3 style={{ margin: 0, color: '#FFFFFF', fontSize: '1rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {book.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
            {book.tableOfContents && book.tableOfContents.length > 0 && (
              <button
                type="button"
                onClick={() => setShowToc((prev) => !prev)}
                className="btn btn-sm"
                style={{
                  background: showToc ? '#FDE68A' : 'rgba(255,255,255,0.15)',
                  color: showToc ? '#3E1C31' : '#FFFFFF',
                  border: 'none',
                  fontWeight: 700,
                  borderRadius: '8px',
                  fontSize: '0.78rem',
                }}
              >
                <ListOrdered size={14} /> Contents
              </button>
            )}

            <button
              type="button"
              onClick={() => setConfirmDownloadOpen(true)}
              className="btn btn-sm"
              style={{
                background: '#FFFFFF',
                color: '#5B2C48',
                border: 'none',
                fontWeight: 800,
                borderRadius: '8px',
                fontSize: '0.78rem',
              }}
            >
              <Download size={14} /> Download PDF
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen reader'}
              style={{
                background: 'rgba(255,255,255,0.15)',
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
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close E-Book Reader"
              style={{
                background: 'rgba(255,255,255,0.15)',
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
        </div>

        {/* Main Split: Optional TOC Sidebar + Embedded PDF Reader */}
        <div style={{ flex: 1, display: 'flex', minHeight: 0, background: '#1E293B' }}>
          {showToc && book.tableOfContents && book.tableOfContents.length > 0 && (
            <aside
              style={{
                width: '290px',
                maxWidth: '40vw',
                background: '#FAF5F8',
                borderRight: '1px solid #E2E8F0',
                padding: '1.1rem',
                overflowY: 'auto',
                flexShrink: 0,
              }}
            >
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#5B2C48', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.75rem' }}>
                Table of Contents
              </div>
              <ol style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.82rem', color: '#1E293B', lineHeight: 1.45 }}>
                {book.tableOfContents.map((ch, idx) => (
                  <li key={idx} style={{ fontWeight: 600 }}>{ch}</li>
                ))}
              </ol>
              <div style={{ marginTop: '1.25rem', paddingTop: '0.9rem', borderTop: '1px solid #E2E8F0', fontSize: '0.76rem', color: '#64748B' }}>
                <div><strong>Author:</strong> {book.author}</div>
                <div style={{ marginTop: '0.2rem' }}><strong>Publisher:</strong> {book.publisher}</div>
                {invoiceNumber && (
                  <div style={{ marginTop: '0.2rem' }}><strong>License Invoice:</strong> {invoiceNumber}</div>
                )}
              </div>
            </aside>
          )}

          <div style={{ flex: 1, minWidth: 0, position: 'relative', display: 'flex', flexDirection: 'column' }}>
            <iframe
              src={inlineViewerSrc}
              title={`Read ${book.title}`}
              style={{ width: '100%', height: '100%', border: 'none', display: 'block', background: '#FFFFFF' }}
            />
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '0.65rem 1.25rem',
            background: '#F8FAFC',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            fontSize: '0.76rem',
            color: '#475569',
          }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} color="#059669" />
            <span>
              Reading online directly on Kogniti Minds — PDF downloads only when you confirm.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <FileText size={14} color="#5B2C48" />
            <span style={{ fontWeight: 700, color: '#5B2C48' }}>
              {book.language} • {book.edition}
            </span>
          </div>
        </div>
      </div>

      {confirmDownloadOpen && (
        <EbookDownloadConfirmModal
          bookTitle={book.title}
          fileSizeHint={`${book.pages} pages • Verified PDF License${invoiceNumber ? ` • ${invoiceNumber}` : ''}`}
          onConfirmDownload={handleConfirmedDownload}
          onCancel={() => setConfirmDownloadOpen(false)}
        />
      )}
    </div>
  );
};
