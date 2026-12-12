import type { PDFDocument, PDFImage } from 'pdf-lib';

export interface SignatureBytes {
  contentType: string;
  bytes: Uint8Array;
}

/**
 * Embeds the saved company signature in a PDF. PNG and JPEG are drawn.
 * WebP cannot be embedded by pdf-lib, so the document is drawn without the image.
 */
export async function embedSignature(
  document: PDFDocument,
  image: SignatureBytes | null | undefined,
): Promise<PDFImage | null> {
  if (!image || image.bytes.length === 0) {
    return null;
  }

  try {
    if (image.contentType === 'image/png') {
      return await document.embedPng(image.bytes);
    }

    if (image.contentType === 'image/jpeg') {
      return await document.embedJpg(image.bytes);
    }
  } catch {
    return null;
  }

  return null;
}
