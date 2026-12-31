export type MedicalDocType = 'med_cert' | 'bill' | 'supporting' | 'qr';
export type AllowedDocMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

export interface UploadedMedicalDocument {
  docId: string;
  docType: MedicalDocType;
  label: string;
  fileName: string;
  mimeType: AllowedDocMime;
  dataUrl: string;
  approxKB: number;
}

const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024;
const MAX_STORED_DATA_URL_LENGTH = 480000; // Fits safely inside Firestore rule limit (500000)

const SAFE_DOC_DATA_URL_REGEX =
  /^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;

export function isSafeDocumentDataUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  if (url.length > 500000) return false;
  return SAFE_DOC_DATA_URL_REGEX.test(url);
}

let pdfjsInitPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function getPdfJs() {
  if (!pdfjsInitPromise) {
    pdfjsInitPromise = (async () => {
      const [pdfjsLib, workerModule] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
      return pdfjsLib;
    })();
  }
  return pdfjsInitPromise;
}

function encodeCanvasWithMaxSize(
  sourceCanvas: HTMLCanvasElement,
  maxLen: number
): string {
  const attempts: Array<[number, number]> = [
    [1280, 0.84],
    [1100, 0.78],
    [940, 0.72],
    [780, 0.64],
    [640, 0.56],
  ];
  for (const [maxDim, quality] of attempts) {
    const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height, 1));
    const width = Math.max(1, Math.round(sourceCanvas.width * scale));
    const height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(sourceCanvas, 0, 0, width, height);
    const out = canvas.toDataURL('image/jpeg', quality);
    if (out && out.length <= maxLen) return out;
  }
  return '';
}

function encodeImageWithMaxSize(img: HTMLImageElement, maxLen: number): string {
  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = Math.max(1, img.width);
  sourceCanvas.height = Math.max(1, img.height);
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sourceCanvas.width, sourceCanvas.height);
  ctx.drawImage(img, 0, 0, sourceCanvas.width, sourceCanvas.height);
  return encodeCanvasWithMaxSize(sourceCanvas, maxLen);
}

async function renderPdfBytesToCanvas(bytes: Uint8Array): Promise<HTMLCanvasElement> {
  const pdfjsLib = await getPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetScale = Math.min(2.2, Math.max(1, 1280 / Math.max(baseViewport.width, baseViewport.height, 1)));
    const viewport = page.getViewport({ scale: targetScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    await page.render({ canvas, viewport }).promise;
    return canvas;
  } finally {
    await loadingTask.destroy();
  }
}

export async function renderPdfDataUrlToImageUrl(dataUrl: string): Promise<string | null> {
  if (!isSafeDocumentDataUrl(dataUrl)) return null;
  if (!dataUrl.startsWith('data:application/pdf;base64,')) return null;
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const canvas = await renderPdfBytesToCanvas(bytes);
    const rendered = encodeCanvasWithMaxSize(canvas, MAX_STORED_DATA_URL_LENGTH);
    return rendered || canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return null;
  }
}

export async function readMedicalDocument(
  file: File,
  docId: string,
  docType: MedicalDocType,
  label: string
): Promise<UploadedMedicalDocument> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.startsWith('image/');

  if (!isPdf && !isImage) {
    throw new Error('Only PDF, JPG, PNG, or WebP files are allowed.');
  }
  if (docType === 'qr' && !isImage) {
    throw new Error('Payment UPI QR Code must be an image (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Each document must be smaller than 10 MB.');
  }

  if (isPdf) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let dataUrl = '';
    try {
      const canvas = await renderPdfBytesToCanvas(bytes);
      dataUrl = encodeCanvasWithMaxSize(canvas, MAX_STORED_DATA_URL_LENGTH);
    } catch {
      throw new Error(
        'Could not convert this PDF into a viewable image. Please upload a clear photo or screenshot (JPG, PNG, or WebP).'
      );
    }
    if (!dataUrl || !isSafeDocumentDataUrl(dataUrl)) {
      throw new Error(
        'Could not compress this PDF page enough to display as an image. Please upload a clear screenshot (JPG, PNG, or WebP).'
      );
    }
    const approxKB = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
    return {
      docId,
      docType,
      label,
      fileName: file.name.slice(0, 200),
      mimeType: 'image/jpeg',
      dataUrl,
      approxKB,
    };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Could not process the selected file.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('The selected image could not be decoded.'));
      img.onload = () => {
        const dataUrl = encodeImageWithMaxSize(img, MAX_STORED_DATA_URL_LENGTH);
        if (!dataUrl || !isSafeDocumentDataUrl(dataUrl)) {
          reject(new Error('Could not compress this image enough. Please upload a smaller image.'));
          return;
        }
        const approxKB = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
        resolve({
          docId,
          docType,
          label,
          fileName: file.name.slice(0, 200),
          mimeType: 'image/jpeg',
          dataUrl,
          approxKB,
        });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBlobUrl(dataUrl: string, mimeType: string): string | null {
  if (!isSafeDocumentDataUrl(dataUrl)) return null;
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
