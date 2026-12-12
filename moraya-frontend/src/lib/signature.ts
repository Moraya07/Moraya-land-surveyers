/** Signature image rules. Same limits as the server (512 KB; JPEG, PNG or WebP). */
export const SIGNATURE_ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
export const SIGNATURE_MAX_BYTES = 480 * 1024; // under the server's 512 KB
const MAX_WIDTH = 900;

export type SignatureCheck =
  | { ok: true }
  | { ok: false; reason: 'type' | 'empty' };

export function checkSignatureFile(file: { type: string; size: number }): SignatureCheck {
  if (!SIGNATURE_ACCEPTED.includes(file.type)) return { ok: false, reason: 'type' };
  if (file.size <= 0) return { ok: false, reason: 'empty' };

  return { ok: true };
}

export function needsShrink(file: { size: number }): boolean {
  return file.size > SIGNATURE_MAX_BYTES;
}

/**
 * Returns a file the server accepts. A small file is sent as it is. A big one
 * is scaled down (keeping the aspect ratio and the transparent background) and
 * saved as PNG, then WebP if PNG is still too big.
 */
export async function prepareSignature(file: File): Promise<Blob> {
  if (!needsShrink(file)) return file;

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

  try {
    for (const width of [MAX_WIDTH, 700, 500, 350]) {
      const scale = Math.min(1, width / bitmap.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));

      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is not available.');

      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const [type, quality] of [['image/png', undefined], ['image/webp', 0.9]] as const) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), type, quality),
        );

        if (blob && blob.type === type && blob.size <= SIGNATURE_MAX_BYTES) return blob;
      }
    }

    throw new Error('Signature image is too large.');
  } finally {
    bitmap.close();
  }
}
