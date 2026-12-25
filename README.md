# VOCALVERSE

**Direct an entire world with words.** Every sound has a character. Every character has a voice.

VOCALVERSE is a sound theatre where nothing is a sound effect. The train, the rain and the bell are all performed by voices, and you direct them: "make it horror, but keep the train cheerful". Built for the Sarvam Year-End Hackathon, Beta Testers track.

**The problem.** Making a scene with sound today means hunting for effects, recording lines and learning an audio editor. Text to speech gives you a line, not a scene, and changing one thing means starting again. Here a sentence becomes a cast, a script and a timeline, and each change touches only what you asked for.

**Who it is for.** People who tell stories in Indian languages without a studio: podcasters, teachers, audio-drama and short-video makers. And people testing what a voice model can really perform.

| Page | What you do there |
| --- | --- |
| `/` | Watch *Platform Zero*: a railway station goes on strike and the cast is revealed. Then direct it. |
| `/studio` | Describe a world, check the script, voice it, edit it on a timeline, export it. |
| `/playground` | *Miscast*: a pressure cooker as a motivational speaker. *Mouth Machine*: ten voices on ten faders. |
| `/projects` | Everything you saved, in this browser. |
| `/lab` | Run voice experiments, take the blind listening test, export a beta report. |

## Run it

You need [Bun](https://bun.sh) 1.4 or later.

```sh
cd web
bun install
bun run dev
```

Open http://localhost:3000. Without a key the show runs as a silent rehearsal with captions, and the offline director still understands common commands.

For voices, copy `.env.example` to `web/.env.local`, add your Sarvam key and set `ENABLE_LIVE=true`. The key stays on the server.

## Sarvam products

| Product | What it does here |
| --- | --- |
| Bulbul v4 / v3 | Performs every sound and line |
| Sarvam 105B | Writes scenes and turns directions into edits |
| Prism | Rejects requests that are not directions, and casts each performer's emotion |
| Saaras | Push to talk |
| Mayura | Translates lines when you change a performer's language |

Details and request shapes: [docs/sarvam-integrations.md](docs/sarvam-integrations.md).

## How it is built

Next.js 15, strict TypeScript, React Three Fiber, Web Audio, Zustand, Zod, IndexedDB. One audio graph plays the scene live and renders the export, so the file matches what you heard. See [docs/architecture.md](docs/architecture.md) and [docs/audio-engine.md](docs/audio-engine.md).

## Auditioning real vocal takes

`tools/audition.py` defaults to dry run and makes zero network requests without explicit opt-in.

```sh
# Dry run: prints request hashes for the 3 train and 3 rain scripts
python3 tools/audition.py --subset core
```

To call Sarvam APIs live, copy `.env.example` to `web/.env.local` (server-only, never prefix with `NEXT_PUBLIC_`) and set your confirmed beta credentials:

```sh
cp .env.example web/.env.local
```

```sh
# Live audition with an explicit budget cap
python3 tools/audition.py --subset core --live --budget 6

# The 17 lines the app plays
python3 tools/audition.py --subset show --live --budget 17

# Approve a cleared clip and register it in content/takes.json
python3 tools/approve.py train-2 --notes "clean rhythm"
python3 tools/approve.py thunder-2 --reject --notes "reads it as a word"
```

Each actor has its own speaker, pitch and pace in `content/voices.json`. Live clips are cached in `web/.cache/bulbul`, so each line is paid for once. Every audition is logged to `content/evaluations.json` and counted in the report at `/lab`.

Approved clips are served locally from `web/public/takes/`. Public deployments keep `ENABLE_LIVE=false` and `ENABLE_AUDITION_ROUTE=false`.

---

## Tests

```sh
cd web
bun run typecheck
bun run test:unit
bun run build && bun run test:e2e
```

Tests use a mock voice and never spend credits. The browser tests need a build first.

## More

- [Demo script](docs/demo.md), 60 seconds and 3 minutes
- [Implementation status](docs/implementation-status.md)
- [Known limitations](docs/known-limitations.md)
- [Beta feedback for Sarvam](docs/beta-feedback.md)
- [Deployment](docs/deployment.md)

## Next

Shared projects, video export, and approved recordings of the full cast so the public site needs no live calls.
