// What a decoder needs to know about a photo before it decodes it, read
// straight from the file bytes: the pixel dimensions (JPEG SOF, PNG IHDR)
// and the JPEG EXIF orientation tag. The visual-check handler uses these to
// decide whether a photo can be decoded inside the Worker at all, and how
// to bake the orientation in before the vision model sees the copy. All of
// this is header parsing and pure typed-array math — no decode, no DOM, no
// exception can leave these functions.

/** The EXIF orientation tag of a JPEG: 0 when absent or unreadable, else
 * 2–8 as EXIF defines (2 flip-h, 3 180°, 4 flip-v, 5 transpose, 6 90° CW,
 * 7 transverse, 8 90° CCW). A photo without the tag is shown as stored, so
 * nothing needs rotating. */
export function jpegOrientation(bytes) {
  try {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 0;
    let i = 2;
    while (i + 4 <= bytes.length) {
      const marker = bytes[i + 1];
      if (bytes[i] !== 0xff || marker === 0xff || marker === 0x00) return 0;
      // Standalone markers carry no length field.
      if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      if (marker === 0xda) return 0; // start of scan — the EXIF block comes before it
      const size = (bytes[i + 2] << 8) | bytes[i + 3];
      if (size < 2) return 0;
      if (marker === 0xe1 && size >= 8) {
        const s = i + 4;
        if (
          bytes[s] === 0x45 && bytes[s + 1] === 0x78 && bytes[s + 2] === 0x69 &&
          bytes[s + 3] === 0x66 && bytes[s + 4] === 0 && bytes[s + 5] === 0
        ) {
          const tiff = s + 6;
          if (tiff + 8 > bytes.length) return 0;
          const little = bytes[tiff] === 0x49; // "II" little-endian, "MM" big-endian
          const u16 = (p) => (little ? bytes[p] | (bytes[p + 1] << 8) : (bytes[p] << 8) | bytes[p + 1]);
          const u32 = (p) =>
            little
              ? (bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16) | (bytes[p + 3] << 24)) >>> 0
              : ((bytes[p] << 24) | (bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3]) >>> 0;
          const ifd0 = u32(tiff + 4);
          if (ifd0 === 0) return 0;
          const count = u16(tiff + ifd0);
          for (let e = 0; e < count; e++) {
            const entry = tiff + ifd0 + 2 + e * 12;
            if (entry + 12 > bytes.length) return 0;
            if (u16(entry) === 0x0112) {
              const v = u16(entry + 8);
              return v >= 2 && v <= 8 ? v : 0;
            }
          }
        }
      }
      i += 2 + size;
    }
    return 0;
  } catch {
    return 0;
  }
}

/** Pixel dimensions straight from the file header: { width, height } for
 * JPEG (first SOF marker) and PNG (IHDR chunk), null when unreadable. */
export function imageDimensions(bytes) {
  try {
    // PNG: 8-byte signature, then a 13-byte IHDR with big-endian dimensions.
    if (
      bytes.length >= 24 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    ) {
      return { width: u32be(bytes, 16), height: u32be(bytes, 20) };
    }
    // JPEG: walk the markers to the first SOF.
    if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let i = 2;
      while (i + 9 <= bytes.length) {
        const marker = bytes[i + 1];
        if (bytes[i] !== 0xff || marker === 0xff || marker === 0x00) return null;
        if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
          i += 2;
          continue;
        }
        if (marker === 0xda) return null;
        const size = (bytes[i + 2] << 8) | bytes[i + 3];
        if (size < 2) return null;
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
        }
        i += 2 + size;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function u32be(bytes, p) {
  return ((bytes[p] << 24) | (bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3]) >>> 0;
}

/** Apply an EXIF orientation to raw RGBA pixels, exactly, the way a photo
 * viewer shows the photo. Returns { pixels, width, height }, or null when
 * nothing needs to change (orientation 0 or 1). */
export function orientPixels(raw, w, h, orientation) {
  if (!orientation || orientation === 1) return null;
  if (raw.length !== w * h * 4) return null;
  const swapsDims = orientation >= 5; // 5–8 turn the photo on its side
  const nw = swapsDims ? h : w;
  const nh = swapsDims ? w : h;
  const out = new Uint8Array(raw.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let dx;
      let dy;
      switch (orientation) {
        case 2: dx = w - 1 - x; dy = y; break;
        case 3: dx = w - 1 - x; dy = h - 1 - y; break;
        case 4: dx = x; dy = h - 1 - y; break;
        case 5: dx = y; dy = x; break; // transpose
        case 6: dx = h - 1 - y; dy = x; break; // 90° clockwise
        case 7: dx = h - 1 - y; dy = w - 1 - x; break; // transverse
        default: dx = y; dy = w - 1 - x; break; // 8: 90° counter-clockwise
      }
      const si = (y * w + x) * 4;
      out.set(raw.subarray(si, si + 4), (dy * nw + dx) * 4);
    }
  }
  return { pixels: out, width: nw, height: nh };
}
