# Security Policy

## Supported versions

Only the latest release receives security fixes.

| Version | Supported |
| --- | --- |
| 0.1.0 | Yes |
| < 0.1.0 | No |

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Use
[GitHub private vulnerability reporting](https://github.com/logismikolabs/pngtool/security/advisories/new),
or email logismikolabs@gmail.com if you cannot use GitHub reporting.
You get an acknowledgement, and fixes are coordinated before any
public disclosure.

## Scope notes

`pngtool` parses untrusted PNG and JPEG bytes with Node.js built-ins
only. Reports are welcome for issues such as decoder crashes, hangs,
or excessive memory use on malformed or crafted image files
(including decompression bombs), and incorrect decode results that
could mislead downstream diffing or inspection.

Out of scope: vulnerabilities in Node.js itself, and pixel-level
correctness disputes for image variants the README declares
unsupported (interlaced or 16-bit PNGs decode to `null` by design).
