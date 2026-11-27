import type { TKey } from './i18n';

export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
export const ACCEPTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

export function validateImageFile(file: File, t: (key: TKey) => string): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return t('image.errFormat');
  }
  if (file.size > 10 * 1024 * 1024) {
    return t('image.errSize');
  }
  return null;
}

export async function cropToSquare(
  file: File,
  maxSize: number = 400,
  quality: number = 0.85,
): Promise<Blob> {
  const img = await loadImage(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  const size = Math.min(img.width, img.height);
  const sx = (img.width - size) / 2;
  const sy = (img.height - size) / 2;

  const outSize = Math.min(size, maxSize);
  canvas.width = outSize;
  canvas.height = outSize;

  ctx.drawImage(img, sx, sy, size, size, 0, 0, outSize, outSize);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob!),
      'image/jpeg',
      quality,
    );
  });
}

export async function cropToSquareWithControls(
  file: File,
  zoom: number,
  offset: { x: number; y: number },
  maxSize: number = 400,
  quality: number = 0.85,
): Promise<Blob> {
  const img = await loadImage(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  const outSize = maxSize;
  canvas.width = outSize;
  canvas.height = outSize;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, outSize, outSize);

  const baseSize = Math.min(img.width, img.height);
  const srcSize = baseSize / zoom;

  const maxOffsetX = (img.width - srcSize) / 2;
  const maxOffsetY = (img.height - srcSize) / 2;
  const sx = img.width / 2 - srcSize / 2 + maxOffsetX * offset.x;
  const sy = img.height / 2 - srcSize / 2 + maxOffsetY * offset.y;

  ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, outSize, outSize);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob!),
      'image/jpeg',
      quality,
    );
  });
}

export async function compressImage(
  file: File,
  maxWidth: number = 1200,
  quality: number = 0.82,
): Promise<Blob> {
  const img = await loadImage(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  let { width, height } = img;
  if (width > maxWidth) {
    height = (height * maxWidth) / width;
    width = maxWidth;
  }

  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob!),
      'image/jpeg',
      quality,
    );
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
