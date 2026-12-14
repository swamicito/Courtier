<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Local command caveat

This checkout path contains a colon (`Tennis Site:platform`), which breaks npm's generated `PATH` for package binaries when running commands such as `npm test` or `npm run build` directly from the real path. Invoke package binaries directly instead, for example `node node_modules/typescript/bin/tsc --noEmit`, `node_modules/.bin/vitest run`, `node_modules/.bin/eslint .`, and `node node_modules/next/dist/bin/next build`.

## Hero film (scroll-scrubbed video hero)

- Noir theme hero: when `hero.videoAssetId` is set in published/draft content, `src/themes/noir/HeroFilm.tsx` renders a sticky scroll-scrubbed video hero; otherwise the classic WebGL/image hero. `hero.mobileVideoAssetId` is an optional vertical cut served to viewports under 800px (with its own poster via `<picture>`). Reduced-motion users get the poster image only — the video `src` is never assigned.
- Footage spec: single smooth 6–8s landscape take, 1920×1080+, 24–30fps, no cuts/fades. Prepare with `scripts/prepare-hero-film.sh` (ffmpeg at `/Users/guest1/Developer/video-use/.bin/ffmpeg` — not on PATH): `sh scripts/prepare-hero-film.sh "source.mov" "outdir"` produces hero.mp4 (faststart, 6-frame keyframes for scrubbing) + poster.jpg.
- Upload through the dashboard media library, then set the asset ID in Site builder → Hero video asset ID and publish. Publishing flips referenced assets (and video posters) to public.
- Dense keyframes matter: scroll scrubbing seeks constantly, so encode with `-g 6` or scrub latency makes the effect stutter.
