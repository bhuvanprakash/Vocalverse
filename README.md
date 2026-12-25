# VOCALVERSE

*What if you could direct an entire movie with your eyes closed?*

VOCALVERSE is a spatial audio creation studio that turns imagination into editable, multilingual sound worlds, powered by Sarvam AI. Episode 01, **Platform Zero**, is the cinematic hook: a miniature Indian railway theatre that goes on strike when the actor playing the train refuses to keep making train noises. Then you keep the same world and actually *use* it.

| Surface | URL | Job |
| --- | --- | --- |
| Experience | `/` | Platform Zero. Blackout first. Not a dashboard. |
| Studio | `/studio` | Direct a world with words, save it on-device, export/import the mix recipe. |
| Playground | `/playground` | Ridiculous performances on the same engine. |
| Research | `/lab` `/research` | Blind Foley tests and honest Sarvam eval reports. |

Every sound is a documented vocal take. No music, stock SFX, noise generators, or fake beeps. Silence is allowed. ChatGPT can write a script; TTS can speak a line. This product is an **editable persistent audio world** — change one actor without regenerating the show.

Built for the Sarvam Year-End Hackathon (Beta Testers track). Next.js App Router only — not SvelteKit.

---

## Quick start

Requires Node.js 24+ and Python 3.10+. No API key is needed to run the app locally.

```sh
cd web
npm install
npm run dev
```

Open `http://localhost:3000` for **Platform Zero**, `/studio` to direct a world, `/playground` for miscasts, `/research` for evals.

When `content/takes.json` has no approved clips, the app runs honestly in **silent rehearsal mode**: timed captions, the 3D miniature stage, cast reveal, per-actor mixer, six genre presets, local command matching, undo, and JSON scene recipe export all work without calling any external API.

---

## Architecture

One repository, one origin, one Vercel deployment. FastAPI was removed in favor of Next.js Route Handlers so the web app and Sarvam API proxies share strict TypeScript validation and deploy together.

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router) |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS v4 |
| 3D stage | React Three Fiber, Drei, Three.js |
| Animation | GSAP (set reveal), Motion (UI transitions) |
| State | Zustand |
| Audio | Web Audio API, AudioWorklet RMS meter |
| Backend | Next.js Route Handlers (`/api/direct`, `/api/speech`, `/api/audition`) |
| AI integration | Sarvam Bulbul (TTS), Saaras (STT), Sarvam director model |
| Storage | IndexedDB (local `/lab` votes) |
| Deployment | Vercel |

### Render isolation

The audio engine and real-time 3D mouth animation run outside React's render cycle. `useFrame` reads post-mute RMS levels from a mutable map via refs and updates Three.js meshes directly, so continuous audio and animation updates do not trigger React re-renders.

---

## The show

1. **Blackout.** Headphones prompt, captions toggle, volume control, Enter (unlocks `AudioContext`), and Skip to stage.
2. **Station, 0 to 15 seconds.** Rain, ticking clock, footsteps from the left, chai seller, bell, pigeon, train moving right to left, announcer.
3. **Strike.** Engine cuts out with a comic beat. The train refuses to keep performing. Rain asks for overtime. The pigeon auditions for the lead.
4. **Reveal.** One control slides the miniature station apart with GSAP. Behind the props stand the human voice actors: an exhausted train actor over a tiny microphone, three rain understudies, a tiny thunder actor behind a huge mic, and the pigeon in the spotlight.
5. **Direct.** Click any actor or prop to solo, mute, toggle raw vs DSP filtering, or change its role. Switch across six genres or type a rule with exceptions such as: *"Make it horror but keep the train cheerful."* Genre defaults apply first and explicit actor exceptions apply last.

If WebGL is unavailable, the stage degrades to an interactive SVG cutaway. On mobile (`390x844`), the mixer opens as a pull-up drawer.

---

## Auditioning real vocal takes

`tools/audition.py` defaults to dry run and makes zero network requests without explicit opt-in.

```sh
# Dry run: prints request hashes for the 3 train and 3 rain scripts
python3 tools/audition.py --subset core
```

To call Sarvam APIs live, copy `.env.example` to `.env.local` (server-only, never prefix with `NEXT_PUBLIC_`) and set your confirmed beta credentials:

```sh
cp .env.example .env.local
```

```sh
# Live audition with an explicit budget cap
python3 tools/audition.py --subset core --live --budget 6

# Approve a cleared clip and register it in content/takes.json
python3 tools/approve.py \
  --id train-1 \
  --actor train \
  --src .cache/auditions/<clip>.wav \
  --kind foley
```

Approved clips are served locally from `web/public/takes/`. Public deployments keep `ENABLE_LIVE=false` and `ENABLE_AUDITION_ROUTE=false`.

---

## Verification

```sh
# Seed, transport, director, lab & offline matcher unit tests
node --test tests/*.mjs tests/*.test.ts

# Strict TypeScript check
npm --prefix web run typecheck

# Production build
npm --prefix web run build

# End-to-end tests at 1440x900 and 390x844
npm --prefix web run test:e2e

# Confirm no server key leaked into client bundles
grep -rn "SARVAM_API_KEY" web/.next/static || echo "clean"
```

---

## Blind listening lab

`/lab` tests approved Foley clips only. File names and source labels stay hidden until a vote is cast. Trials are balanced across four choices including the target, stored locally in IndexedDB, and exportable as JSON or CSV. The confusion matrix distinguishes local trials from unique listeners and shows zero fabricated votes when no approved clips exist.

---

## Deployment

Deploy on Vercel with **Root Directory** set to `web`. Keep `ENABLE_LIVE=false` on public demos to prevent unauthenticated credit spend. Full environment variable and security notes live in [docs/deployment.md](docs/deployment.md).

## Documentation

- [docs/status.md](docs/status.md) — completed items and external blockers
- [docs/demo.md](docs/demo.md) — 60-second demo script
- [docs/beta-feedback.md](docs/beta-feedback.md) — Sarvam beta evaluation template
- [docs/deployment.md](docs/deployment.md) — Vercel setup and secret hygiene
