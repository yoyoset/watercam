/**
 * 零依赖轻量级 JPEG EXIF 写入模块
 * Canvas 导出的 JPEG 默认不含 EXIF（相当于自动清除原图 EXIF）；
 * 本模块可将自定义的拍摄时间写入标准 APP1 Exif 段（DateTime / DateTimeOriginal / DateTimeDigitized）
 */

function writeUint16BE(buf, offset, val) {
  buf[offset] = (val >> 8) & 0xff;
  buf[offset + 1] = val & 0xff;
}

function writeUint32BE(buf, offset, val) {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function writeAscii(buf, offset, str) {
  for (let i = 0; i < str.length; i++) {
    buf[offset + i] = str.charCodeAt(i) & 0xff;
  }
}

/**
 * 构造标准 Exif APP1 片段（含 DateTime、DateTimeOriginal、DateTimeDigitized）
 * @param {string} dateStr YYYY-MM-DD
 * @param {string} timeStr HH:MM
 * @returns {Uint8Array}
 */
function buildExifSegment(dateStr, timeStr) {
  const safeDate = (dateStr || '2026-01-01').replace(/-/g, ':');
  const safeTime = (timeStr || '09:00').length === 5 ? `${timeStr}:00` : '09:00:00';
  const dtStr = `${safeDate} ${safeTime}\0`; // 固定 20 字节 ASCII

  // TIFF 结构布局（Big-Endian 'MM'，偏移量相对 TIFF 起点计算）：
  // 0..7:   TIFF Header (8 bytes)
  // 8..37:  IFD0: count(2) + 2 entries(24) + nextIFD(4) = 30 bytes (end=38)
  // 38..57: DateTime string (20 bytes, end=58)
  // 58..87: ExifSubIFD: count(2) + 2 entries(24) + nextIFD(4) = 30 bytes (end=88)
  // 88..107: DateTimeOriginal string (20 bytes, end=108)
  // 108..127: DateTimeDigitized string (20 bytes, end=128)
  const tiffLen = 128;
  const tiff = new Uint8Array(tiffLen);

  // TIFF Header
  writeAscii(tiff, 0, 'MM');
  writeUint16BE(tiff, 2, 0x002a);
  writeUint32BE(tiff, 4, 8); // IFD0 offset

  // IFD0 (offset 8)
  writeUint16BE(tiff, 8, 2); // 2 entries
  // Entry 1: DateTime (0x0132), ASCII(2), count=20, offset=38
  writeUint16BE(tiff, 10, 0x0132);
  writeUint16BE(tiff, 12, 2);
  writeUint32BE(tiff, 14, 20);
  writeUint32BE(tiff, 18, 38);
  // Entry 2: ExifIFDPointer (0x8769), LONG(4), count=1, value=58
  writeUint16BE(tiff, 22, 0x8769);
  writeUint16BE(tiff, 24, 4);
  writeUint32BE(tiff, 26, 1);
  writeUint32BE(tiff, 30, 58);
  // Next IFD = 0
  writeUint32BE(tiff, 34, 0);

  // DateTime value (offset 38)
  writeAscii(tiff, 38, dtStr);

  // ExifSubIFD (offset 58)
  writeUint16BE(tiff, 58, 2); // 2 entries
  // Entry 1: DateTimeOriginal (0x9003), ASCII(2), count=20, offset=88
  writeUint16BE(tiff, 60, 0x9003);
  writeUint16BE(tiff, 62, 2);
  writeUint32BE(tiff, 64, 20);
  writeUint32BE(tiff, 68, 88);
  // Entry 2: DateTimeDigitized (0x9004), ASCII(2), count=20, offset=108
  writeUint16BE(tiff, 72, 0x9004);
  writeUint16BE(tiff, 74, 2);
  writeUint32BE(tiff, 76, 20);
  writeUint32BE(tiff, 80, 108);
  // Next IFD = 0
  writeUint32BE(tiff, 84, 0);

  // DateTimeOriginal & DateTimeDigitized values
  writeAscii(tiff, 88, dtStr);
  writeAscii(tiff, 108, dtStr);

  // 包装为 JPEG APP1 段：0xFF 0xE1 + length(2) + "Exif\0\0"(6) + tiff
  const segmentLen = 2 + 6 + tiffLen;
  const app1 = new Uint8Array(2 + segmentLen);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  writeUint16BE(app1, 2, segmentLen);
  writeAscii(app1, 4, 'Exif\0\0');
  app1.set(tiff, 10);
  return app1;
}

/**
 * 将自定义拍摄时间注入 JPEG Blob
 * @param {Blob} jpegBlob
 * @param {string} dateStr YYYY-MM-DD
 * @param {string} timeStr HH:MM
 * @returns {Promise<Blob>}
 */
export async function injectExifDateTime(jpegBlob, dateStr, timeStr) {
  const buf = new Uint8Array(await jpegBlob.arrayBuffer());
  // 校验 JPEG SOI 头 (0xFF 0xD8)
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error('非有效 JPEG 数据，无法写入 EXIF');
  }

  const app1 = buildExifSegment(dateStr, timeStr);
  const out = new Uint8Array(buf.length + app1.length);
  // SOI (2 bytes) + APP1 + 其余 JPEG 数据
  out.set(buf.subarray(0, 2), 0);
  out.set(app1, 2);
  out.set(buf.subarray(2), 2 + app1.length);
  return new Blob([out], { type: 'image/jpeg' });
}
