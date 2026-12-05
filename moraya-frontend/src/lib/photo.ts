const OUTPUT_SIZE = 512;
const MAX_BYTES = 480 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

export function isAcceptedPhotoType(file: File): boolean {
  return ACCEPTED.includes(file.type);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

/**
 * Crops the picture to a centred square, scales it down to 512 px and
 * saves it as JPEG under the server's 512 KB limit.
 */
export async function prepareProfilePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  });

  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const target = Math.min(OUTPUT_SIZE, side);

    const canvas = document.createElement('canvas');
    canvas.width = target;
    canvas.height = target;

    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Canvas is not available.');
    }

    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      target,
      target,
    );

    for (const quality of [0.88, 0.8, 0.7, 0.6, 0.5, 0.4]) {
      const blob = await canvasToBlob(canvas, quality);

      if (blob && blob.size <= MAX_BYTES) {
        return blob;
      }
    }

    throw new Error('Photo is too large.');
  } finally {
    bitmap.close();
  }
}
