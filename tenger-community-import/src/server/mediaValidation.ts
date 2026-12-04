export type ChannelMediaKind = 'profile' | 'banner';

export interface ValidatedImageUpload {
  buffer: Buffer;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
  extension: 'png' | 'jpg' | 'webp' | 'gif';
  sizeBytes: number;
}

export const MEDIA_LIMITS = {
  profile: 2 * 1024 * 1024, // 2 MB
  banner: 4 * 1024 * 1024, // 4 MB
  emoji: 512 * 1024, // 512 KB
} as const;

const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

function detectImageFromMagicBytes(
  buf: Buffer
): { mimeType: ValidatedImageUpload['mimeType']; extension: ValidatedImageUpload['extension'] } | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // GIF: GIF87a or GIF89a
  const gifSig = buf.subarray(0, 6).toString('ascii');
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return { mimeType: 'image/gif', extension: 'gif' };
  }

  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
}

export function validateImageUpload(input: {
  dataBase64: unknown;
  fileName?: unknown;
  mimeType?: unknown;
  maxBytes: number;
}): { ok: true; value: ValidatedImageUpload } | { ok: false; error: string } {
  if (typeof input.dataBase64 !== 'string' || !input.dataBase64.trim()) {
    return { ok: false, error: 'Зургийн өгөгдөл хоосон байна.' };
  }

  let rawBase64 = input.dataBase64.trim();
  let declaredFromDataUrl = '';
  const dataUrlMatch = /^data:([^;]+);base64,(.+)$/i.exec(rawBase64);
  if (dataUrlMatch) {
    declaredFromDataUrl = dataUrlMatch[1].toLowerCase();
    rawBase64 = dataUrlMatch[2];
  }

  // Reject oversized base64 strings before decoding
  const maxBase64Len = Math.ceil((input.maxBytes * 4) / 3) + 128;
  if (rawBase64.length > maxBase64Len) {
    const mbLabel =
      input.maxBytes >= 1024 * 1024
        ? `${(input.maxBytes / (1024 * 1024)).toFixed(0)} MB`
        : `${Math.round(input.maxBytes / 1024)} KB`;
    return { ok: false, error: `Файлын хэмжээ дээд хязгаар (${mbLabel})-аас хэтэрлээ.` };
  }

  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(rawBase64)) {
    return { ok: false, error: 'Зургийн base64 формат буруу байна.' };
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'Зургийн файл хоосон байна.' };
  }

  if (buffer.length > input.maxBytes) {
    const mbLabel =
      input.maxBytes >= 1024 * 1024
        ? `${(input.maxBytes / (1024 * 1024)).toFixed(0)} MB`
        : `${Math.round(input.maxBytes / 1024)} KB`;
    return { ok: false, error: `Файлын хэмжээ дээд хязгаар (${mbLabel})-аас хэтэрлээ.` };
  }

  if (typeof input.fileName === 'string' && input.fileName.includes('.')) {
    const ext = input.fileName.split('.').pop()?.toLowerCase() || '';
    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: 'Зөвхөн PNG, JPG, WEBP, GIF төрлийн зураг зөвшөөрөгдөнө.',
      };
    }
  }

  const detected = detectImageFromMagicBytes(buffer);
  if (!detected) {
    return {
      ok: false,
      error: 'Файлын агуулга хүчинтэй зураг (PNG, JPG, WEBP, GIF) биш байна.',
    };
  }

  const declared =
    declaredFromDataUrl ||
    (typeof input.mimeType === 'string' ? input.mimeType.toLowerCase().trim() : '');
  if (declared) {
    const normalizedDeclared = declared === 'image/jpg' ? 'image/jpeg' : declared;
    if (
      normalizedDeclared !== 'image/png' &&
      normalizedDeclared !== 'image/jpeg' &&
      normalizedDeclared !== 'image/webp' &&
      normalizedDeclared !== 'image/gif'
    ) {
      return {
        ok: false,
        error: 'Зөвхөн PNG, JPG, WEBP, GIF төрлийн зураг зөвшөөрөгдөнө.',
      };
    }
  }

  return {
    ok: true,
    value: {
      buffer,
      mimeType: detected.mimeType,
      extension: detected.extension,
      sizeBytes: buffer.length,
    },
  };
}

export function sanitizeEmojiName(
  raw: unknown
): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Emoji нэр оруулна уу.' };
  }
  const cleaned = raw.trim().replace(/^:+|:+$/g, '').toLowerCase();
  if (!/^[a-z0-9_]{2,24}$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Emoji нэр 2–24 тэмдэгттэй, зөвхөн жижиг латин үсэг, тоо болон "_" агуулна.',
    };
  }
  return { ok: true, name: cleaned };
}
