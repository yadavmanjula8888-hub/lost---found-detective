import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function hasValidImageMagicBytes(buf: Buffer, ext: string): boolean {
  if (buf.length < 12) return false;
  if (ext === 'jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === 'png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (ext === 'webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export async function saveUploadedDataUrl(dataUrl: string): Promise<string> {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new Error('Invalid image format. Please upload a JPG, PNG, or WebP photograph.');
  }

  const mimeType = match[1].toLowerCase();
  const ext = ALLOWED_MIME_TO_EXT[mimeType];
  if (!ext) {
    throw new Error('Unsupported image MIME type.');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Image size must be between 1 byte and 5 MB.');
  }

  if (!hasValidImageMagicBytes(buffer, ext)) {
    throw new Error('Uploaded file content does not match a valid JPG, PNG, or WebP image.');
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const filename = `item_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const destination = path.resolve(UPLOADS_DIR, filename);
  if (!destination.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path.');
  }

  await fs.writeFile(destination, buffer);
  return `/uploads/${filename}`;
}

export async function loadImageAsInlineData(
  imageUrl: string
): Promise<{ mimeType: string; data: string } | null> {
  if (!imageUrl) return null;

  if (imageUrl.startsWith('data:')) {
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(imageUrl);
    if (!match) return null;
    return { mimeType: match[1].toLowerCase(), data: match[2] };
  }

  let filePath: string | null = null;
  if (imageUrl.startsWith('/uploads/')) {
    const rel = imageUrl.slice('/uploads/'.length);
    const resolved = path.resolve(UPLOADS_DIR, rel);
    if (resolved.startsWith(UPLOADS_DIR + path.sep)) {
      filePath = resolved;
    }
  } else if (imageUrl.startsWith('/src/assets/images/')) {
    const assetsDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
    const rel = imageUrl.slice('/src/assets/images/'.length);
    const resolved = path.resolve(assetsDir, rel);
    if (resolved.startsWith(assetsDir + path.sep)) {
      filePath = resolved;
    }
  }

  if (!filePath) return null;

  try {
    const bytes = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mimeType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return {
      mimeType,
      data: bytes.toString('base64'),
    };
  } catch {
    return null;
  }
}
