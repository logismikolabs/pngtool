<p align="center">
  <img src="./assets/social-preview.jpg" alt="pngtool by Logismiko Labs: Pure-Node PNG decode/encode, perceptual hashing, pixel diffing, and vertical tiling" width="100%" />
</p>

# pngtool

> Pure-Node PNG decode/encode, perceptual hashing, pixel diffing, and vertical tiling for screenshots. Zero dependencies.

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white" alt="TypeScript 7.0" />
  <img src="https://img.shields.io/badge/Dependencies-0-0D9488" alt="Zero dependencies" />
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A520-339933?logo=node.js&logoColor=white" alt="Node.js >= 20" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0D9488" alt="License: MIT" /></a>
  <a href="https://github.com/logismikolabs"><img src="https://img.shields.io/badge/by-Logismiko_Labs-0B1220?logo=github&logoColor=2DD4BF" alt="by Logismiko Labs" /></a>
  <a href="https://github.com/logismikolabs/pngtool/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/logismikolabs/pngtool/ci.yml?branch=main" alt="CI" /></a>
  <a href="https://github.com/logismikolabs/pngtool/releases"><img src="https://img.shields.io/github/v/release/logismikolabs/pngtool" alt="Latest release" /></a>
</p>

<p align="center">
  <a href="https://logismikolabs.github.io/pngtool/"><img src="https://img.shields.io/badge/Documentation-334155?style=for-the-badge" alt="Documentation" /></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Quick_Start-0F766E?style=for-the-badge" alt="Quick Start" /></a>
  <a href="#api-reference"><img src="https://img.shields.io/badge/API_Reference-334155?style=for-the-badge" alt="API Reference" /></a>
</p>

`pngtool` is a small TypeScript library for working with PNG screenshots in Node.js, built entirely on Node.js built-ins (`node:zlib`, `node:crypto`, `node:fs`). It decodes and encodes 8-bit PNGs, inspects images for dimensions, uniformity, and perceptual hashes, diffs two PNG renders pixel by pixel, and slices tall screenshots into overlapping tiles.

It was extracted from [`screencheck`](https://github.com/logismikolabs/screencheck), where these primitives power blank-page detection, near-duplicate detection, baseline regression diffs, and tall-page vision review. screencheck re-exports the whole surface, with signatures unchanged.

---

## Features

- **Zero dependencies**: PNG encode/decode implemented on `node:zlib` inflate/deflate with all five PNG filters (None, Sub, Up, Average, Paeth). No native codecs, no WASM.
- **Screenshot inspection**: `inspectImage` returns format, dimensions, byte length, SHA-256, a sampled uniformity ratio (blank-page signal), and a 64-bit perceptual dHash. JPEG dimension parsing included.
- **Perceptual hashing**: `hammingDistance` compares two dHash values for near-duplicate detection (soft 404s, auth redirects, placeholder pages).
- **Pixel diffing**: `comparePngImages` reports changed-pixel counts and ratios against a threshold, and optionally writes a highlighted diff PNG (changed pixels in red, unchanged content dimmed).
- **Vertical tiling**: `slicePngVertically` slices tall full-page PNGs into overlapping tiles so downstream reviewers (human or vision model) do not miss small defects to downscaling.

Limits, stated plainly: decoding supports 8-bit, non-interlaced PNGs (grayscale, RGB, indexed, grayscale+alpha, RGBA). Interlaced or 16-bit files decode to `null` instead of partial pixels.

---

## How It Works

<p align="center">
  <img src="./assets/architecture.jpg" alt="pngtool pipeline: Decode, Inspect, Compare, Tile and Encode" width="100%" />
</p>

---

## Installation

Install directly from the latest GitHub Release (no npm registry or auth required):

```bash
npm install https://github.com/logismikolabs/pngtool/releases/download/v0.1.0/pngtool-0.1.0.tgz
```

Or run directly from source:

```bash
git clone https://github.com/logismikolabs/pngtool.git
cd pngtool
npm install
npm run build
```

---

## Quick Start

```ts
import {
  comparePngImages,
  hammingDistance,
  inspectImage,
  slicePngVertically,
} from 'pngtool';

// Inspect one screenshot
const meta = await inspectImage('./page--desktop.png');
// meta: { format: 'png', width, height, byteLength, sha256, uniformityRatio, dhash }

// Near-duplicate check against another page
const other = await inspectImage('./login--desktop.png');
const distance = hammingDistance(meta.dhash!, other.dhash!); // small means near-identical

// Baseline regression diff with a highlighted output
const diff = await comparePngImages('./baseline.png', './current.png', './diff.png', 10);
// diff: { comparable, diffRatio, changedPixels, totalPixels, diffPath }

// Tile a tall full-page screenshot for detailed review
const tiles = await slicePngVertically('./full-page.png', './tiles', 2000);
// tiles: [{ path, yOffset, width, height }, ...] or null when already short
```

---

## API Reference

- `inspectImage(filePath: string): Promise<ImageMetadata>`
- `decodePngBuffer(buffer: Buffer): DecodedPng | null`
- `encodePng(width: number, height: number, channels: 3 | 4, pixels: Uint8Array): Buffer`
- `hammingDistance(hashA: string, hashB: string): number`
- `comparePngImages(baselinePath: string, currentPath: string, diffOutPath?: string, channelThreshold?: number): Promise<ImageDiffResult>` (default threshold 10 per channel)
- `slicePngVertically(filePath: string, outDir: string, maxTileHeight: number, overlap?: number): Promise<ImageTile[] | null>` (default overlap 150; RGB/RGBA PNGs only; `maxTileHeight` must be positive and `overlap` must be less than it)

Types: `ImageMetadata`, `DecodedPng`, `ImageDiffResult`, `ImageTile`.

---

## Used by

- [`screencheck`](https://github.com/logismikolabs/screencheck): visual QA heuristics (blank pages, duplicates, baseline diffs) and tall-page tiling for vision review. screencheck re-exports every function above from its own entry point.

---

## Development

```bash
npm run typecheck   # Type-check with TypeScript
npm run build       # Compile ESM + .d.ts declarations to dist/
npm test            # Run unit tests with Vitest
```

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for release history.

## License

[MIT](./LICENSE) Copyright (c) 2026 [logismikolabs](https://github.com/logismikolabs)

---

<p align="center">
  <a href="https://github.com/logismikolabs">
    <img src="./assets/logismikolabs.jpg" alt="Logismiko Labs: Measured tools for shipping software." width="560" />
  </a>
</p>
<p align="center">
  Built and maintained by <a href="https://github.com/logismikolabs"><strong>Logismiko Labs</strong></a> · <a href="mailto:logismikolabs@gmail.com">logismikolabs@gmail.com</a>
</p>
