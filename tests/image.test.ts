import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import {
  comparePngImages,
  decodePngBuffer,
  encodePng,
  hammingDistance,
  inspectImage,
  slicePngVertically,
} from '../src/index.js';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function createTestPng(
  width: number,
  height: number,
  pixelAt: (x: number, y: number) => [number, number, number],
): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + stride);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelAt(x, y);
      const px = rowStart + 1 + x * 3;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const idat = deflateSync(raw);
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createGrayscalePng(
  width: number,
  height: number,
  colorType: 0 | 4,
  pixelAt: (x: number, y: number) => number[],
): Buffer {
  const channels = colorType === 0 ? 1 : 2;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  const stride = width * channels;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + stride);
    for (let x = 0; x < width; x++) {
      const values = pixelAt(x, y);
      for (let c = 0; c < channels; c++) {
        raw[rowStart + 1 + x * channels + c] = values[c] ?? 0;
      }
    }
  }
  return Buffer.concat([
    pngSignature(),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const tempDirs: string[] = [];

function pngSignature(): Buffer {
  return Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
}

function createIndexedPng(
  width: number,
  height: number,
  indices: number[],
  palette: number[][],
  alpha?: number[],
): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 3;
  const stride = width;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + stride);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      raw[rowStart + 1 + x] = indices[y * width + x];
    }
  }
  const chunks = [
    makeChunk('IHDR', ihdr),
    makeChunk('PLTE', Buffer.from(palette.flat())),
    ...(alpha ? [makeChunk('tRNS', Buffer.from(alpha))] : []),
    makeChunk('IDAT', deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ];
  return Buffer.concat([pngSignature(), ...chunks]);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function createFilteredRgbPng(width: number, height: number, pixels: Uint8Array): Buffer {
  const channels = 3;
  const stride = width * channels;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const filter = y % 5;
    const rowStart = y * (1 + stride);
    raw[rowStart] = filter;
    for (let i = 0; i < stride; i++) {
      const x = pixels[y * stride + i];
      const a = i >= channels ? pixels[y * stride + i - channels] : 0;
      const b = y > 0 ? pixels[(y - 1) * stride + i] : 0;
      const c = y > 0 && i >= channels ? pixels[(y - 1) * stride + i - channels] : 0;
      let pred = 0;
      if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) pred = paeth(a, b, c);
      raw[rowStart + 1 + i] = (x - pred) & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    pngSignature(),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe('inspectImage', () => {
  it('detects dimensions and high uniformity on a solid-color PNG', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'screencheck-img-'));
    tempDirs.push(dir);
    const filePath = path.join(dir, 'blank.png');
    await writeFile(filePath, createTestPng(120, 200, () => [255, 255, 255]));

    const meta = await inspectImage(filePath);
    expect(meta.format).toBe('png');
    expect(meta.width).toBe(120);
    expect(meta.height).toBe(200);
    expect(meta.uniformityRatio).toBe(1);
    expect(meta.sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('detects low uniformity on a multi-color PNG', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'screencheck-img-'));
    tempDirs.push(dir);
    const filePath = path.join(dir, 'patterned.png');
    await writeFile(
      filePath,
      createTestPng(120, 200, (x, y) =>
        (x + y) % 2 === 0 ? [20, 40, 200] : [240, 240, 240],
      ),
    );

    const meta = await inspectImage(filePath);
    expect(meta.format).toBe('png');
    expect(meta.uniformityRatio).toBeLessThan(0.6);
    expect(meta.dhash).toMatch(/^[a-f0-9]{16}$/);
  });

  it('computes small dHash distance for near-identical images and slices tall PNGs', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'screencheck-img-'));
    tempDirs.push(dir);

    const basePath = path.join(dir, 'base.png');
    const nearPath = path.join(dir, 'near.png');
    const diffOut = path.join(dir, 'diff.png');

    await writeFile(basePath, createTestPng(120, 500, (x, y) => [x % 256, y % 256, 100]));
    await writeFile(
      nearPath,
      createTestPng(120, 500, (x, y) =>
        y < 10 && x < 10 ? [255, 0, 0] : [x % 256, y % 256, 100],
      ),
    );

    const [m1, m2] = await Promise.all([inspectImage(basePath), inspectImage(nearPath)]);
    expect(hammingDistance(m1.dhash!, m2.dhash!)).toBeLessThanOrEqual(4);

    const diff = await comparePngImages(basePath, nearPath, diffOut);
    expect(diff.comparable).toBe(true);
    expect(diff.changedPixels).toBe(100);
    expect(diff.diffPath).toBe(diffOut);

    const tiles = await slicePngVertically(basePath, path.join(dir, 'tiles'), 220, 40);
    expect(tiles).not.toBeNull();
    expect(tiles!.length).toBe(3);
    expect(tiles![0].yOffset).toBe(0);
    expect(tiles![0].height).toBe(220);
  });
});

