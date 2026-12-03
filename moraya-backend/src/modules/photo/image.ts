export const MAX_PHOTO_BYTES = 512 * 1024;
export const MIN_PHOTO_BYTES = 64;

export const PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type PhotoType = (typeof PHOTO_TYPES)[number];

function startsWith(
  bytes: Uint8Array,
  signature: readonly number[],
  offset = 0,
): boolean {
  if (bytes.length < offset + signature.length) return false;

  return signature.every(
    (value, index) => bytes[offset + index] === value,
  );
}

/**
 * Detects the real image type from the file's first bytes.
 * The Content-Type header is never trusted on its own.
 */
export function sniffImageType(
  bytes: Uint8Array,
): PhotoType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return 'image/jpeg';
  }

  if (
    startsWith(bytes, [
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ])
  ) {
    return 'image/png';
  }

  // WEBP: "RIFF" <size> "WEBP"
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return 'image/webp';
  }

  return null;
}

export type PhotoCheck =
  | { ok: true; type: PhotoType }
  | { ok: false; status: 413 | 422; message: string };

export function checkPhoto(
  bytes: Uint8Array,
  declaredType: string | null | undefined,
): PhotoCheck {
  if (bytes.length > MAX_PHOTO_BYTES) {
    return {
      ok: false,
      status: 413,
      message: 'Photo must be 512 KB or smaller.',
    };
  }

  if (bytes.length < MIN_PHOTO_BYTES) {
    return {
      ok: false,
      status: 422,
      message: 'Please choose a photo.',
    };
  }

  const detected = sniffImageType(bytes);

  if (!detected) {
    return {
      ok: false,
      status: 422,
      message: 'Photo must be a JPEG, PNG or WebP image.',
    };
  }

  const declared = (declaredType ?? '')
    .split(';')[0]
    ?.trim()
    .toLowerCase();

  if (
    declared &&
    declared.startsWith('image/') &&
    declared !== detected
  ) {
    return {
      ok: false,
      status: 422,
      message: 'The photo file type does not match its content.',
    };
  }

  return { ok: true, type: detected };
}
