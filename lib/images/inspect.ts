/**
 * Reads what the uploader needs to know about a JPEG, PNG or WebP file from its first bytes, without decoding it:
 * pixel size, the EXIF orientation of a JPEG, and whether a PNG or WebP is animated. Pure: no browser APIs.
 */
export type ImageInfo = {
  /** Size as stored in the file, before any EXIF rotation. */
  width: number;
  height: number;
  /** EXIF orientation 1-8 (JPEG only; 1 when absent). 5-8 turn the picture a quarter, so width and height swap on screen. */
  orientation: number;
  /** An animated PNG (APNG) or animated WebP: resizing on a canvas would keep only the first frame. */
  animated: boolean;
};

/** Enough of the file to find these headers in practice; EXIF and the PNG/WebP chunks before the pixels come first. */
export const INSPECT_BYTES = 256 * 1024;

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const u32be = (b: Uint8Array, at: number) => ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3];
const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u24le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const u32le = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16)) + ((b[at + 3] << 24) >>> 0);

/** The width and height as the picture appears on screen once its EXIF orientation is applied. */
export const displaySize = (info: ImageInfo) => (info.orientation >= 5 ? { width: info.height, height: info.width } : { width: info.width, height: info.height });

export function inspectImage(bytes: Uint8Array): ImageInfo | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && ascii(bytes, 1, 3) === "PNG") return inspectPng(bytes);
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) return inspectJpeg(bytes);
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return inspectWebp(bytes);
  return null;
}

function inspectPng(b: Uint8Array): ImageInfo | null {
  if (ascii(b, 12, 4) !== "IHDR") return null;
  const width = u32be(b, 16);
  const height = u32be(b, 20);
  // An APNG announces itself with an `acTL` chunk before the first image data.
  let animated = false;
  for (let at = 8; at + 8 <= b.length; ) {
    const len = u32be(b, at);
    const type = ascii(b, at + 4, 4);
    if (type === "acTL") animated = true;
    if (type === "IDAT" || type === "IEND") break;
    at += 12 + len;
  }
  return width && height ? { width, height, orientation: 1, animated } : null;
}

function inspectJpeg(b: Uint8Array): ImageInfo | null {
  let orientation = 1;
  for (let at = 2; at + 4 <= b.length; ) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      at += 2;
      continue;
    }
    const len = u16be(b, at + 2);
    if (marker === 0xe1 && ascii(b, at + 4, 6) === "Exif\0\0") orientation = exifOrientation(b, at + 10, at + 2 + len) ?? orientation;
    // Start-of-frame markers (C0-CF except the DHT, JPG and DAC tables) carry the size.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (at + 9 > b.length) return null;
      const height = u16be(b, at + 5);
      const width = u16be(b, at + 7);
      return width && height ? { width, height, orientation, animated: false } : null;
    }
    if (marker === 0xda || marker === 0xd9) return null;
    at += 2 + len;
  }
  return null;
}

/** Orientation tag (0x0112) of IFD0 in the TIFF block that starts at `tiff`. */
function exifOrientation(b: Uint8Array, tiff: number, end: number): number | null {
  if (tiff + 8 > Math.min(end, b.length)) return null;
  const le = ascii(b, tiff, 2) === "II";
  if (!le && ascii(b, tiff, 2) !== "MM") return null;
  const u16 = (at: number) => (le ? u16le(b, at) : u16be(b, at));
  const u32 = (at: number) => (le ? u32le(b, at) : u32be(b, at));
  const ifd = tiff + u32(tiff + 4);
  if (ifd + 2 > end) return null;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) return null;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

function inspectWebp(b: Uint8Array): ImageInfo | null {
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 ") {
    // Lossy: a 3-byte frame tag, the 9d 01 2a start code, then 14-bit width and height.
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff, orientation: 1, animated: false };
  }
  if (chunk === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = u32le(b, 21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, orientation: 1, animated: false };
  }
  if (chunk === "VP8X") {
    const animated = (b[20] & 0x02) !== 0;
    return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1, orientation: 1, animated };
  }
  return null;
}
