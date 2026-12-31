import { useEffect, useState } from 'react';
import { Download, Eye, FileText, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  dataUrlToBlobUrl,
  isSafeDocumentDataUrl,
  renderPdfDataUrlToImageUrl,
} from '../lib/documents';
import type { MedicalSharedDoc } from '../types';

interface MedicalDocumentsViewerProps {
  docs: MedicalSharedDoc[];
  loading?: boolean;
  emptyLabel?: string;
  includeQr?: boolean;
  title?: string;
  compact?: boolean;
}

const DOC_TYPE_ORDER: Record<MedicalSharedDoc['docType'], number> = {
  med_cert: 0,
  bill: 1,
  supporting: 2,
  qr: 3,
};

export function MedicalDocumentsViewer({
  docs,
  loading = false,
  emptyLabel = 'No document images uploaded for this request yet.',
  includeQr = true,
  title = 'Submitted Medical Documents',
  compact = false,
}: MedicalDocumentsViewerProps) {
  const [previewDoc, setPreviewDoc] = useState<MedicalSharedDoc | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [renderedPdfImages, setRenderedPdfImages] = useState<Record<string, string>>({});
  const [zoom, setZoom] = useState<1 | 1.5 | 2>(1);

  const visibleDocs = (includeQr ? docs : docs.filter((d) => d.docType !== 'qr'))
    .slice()
    .sort((a, b) => (DOC_TYPE_ORDER[a.docType] ?? 9) - (DOC_TYPE_ORDER[b.docType] ?? 9));

  // Automatically convert any legacy PDF documents to crisp viewable images
  useEffect(() => {
    let cancelled = false;
    const pdfDocs = visibleDocs.filter(
      (d) =>
        d.mimeType === 'application/pdf' &&
        isSafeDocumentDataUrl(d.dataUrl) &&
        !renderedPdfImages[d.docId]
    );
    if (pdfDocs.length === 0) return undefined;

    for (const pdfDoc of pdfDocs) {
      void renderPdfDataUrlToImageUrl(pdfDoc.dataUrl).then((imgUrl) => {
        if (!cancelled && imgUrl) {
          setRenderedPdfImages((prev) => ({ ...prev, [pdfDoc.docId]: imgUrl }));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [docs, includeQr]);

  useEffect(() => {
    setZoom(1);
    if (!previewDoc) {
      setPreviewBlobUrl(null);
      return undefined;
    }
    if (
      previewDoc.mimeType === 'application/pdf' &&
      !renderedPdfImages[previewDoc.docId]
    ) {
      const url = dataUrlToBlobUrl(previewDoc.dataUrl, 'application/pdf');
      setPreviewBlobUrl(url);
      return () => {
        if (url) URL.revokeObjectURL(url);
      };
    }
    setPreviewBlobUrl(null);
    return undefined;
  }, [previewDoc, renderedPdfImages]);

  const getDisplayImageUrl = (docItem: MedicalSharedDoc): string | null => {
    if (!isSafeDocumentDataUrl(docItem.dataUrl)) return null;
    if (docItem.mimeType.startsWith('image/')) return docItem.dataUrl;
    return renderedPdfImages[docItem.docId] || null;
  };

  const handleDownload = (docItem: MedicalSharedDoc) => {
    if (!isSafeDocumentDataUrl(docItem.dataUrl)) return;
    const blobUrl = dataUrlToBlobUrl(docItem.dataUrl, docItem.mimeType);
    if (!blobUrl) return;
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    const fallbackExt = docItem.mimeType === 'application/pdf' ? 'pdf' : 'jpg';
    const baseName = docItem.fileName || `${docItem.docId}.${fallbackExt}`;
    anchor.download = baseName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  };

  const activePreviewImageUrl = previewDoc ? getDisplayImageUrl(previewDoc) : null;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className={`${compact ? 'text-xs' : 'text-sm'} font-bold text-[#0B2545]`}>
          {title}
        </h3>
        <span className="text-xs text-[#4A6587] tabular-nums">
          {visibleDocs.length} {visibleDocs.length === 1 ? 'image' : 'images'}
        </span>
      </div>

      {loading ? (
        <div
          className={`rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] ${
            compact ? 'p-2.5' : 'p-4'
          } text-xs text-[#4A6587]`}
        >
          Loading document images...
        </div>
      ) : visibleDocs.length === 0 ? (
        <div
          className={`rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] ${
            compact ? 'p-2.5' : 'p-4'
          } text-xs text-[#4A6587]`}
        >
          {emptyLabel}
        </div>
      ) : compact ? (
        <div className="grid grid-cols-3 gap-2">
          {visibleDocs.slice(0, 3).map((docItem) => {
            const imgUrl = getDisplayImageUrl(docItem);
            const safe = isSafeDocumentDataUrl(docItem.dataUrl);
            return (
              <button
                key={docItem.docId}
                type="button"
                disabled={!safe}
                onClick={() => setPreviewDoc(docItem)}
                title={`View ${docItem.label}`}
                className="group relative h-20 rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] overflow-hidden text-left cursor-pointer hover:border-[#F42E79] focus:outline-none focus:ring-2 focus:ring-[#F42E79]"
              >
                {imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={docItem.label}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#0B2545] p-1">
                    <FileText className="w-4 h-4 text-[#F42E79]" aria-hidden="true" />
                    <span className="text-[10px] font-medium truncate w-full text-center">
                      {docItem.label}
                    </span>
                  </div>
                )}
                <span className="absolute inset-x-0 bottom-0 bg-[#0B2545]/70 text-white text-[10px] font-medium px-1.5 py-0.5 truncate">
                  {docItem.label}
                </span>
              </button>
            );
          })}
          {visibleDocs.length > 3 && (
            <button
              type="button"
              onClick={() => setPreviewDoc(visibleDocs[3])}
              className="col-span-3 text-xs font-semibold text-[#F42E79] hover:underline text-left cursor-pointer"
            >
              +{visibleDocs.length - 3} more document {visibleDocs.length - 3 === 1 ? 'image' : 'images'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibleDocs.map((docItem) => {
            const safe = isSafeDocumentDataUrl(docItem.dataUrl);
            const imgUrl = getDisplayImageUrl(docItem);
            return (
              <div
                key={docItem.docId}
                className="rounded-xl border border-[#B9D0EC] bg-white overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  disabled={!safe}
                  onClick={() => setPreviewDoc(docItem)}
                  className="h-44 w-full bg-[#F0F7FF] border-b border-[#B9D0EC] flex items-center justify-center overflow-hidden cursor-pointer hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#F42E79] disabled:cursor-default"
                  aria-label={`Open full image of ${docItem.label}`}
                >
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={docItem.label}
                      className="w-full h-full object-contain bg-white"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-[#0B2545]">
                      <FileText className="w-8 h-8 text-[#F42E79]" aria-hidden="true" />
                      <span className="text-xs font-semibold uppercase">
                        {docItem.mimeType === 'application/pdf' ? 'Rendering PDF...' : 'Image'}
                      </span>
                    </div>
                  )}
                </button>
                <div className="p-3 flex flex-col gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#0B2545] truncate">{docItem.label}</p>
                    <p className="text-xs text-[#4A6587] truncate">{docItem.fileName}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!safe}
                      onClick={() => setPreviewDoc(docItem)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0F7FF] text-[#0B2545] text-xs font-semibold hover:bg-[#0A4EC4] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      View Image
                    </button>
                    <button
                      type="button"
                      disabled={!safe}
                      onClick={() => handleDownload(docItem)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Save
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full-size Zoomable Image Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[70] bg-[#0B2545]/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.label}
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="ff-modal-enter w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl border border-[#D6E4F5] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#B9D0EC] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0B2545] truncate">{previewDoc.label}</p>
                <p className="text-xs text-[#4A6587] truncate">{previewDoc.fileName}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activePreviewImageUrl && (
                  <div className="inline-flex items-center rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] overflow-hidden">
                    <button
                      type="button"
                      aria-label="Zoom out"
                      disabled={zoom === 1}
                      onClick={() => setZoom((z) => (z === 2 ? 1.5 : 1))}
                      className="p-1.5 text-[#0B2545] hover:bg-[#ECF4FF] disabled:opacity-40 cursor-pointer"
                    >
                      <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="px-2 text-xs font-semibold text-[#0B2545] tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      aria-label="Zoom in"
                      disabled={zoom === 2}
                      onClick={() => setZoom((z) => (z === 1 ? 1.5 : 2))}
                      className="p-1.5 text-[#0B2545] hover:bg-[#ECF4FF] disabled:opacity-40 cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleDownload(previewDoc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download
                </button>
                <button
                  type="button"
                  aria-label="Close document preview"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg text-[#4A6587] hover:bg-[#ECF4FF] hover:text-[#0B2545] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-[#F0F7FF] p-4 flex items-start justify-center min-h-[320px]">
              {activePreviewImageUrl ? (
                <img
                  src={activePreviewImageUrl}
                  alt={previewDoc.label}
                  className={`rounded-lg border border-[#B9D0EC] bg-white transition-all ${
                    zoom === 1
                      ? 'max-w-full max-h-[75vh] object-contain my-auto'
                      : zoom === 1.5
                      ? 'w-[150%] max-w-none h-auto'
                      : 'w-[200%] max-w-none h-auto'
                  }`}
                />
              ) : previewBlobUrl ? (
                <iframe
                  src={previewBlobUrl}
                  title={previewDoc.label}
                  className="w-full h-[72vh] rounded-lg border border-[#B9D0EC] bg-white"
                />
              ) : (
                <p className="text-xs text-[#4A6587] my-auto">
                  Preview unavailable in this browser. Click Download above to view the file.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
