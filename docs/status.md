# VOCALVERSE · Build Status

## Completed (Verified Locally)

- [x] Migrated target stack to Next.js 15 App Router + React Three Fiber + Drei + GSAP + Motion + Zustand + Tailwind CSS v4 + IndexedDB
- [x] Eliminated FastAPI initially; Next.js Route Handlers handle `/api/direct`, `/api/speech`, `/api/audition`
- [x] Kept `vocalEngine` and `useFrame` mouth animation outside React's render cycle
- [x] Seed fixtures (`content/platform-zero.json`, `content/auditions.json`, `content/takes.json`, `content/presets.json`)
- [x] Local Python audition CLI (`tools/audition.py`, dry-run default) and approval CLI (`tools/approve.py`)
- [x] Single transport state machine (`web/src/lib/audio/transport.ts`) with double-Enter guard, pause/resume, skip, reveal, replay
- [x] Web Audio engine (`web/src/lib/audio/engine.ts`) with master limiter, per-actor gain/pan/filter/analyser, post-mute mouth levels, local file import, MediaRecorder export, and AudioWorklet meter
- [x] Director planner (`web/src/lib/director/plan.ts`) with strict patch validation, genre defaults + exception ordering, undo history, offline matcher
- [x] 3D miniature railway theatre (`StationScene`, `CastEnsemble`, `VoiceActor`) with striped awning, Hindi/English board, chai stall, train, puddles, backstage reveal via GSAP, and interactive SVG cutaway fallback
- [x] UI: `Prologue`, `Stage`, `Mixer` (mobile pull-up drawer), `CastCard`, `Director` (6 presets + free-text + push-to-talk Saaras hook), and `/lab` `BlindTest` (IndexedDB + confusion matrix + CSV/JSON export)
- [x] Usefulness layer without replacing Experience: `/studio` world briefs, `/playground` miscasts, `/research` eval report (zero fabricated votes). Next.js App Router kept; SvelteKit not used
- [x] Studio upgrade: on-device saved worlds, four production templates, cast timeline, cue log, JSON import, story beats that refuse a fake child actor
- [x] Package manager is Bun (not npm). Lazy-load 3D stage. Studio share links + ⌘Enter / ⌘S
- [x] Unit tests (`tests/*.mjs`, `tests/*.test.ts`): 12/12 passing
- [x] TypeScript strict check (`tsc --noEmit`): passing
- [x] Production Next.js build: see final verification log

## Blocked / Pending External Access

- [ ] Live Sarvam Bulbul audio auditions (`SARVAM_API_KEY`, `BULBUL_MODEL`, `BULBUL_SPEAKER` not set in this environment)
- [ ] Approved audio verification (solo rain isolation, mute stops real audio mouth, downloadable `.webm` audible mixdown) — blocked until real approved clips exist in `web/public/takes/`
- [ ] Live Saaras push-to-talk STT and Sarvam 105B director verification — blocked on beta credentials
- [ ] Public deployment / hackathon submission — not executed without authorization
