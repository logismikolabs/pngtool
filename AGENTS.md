# Agent Guidelines

- Never use em dashes (`U+2014`) in prose, documentation, comments, alt text, or commit messages. Use commas, colons, parentheses, or separate sentences instead.
- Run `npm run typecheck`, `npm run build`, and `npm test` after code changes.
- Keep the dependency list empty: Node.js built-ins only (`node:crypto`, `node:fs`, `node:path`, `node:zlib`).
