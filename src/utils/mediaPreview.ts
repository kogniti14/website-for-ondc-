import { getProductionApiUrl } from '../services/apiConfig';

const blobUrlCache = new Map<string, string>();

export const isPdfMedia = (url?: string, mimeOrType?: string): boolean => {
  const mt = String(mimeOrType || '').toLowerCase();
  if (mt.includes('pdf') || mt === 'application/pdf') return true;
  const u = String(url || '').trim().toLowerCase();
  if (!u) return false;
  if (u.startsWith('data:application/pdf')) return true;
  const pathPart = u.split('?')[0].split('#')[0];
  return pathPart.endsWith('.pdf');
};

export const resolveMediaUrl = (rawUrl?: string): string => {
  const raw = String(rawUrl || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  const normalized = raw.startsWith('/') ? raw : `/${raw}`;
  return getProductionApiUrl(normalized);
};

export const toPreviewableUrl = (rawUrl?: string, forceMime?: string): string => {
  const resolved = resolveMediaUrl(rawUrl);
  if (!resolved) return '';

  if (resolved.startsWith('data:') && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const cacheKey = `${forceMime || ''}:${resolved}`;
    const existing = blobUrlCache.get(cacheKey);
    if (existing) return existing;

    try {
      const commaIdx = resolved.indexOf(',');
      if (commaIdx > 0) {
        const header = resolved.slice(0, commaIdx);
        const body = resolved.slice(commaIdx + 1);
        const detectedMime = header.match(/data:([^;]+)/)?.[1] || forceMime || 'application/octet-stream';
        const isBase64 = header.includes(';base64');
        let bytes: Uint8Array;
        if (isBase64) {
          const bin = atob(body);
          bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
          }
        } else {
          bytes = new TextEncoder().encode(decodeURIComponent(body));
        }
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const blob = new Blob([copy], { type: detectedMime });
        const blobUrl = URL.createObjectURL(blob);
        blobUrlCache.set(cacheKey, blobUrl);
        return blobUrl;
      }
    } catch {
      return resolved;
    }
  }

  return resolved;
};

export const openSafeMediaPreview = (rawUrl?: string, forceMime?: string): void => {
  const safeUrl = toPreviewableUrl(rawUrl, forceMime);
  if (!safeUrl || typeof window === 'undefined') return;
  const opened = window.open(safeUrl, '_blank', 'noopener,noreferrer');
  if (!opened && typeof document !== 'undefined') {
    const a = document.createElement('a');
    a.href = safeUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
};

export const triggerSafeMediaDownload = (rawUrl?: string, fileName: string = 'document', forceMime?: string): void => {
  const safeUrl = toPreviewableUrl(rawUrl, forceMime);
  if (!safeUrl || typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = safeUrl;
  a.download = fileName;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};
