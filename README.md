<div align="center">

<img src="docs/playbill.svg" alt="VOCALVERSE — a railway night, every sound a voice" width="100%" />

**Direct an entire world with words.**  
Headphones on. The train, the rain, and the bell are people.

[Live show](https://vocalverse-iota.vercel.app) · [Content Studio](https://vocalverse-iota.vercel.app/studio) · [Lab](https://vocalverse-iota.vercel.app/lab)

</div>

---

A sound theatre where nothing is a sound effect. You type a direction — *make it horror, but keep the train cheerful* — and only the people you named change. Built for the Sarvam Year-End Hackathon, Beta Testers track.

The same box changes the station while you watch: *add 10 butterflies*, *put a tiger on the train*, *take us to the moon*, *make it snow*, *paint the train blue*, *remove the tiger*. Typing slips, Hindi and Hinglish are understood, and known things need no request at all. For anything else Sarvam 105B picks a body plan, colours and a Hindi line from fixed lists, the stage builds it, and Bulbul gives it a voice.

Hunting clips and learning a DAW is the old job. Text-to-speech gives a line, not a scene. Here a page, a spoken story, or one sentence becomes a cast, a script, and a timeline.

For people who tell stories in Indian languages without a studio — and for anyone who wants to hear what a voice model can actually perform.

| Door | What happens |
| --- | --- |
| [`/`](https://vocalverse-iota.vercel.app) | *Platform Zero.* A station goes on strike. Then you direct it. |
| [`/studio`](https://vocalverse-iota.vercel.app/studio) | **Content Studio.** Bring a page, dictate a story, or describe a world. Voice it. Retake one line. Export. |
| [`/playground`](https://vocalverse-iota.vercel.app/playground) | A pressure cooker as a motivational speaker. Ten voices on ten faders. |
| [`/projects`](https://vocalverse-iota.vercel.app/projects) | What you saved. Stays in this browser. |
| [`/lab`](https://vocalverse-iota.vercel.app/lab) | Foley experiments, Voice DNA, blind listening, numbers for Sarvam. |

```
blackout ── rain ── clock ── chai ── bell ── train ── announcer ── strike
   0s        1s      2s       4s      6s      8s        12s         15s
```

Voices enter on cue. They do not pile on at once.

---

## Content Studio

[`/studio`](https://vocalverse-iota.vercel.app/studio) is where a story becomes a scene. Nothing is spent until you press **Voice**.

Three ways in:

### Document AI

Upload a PDF or a photo of a printed or handwritten page (PNG or JPEG, up to 20 MB, up to 10 files). Sarvam Document AI reads the page (`POST /doc-ai/v1/job/parse`). You pick the language and whether the writing is printed, handwritten, or mixed. The file is sent as `page.pdf` / `page.png` — never under your filename — and is not written to this server’s disk. Check the text against the page before you voice anything.

### Dictate

Tell the whole story aloud. Sarvam Dictate turns the recording into clean text (`POST /v2/dictate`, longer takes go through `/v2/dictate/jobs` and the job is deleted once the text arrives). Up to about ten minutes. Short commands to the director still use the studio mic and **Saaras** — Dictate is for the story itself.

### Write or describe

Paste a script, or describe a world in a sentence. Sarvam 105B writes the scene. Prism casts emotion and settles who said an unclear line.

Then you voice, retake one line, move people on the stage, and export WAV, video, or subtitles. Saved work lives under [`/projects`](https://vocalverse-iota.vercel.app/projects) in this browser.

---

## Run it here

[Bun](https://bun.sh) 1.4 or later.

```sh
cd web
bun install
bun run dev
```

http://localhost:3000

No key: silent rehearsal, captions still run, offline director still hears common commands.

Voices, Document AI, and Dictate: copy `.env.example` to `web/.env.local`, set `SARVAM_API_KEY`, `ENABLE_LIVE=true`. The key never goes to the browser.

---

## What Sarvam does

| Product | On this stage |
| --- | --- |
| Bulbul v4 / v3 | Performs every sound and every line |
| Sarvam 105B | Writes scenes. Turns a direction into edits |
| **Document AI** | Reads a printed or handwritten page into a story |
| **Dictate** | Turns a story told aloud into text |
| Prism | Throws out non-directions. Casts each emotion |
| Saaras | Push to talk — short directions, not the whole story |
| Mayura | Translates a line when a performer changes language |

Request shapes: [docs/sarvam-integrations.md](docs/sarvam-integrations.md).

Next.js 15, strict TypeScript, React Three Fiber, Web Audio, Zustand, Zod, IndexedDB. One graph plays the scene and writes the export, so the file is what you heard. [Architecture](docs/architecture.md) · [Audio engine](docs/audio-engine.md).

---

## Audition takes

`tools/audition.py` is dry-run until you pass `--live`.

```sh
python3 tools/audition.py --subset core
cp .env.example web/.env.local
python3 tools/audition.py --subset core --live --budget 6
python3 tools/audition.py --subset show --live --budget 22
bun tools/voice-demo.ts
bun tools/listen.ts          # http://127.0.0.1:3210
python3 tools/approve.py train-2 --notes "clean rhythm"
```

Speakers live in `content/voices.json`. Paid clips cache in `web/.cache/bulbul`. Each take logs to `content/evaluations.json` and shows up in `/lab`. Approved wavs sit in `web/public/takes/`. Public Vercel stays `ENABLE_LIVE=false` unless you turn it on.

---

## Tests

```sh
cd web
bun run typecheck
bun run test:unit
bun run build && bun run test:e2e
```

Mocks only. No credits. Browser tests need a build first.

---

## Paperwork

[60s / 3min demo](docs/demo.md) · [status](docs/implementation-status.md) · [iteration 3](docs/final-validation-v3.md) · [audit](docs/product-audit-v3.md) · [limits](docs/known-limitations.md) · [beta notes](docs/beta-feedback.md) · [deploy](docs/deployment.md)

Still to do: shared projects, and a full approved cast so the public site never has to call live TTS.
