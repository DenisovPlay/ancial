/**
 * Лёгкий сборщик ZIP-архивов без сжатия (метод STORE = 0, UTF-8 имена).
 * Аудиофайлы (MP3/AAC) уже сжаты, поэтому STORE собирает архив мгновенно,
 * без лишних зависимостей и без копирования всех треков в один общий буфер.
 */

export type ZipStoreEntry = {
  name: string;
  data: Uint8Array;
  modifiedAt?: Date;
};

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  return {
    dosTime: ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f),
    dosDate: (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
  };
}

/** Очищает имя файла/архива от недопустимых символов ФС и лишних пробелов. */
export function sanitizeZipFilename(raw: string, fallback = 'file'): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
  return (cleaned || fallback).slice(0, 120);
}

/** Собирает уникальные имена файлов в архиве (добавляет (2), (3)… при совпадениях). */
export function deduplicateZipFilename(base: string, ext: string, used: Set<string>): string {
  const cleanExt = ext.startsWith('.') ? ext : (ext ? `.${ext}` : '');
  let candidate = `${base}${cleanExt}`;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${base} (${suffix})${cleanExt}`;
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

const UTF8_FLAG = 0x0800;

/** Собирает части ZIP-архива (удобно передавать прямо в `new Blob(parts, { type: 'application/zip' })`). */
export function buildStoreZipParts(entries: ZipStoreEntry[]): Uint8Array<ArrayBuffer>[] {
  const encoder = new TextEncoder();
  const localParts: Uint8Array<ArrayBuffer>[] = [];
  const centralParts: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const size = data.byteLength;
    const checksum = crc32(data);
    const { dosTime, dosDate } = toDosDateTime(entry.modifiedAt ?? new Date());

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true); // Local file header signature
    localView.setUint16(4, 20, true); // Version needed (2.0)
    localView.setUint16(6, UTF8_FLAG, true); // UTF-8 filename flag
    localView.setUint16(8, 0, true); // Compression method: STORE
    localView.setUint16(10, dosTime, true);
    localView.setUint16(12, dosDate, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, size, true);
    localView.setUint32(22, size, true);
    localView.setUint16(26, nameBytes.length, true);
    localView.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader);
    // Preserve exact byte range if Uint8Array is a sub-view
    localParts.push(
      data.byteOffset === 0 && data.byteLength === data.buffer.byteLength && data.buffer instanceof ArrayBuffer
        ? (data as Uint8Array<ArrayBuffer>)
        : new Uint8Array(data),
    );

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true); // Central directory header signature
    centralView.setUint16(4, 20, true); // Version made by
    centralView.setUint16(6, 20, true); // Version needed
    centralView.setUint16(8, UTF8_FLAG, true);
    centralView.setUint16(10, 0, true); // STORE
    centralView.setUint16(12, dosTime, true);
    centralView.setUint16(14, dosDate, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, size, true);
    centralView.setUint32(24, size, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint16(30, 0, true); // Extra length
    centralView.setUint16(32, 0, true); // Comment length
    centralView.setUint16(34, 0, true); // Disk number start
    centralView.setUint16(36, 0, true); // Internal file attributes
    centralView.setUint32(38, 0, true); // External file attributes
    centralView.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);

    offset += localHeader.byteLength + size;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.byteLength;

  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true); // End of central directory signature
  eocdView.setUint16(4, 0, true); // Disk number
  eocdView.setUint16(6, 0, true); // Central directory start disk
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, centralSize, true);
  eocdView.setUint32(16, offset, true);
  eocdView.setUint16(20, 0, true); // Comment length

  return [...localParts, ...centralParts, eocd];
}

export function buildStoreZipBlob(entries: ZipStoreEntry[]): Blob {
  return new Blob(buildStoreZipParts(entries), { type: 'application/zip' });
}