describe('decodePngBuffer', () => {
  it('decodes palette PNGs to RGB and applies tRNS alpha', () => {
    const palette = [
      [255, 0, 0],
      [0, 0, 255],
    ];
    const opaque = decodePngBuffer(createIndexedPng(2, 1, [0, 1], palette));
    expect(opaque).not.toBeNull();
    expect(opaque!.channels).toBe(3);
    expect(Array.from(opaque!.pixels)).toEqual([255, 0, 0, 0, 0, 255]);

    const withAlpha = decodePngBuffer(createIndexedPng(2, 1, [0, 1], palette, [128]));
    expect(withAlpha).not.toBeNull();
    expect(withAlpha!.channels).toBe(4);
    expect(Array.from(withAlpha!.pixels)).toEqual([255, 0, 0, 128, 0, 0, 255, 255]);
  });

  it('decodes all five PNG filter types', () => {
    const width = 7;
    const height = 10;
    const pixels = new Uint8Array(width * height * 3);
    for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 53 + 17) % 256;
    const decoded = decodePngBuffer(createFilteredRgbPng(width, height, pixels));
    expect(decoded).not.toBeNull();
    expect(Array.from(decoded!.pixels)).toEqual(Array.from(pixels));
  });

  it('decodes grayscale and grayscale+alpha PNGs', () => {
    const gray = decodePngBuffer(createGrayscalePng(3, 2, 0, (x, y) => [(x + y * 3) * 20]));
    expect(gray).not.toBeNull();
    expect(gray!.channels).toBe(1);
    expect(Array.from(gray!.pixels)).toEqual([0, 20, 40, 60, 80, 100]);

    const grayAlpha = decodePngBuffer(
      createGrayscalePng(2, 1, 4, (x) => [x === 0 ? 10 : 30, x === 0 ? 255 : 128]),
    );
    expect(grayAlpha).not.toBeNull();
    expect(grayAlpha!.channels).toBe(2);
    expect(Array.from(grayAlpha!.pixels)).toEqual([10, 255, 30, 128]);
  });

  it('rejects 16-bit and interlaced PNGs', () => {
    const make = (bitDepth: number, interlace: number): Buffer => {
      const ihdr = Buffer.alloc(13);
      ihdr.writeUInt32BE(1, 0);
      ihdr.writeUInt32BE(1, 4);
      ihdr[8] = bitDepth;
      ihdr[9] = 2;
      ihdr[12] = interlace;
      return Buffer.concat([
        pngSignature(),
        makeChunk('IHDR', ihdr),
        makeChunk('IDAT', deflateSync(Buffer.alloc(16))),
        makeChunk('IEND', Buffer.alloc(0)),
      ]);
    };
    expect(decodePngBuffer(make(16, 0))).toBeNull();
    expect(decodePngBuffer(make(8, 1))).toBeNull();
  });

  it('parses JPEG dimensions from a SOF marker', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'screencheck-img-'));
    tempDirs.push(dir);
    const jpeg = Buffer.from([
      0xff, 0xd8, // SOI
      0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01,
      0x00, 0x00, // APP0 payload
      0xff, 0xc2, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x02, 0x58, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01,
      0x03, 0x11, 0x01, // SOF2: 300x600
      0xff, 0xd9, // EOI
    ]);
    const filePath = path.join(dir, 'photo.jpg');
    await writeFile(filePath, jpeg);

    const meta = await inspectImage(filePath);
    expect(meta.format).toBe('jpeg');
    expect(meta.width).toBe(600);
    expect(meta.height).toBe(300);
    expect(meta.dhash).toBeUndefined();
  });

  it('reports dimension mismatch and rejects invalid filter bytes', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'screencheck-img-'));
    tempDirs.push(dir);
    const a = path.join(dir, 'a.png');
    const b = path.join(dir, 'b.png');
    await writeFile(a, createTestPng(4, 4, () => [1, 2, 3]));
    await writeFile(b, createTestPng(5, 4, () => [1, 2, 3]));
    const diff = await comparePngImages(a, b);
    expect(diff.comparable).toBe(false);
    expect(diff.baselineWidth).toBe(4);
    expect(diff.currentWidth).toBe(5);

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(1, 0);
    ihdr.writeUInt32BE(1, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    const badFilter = Buffer.concat([
      pngSignature(),
      makeChunk('IHDR', ihdr),
      makeChunk('IDAT', deflateSync(Buffer.from([9, 1, 2, 3]))),
      makeChunk('IEND', Buffer.alloc(0)),
    ]);
    expect(decodePngBuffer(badFilter)).toBeNull();
  });

  it('rejects oversized dimensions and malformed headers', () => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(50000, 0);
    ihdr.writeUInt32BE(50000, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    const bomb = Buffer.concat([
      pngSignature(),
      makeChunk('IHDR', ihdr),
      makeChunk('IDAT', deflateSync(Buffer.alloc(16))),
      makeChunk('IEND', Buffer.alloc(0)),
    ]);
    expect(decodePngBuffer(bomb)).toBeNull();

    const badChunk = Buffer.concat([
      pngSignature(),
      makeChunk('IDAT', Buffer.alloc(0)),
    ]);
    expect(decodePngBuffer(badChunk)).toBeNull();
  });
});

