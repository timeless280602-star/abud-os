# Build Guide

Prasyarat: Node 22+, npm. (Windows: build di Windows. macOS: build di Mac sesuai arsitektur.)

```bash
npm ci
npm test                      # 227 test
npm run test:workspace-context
npm run build                 # tsc + vite + esbuild
npm run bench:context         # benchmark konteks (opsional)

# Windows (di Windows)
npm run dist:win              # NSIS Setup + Portable
node scripts/rename-installers.mjs release

# macOS (di Mac)
npm run dist:mac:x64          # di Mac Intel
npm run dist:mac:arm64        # di Mac Apple Silicon
node scripts/rename-installers.mjs release
# tanpa Developer ID: ad-hoc sign agar arm64 bisa jalan
codesign --force --deep --sign - --options runtime --entitlements build/entitlements.mac.plist "release/mac-arm64/ABUD OS.app"
```

CI: `.github/workflows/windows.yml`, `.github/workflows/macos.yml` — manual (`workflow_dispatch`) atau tag `v*`, tanpa publish; artifact + SHA256SUMS diunggah ke run.
