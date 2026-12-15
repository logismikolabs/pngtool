# Changelog

All notable changes to this project will be documented in this file.

## 0.1.0 - 2026-12-15

- Initial release of `pngtool`, extracted from the PNG primitives in `screencheck` (public API unchanged for screencheck consumers).
- Pure-Node PNG decode/encode for 8-bit non-interlaced images, built only on `node:zlib`.
- `inspectImage` metadata: dimensions, SHA-256, sampled uniformity ratio, and 64-bit perceptual dHash; JPEG dimension parsing.
- `comparePngImages` pixel diffing with optional highlighted diff PNGs.
- `slicePngVertically` overlapping tiles for tall screenshots.