describe('input validation and edge cases', () => {
  it('validates encodePng arguments', () => {
    expect(() => encodePng(0, 1, 3, new Uint8Array())).toThrow(RangeError);
    expect(() => encodePng(2, 2, 3, new Uint8Array(5))).toThrow(RangeError);
  });

  it('validates hammingDistance arguments', () => {
    expect(() => hammingDistance('zz', '0')).toThrow(TypeError);
    expect(() => hammingDistance('', '0')).toThrow(TypeError);
    expect(hammingDistance('0000000000000000', '0000000000000001')).toBe(1);
  });

  it('tiles without gaps for small maxTileHeight and validates arguments', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'screencheck-img-'));
    tempDirs.push(dir);
    const filePath = path.join(dir, 'tall.png');
    await writeFile(filePath, createTestPng(10, 200, () => [1, 2, 3]));

    const tiles = await slicePngVertically(filePath, path.join(dir, 'tiles'), 80, 0);
    expect(tiles!.map((t) => t.yOffset)).toEqual([0, 80, 160]);
    expect(tiles!.map((t) => t.height)).toEqual([80, 80, 40]);

    await expect(slicePngVertically(filePath, dir, 80, 80)).rejects.toThrow(RangeError);
    await expect(slicePngVertically(filePath, dir, 0, 0)).rejects.toThrow(RangeError);
  });

  it('detects alpha-only changes in comparePngImages', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'screencheck-img-'));
    tempDirs.push(dir);
    const base = new Uint8Array([10, 20, 30, 255, 40, 50, 60, 255]);
    const curr = new Uint8Array([10, 20, 30, 0, 40, 50, 60, 255]);
    const basePath = path.join(dir, 'a.png');
    const currPath = path.join(dir, 'b.png');
    await writeFile(basePath, encodePng(2, 1, 4, base));
    await writeFile(currPath, encodePng(2, 1, 4, curr));

    const result = await comparePngImages(basePath, currPath);
    expect(result.comparable).toBe(true);
    expect(result.changedPixels).toBe(1);
  });
});
