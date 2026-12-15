# Contributing to pngtool

Thank you for your interest in contributing to `pngtool`!

## Development Setup

1. Ensure Node.js `>= 20.0.0` is installed.
2. Run:

```bash
npm install
npm run typecheck
npm run build
npm test
```

## Rules

- Zero runtime dependencies: Node.js built-ins only. A new dependency needs a documented reason and a size/runtime justification in the pull request.
- Never use em dashes (`U+2014`) in prose, comments, or documentation. Use commas, colons, parentheses, or separate sentences instead.
- Always run `npm run typecheck`, `npm run build`, and `npm test` before opening a PR.
