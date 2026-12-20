# Contributing

1. Branch from `main`: `feat/…`, `fix/…`, `docs/…`.
2. Keep changes small and focused; reuse existing modules instead of adding dependencies.
3. Put logic in the pure modules under `src/` and cover it with a test in `tests/`.
4. Run `npm test` before pushing; CI also builds the APK.
5. Never commit real card data, keystores or service-account keys.
6. Use clear commit messages (`fix: …`, `feat: …`) and describe what you tested and what you could not.
