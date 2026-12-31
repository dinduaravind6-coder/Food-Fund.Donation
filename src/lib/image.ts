export interface CompressedImageResult {
  dataUrl: string;
  fileName: string;
  approxKB: number;
}

export interface CompressImageOptions {
  maxDim?: number;
  quality?: number;
  maxDataUrlLength?: number;
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB raw limit
const MAX_DATA_URL_LENGTH = 340000; // Fits safely inside Firestore rule limit (350000)

function encodeSourceToJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDim: number,
  quality: number
): string {
  const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight, 1));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

function encodeWithFallbacks(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  fileName: string,
  options?: CompressImageOptions
): CompressedImageResult {
  const limit = Math.min(options?.maxDataUrlLength ?? MAX_DATA_URL_LENGTH, MAX_DATA_URL_LENGTH);
  const startDim = options?.maxDim ?? 900;
  const startQuality = options?.quality ?? 0.78;

  let dataUrl = encodeSourceToJpeg(source, srcWidth, srcHeight, startDim, startQuality);
  if (dataUrl.length > limit) {
    dataUrl = encodeSourceToJpeg(source, srcWidth, srcHeight, Math.min(startDim, 720), Math.min(startQuality, 0.65));
  }
  if (dataUrl.length > limit) {
    dataUrl = encodeSourceToJpeg(source, srcWidth, srcHeight, 560, 0.55);
  }
  if (!dataUrl || dataUrl.length > limit) {
    throw new Error('This image is too complex to compress. Please choose a smaller photo.');
  }

  const approxKB = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
  return {
    dataUrl,
    fileName,
    approxKB,
  };
}

function decodeViaFileReader(file: File, options?: CompressImageOptions): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Could not process the selected image.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('The selected file could not be decoded as an image.'));
      img.onload = () => {
        try {
          resolve(encodeWithFallbacks(img, img.width, img.height, file.name, options));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Could not compress image.'));
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function readFileAsCompressedDataUrl(
  file: File,
  options?: CompressImageOptions
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image must be smaller than 10 MB.');
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        return encodeWithFallbacks(bitmap, bitmap.width, bitmap.height, file.name, options);
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall back to FileReader + Image decoding
    }
  }

  return decodeViaFileReader(file, options);
}
