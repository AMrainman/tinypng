import { encode as encodeJpeg } from '@jsquash/jpeg';
import { encode as encodeWebp } from '@jsquash/webp';
import UPNG from 'upng-js';

export async function compressImage(file: File, options: { maxWidthOrHeight: number, quality: number, convertToWebP: boolean }): Promise<File> {
  // 1. Read image and get ImageData
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
  });

  // 2. Calculate new dimensions
  let { width, height } = img;
  if (width > options.maxWidthOrHeight || height > options.maxWidthOrHeight) {
    if (width > height) {
      height = Math.round((height * options.maxWidthOrHeight) / width);
      width = options.maxWidthOrHeight;
    } else {
      width = Math.round((width * options.maxWidthOrHeight) / height);
      height = options.maxWidthOrHeight;
    }
  }

  // 3. Draw to canvas to get ImageData
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get canvas context');
  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  URL.revokeObjectURL(img.src);

  // 4. Compress based on format
  const isJpeg = file.type === 'image/jpeg' || file.type === 'image/jpg';
  const isPng = file.type === 'image/png';
  
  let buffer: ArrayBuffer;
  let mimeType = file.type;
  let extension = file.name.split('.').pop() || '';

  if (options.convertToWebP) {
    buffer = await encodeWebp(imageData, { quality: options.quality * 100 });
    mimeType = 'image/webp';
    extension = 'webp';
  } else if (isJpeg) {
    buffer = await encodeJpeg(imageData, { quality: options.quality * 100 });
  } else if (isPng) {
    // UPNG.js for lossy PNG compression (TinyPNG style)
    // 256 colors is a good default for lossy PNG
    const colors = Math.max(2, Math.min(256, Math.round(options.quality * 256)));
    buffer = UPNG.encode([imageData.data.buffer], width, height, colors);
  } else {
    // Fallback for other types (e.g., gif, bmp) - convert to WebP or JPEG
    buffer = await encodeWebp(imageData, { quality: options.quality * 100 });
    mimeType = 'image/webp';
    extension = 'webp';
  }

  // 5. Create new File
  const newName = file.name.replace(/\.[^/.]+$/, `.${extension}`);
  return new File([buffer], newName, { type: mimeType });
}
