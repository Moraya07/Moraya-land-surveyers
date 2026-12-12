/**
 * Pixel size of a PNG or JPEG, read from the file header.
 * Used by the Excel export to keep the signature at its real proportions.
 * Returns null for anything else (WebP is not embedded in the workbook).
 */
export function imageSize(
  bytes: Uint8Array,
): { type: 'png' | 'jpeg'; width: number; height: number } | null {
  // PNG: 8-byte signature, then the IHDR chunk (width, height as big-endian uint32).
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16);
    const height = view.getUint32(20);

    return width > 0 && height > 0 ? { type: 'png', width, height } : null;
  }

  // JPEG: walk the segments until a start-of-frame marker.
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 2;

    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }

      const marker = bytes[offset + 1] as number;

      if (marker === 0xff) {
        offset += 1;
        continue;
      }

      // Markers without a length: RSTn, SOI, EOI, TEM.
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }

      const length = view.getUint16(offset + 2);
      const isFrame =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;

      if (isFrame) {
        const height = view.getUint16(offset + 5);
        const width = view.getUint16(offset + 7);

        return width > 0 && height > 0 ? { type: 'jpeg', width, height } : null;
      }

      offset += 2 + length;
    }
  }

  return null;
}
