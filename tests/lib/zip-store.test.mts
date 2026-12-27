import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  buildStoreZipBlob,
  crc32,
  deduplicateZipFilename,
  sanitizeZipFilename,
} from '../../app/lib/zip-store.ts';

test('crc32 matches standard IEEE 802.3 vector', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('sanitizeZipFilename removes unsafe chars and collapses spaces', () => {
  assert.equal(sanitizeZipFilename('  CMH / DK: "Track*?"  '), 'CMH DK Track');
  assert.equal(sanitizeZipFilename('...   ...', 'fallback'), 'fallback');
});

test('deduplicateZipFilename appends numeric suffixes case-insensitively', () => {
  const used = new Set<string>();
  assert.equal(deduplicateZipFilename('01 - Track', '.mp3', used), '01 - Track.mp3');
  assert.equal(deduplicateZipFilename('01 - track', '.mp3', used), '01 - track (2).mp3');
  assert.equal(deduplicateZipFilename('01 - Track', '.mp3', used), '01 - Track (3).mp3');
});

test('buildStoreZipBlob creates a valid ZIP archive readable by python zipfile (incl. UTF-8 Cyrillic names)', async () => {
  const encoder = new TextEncoder();
  const contentA = encoder.encode('Hello Pulse Audio 1');
  const contentB = encoder.encode('Привет, мир! 🎵');

  const blob = buildStoreZipBlob([
    { name: '01 - CMH - Песня.mp3', data: contentA, modifiedAt: new Date('2026-05-01T12:30:00Z') },
    { name: '02 - DK - Трек (2).mp3', data: contentB, modifiedAt: new Date('2026-05-01T12:31:00Z') },
  ]);

  assert.equal(blob.type, 'application/zip');
  const buf = Buffer.from(await blob.arrayBuffer());
  assert.equal(buf.readUInt32LE(0), 0x04034b50);

  const dir = mkdtempSync(join(tmpdir(), 'zypo-zip-test-'));
  try {
    const zipPath = join(dir, 'playlist.zip');
    writeFileSync(zipPath, buf);
    const out = execFileSync(
      'python3',
      [
        '-c',
        `import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'r') as zf:
    assert zf.testzip() is None
    res = [(info.filename, zf.read(info.filename).decode('utf-8')) for info in zf.infolist()]
print(json.dumps(res, ensure_ascii=False))`,
        zipPath,
      ],
      { encoding: 'utf8' },
    );
    const parsed = JSON.parse(out.trim());
    assert.deepEqual(parsed, [
      ['01 - CMH - Песня.mp3', 'Hello Pulse Audio 1'],
      ['02 - DK - Трек (2).mp3', 'Привет, мир! 🎵'],
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
