# VOCALVERSE · Master coding prompt

Act as the lead creative developer, audio engineer and QA engineer. Build VOCALVERSE for the Sarvam Year-End Hackathon, **Beta Testers** track. Work in this repository until the experience runs locally. Implement, run, inspect and fix it. **Preserve existing work. Do not degrade Platform Zero.** Make reversible design decisions yourself. Keep a checklist in docs/implementation-status.md. Never publish, spend credits or commit credentials without authorization.

**Stack lock:** This product is **Next.js App Router + React Three Fiber + Web Audio API + strict TypeScript**. Route Handlers are the backend. **Do not migrate to SvelteKit, FastAPI, or a second origin.** If an older starter mentioned SvelteKit, ignore that path; keep `content/` fixtures and mixer logic, keep the Next.js app.

**Pitch:** *What if you could direct an entire movie with your eyes closed?*

VOCALVERSE is a spatial audio creation studio that turns imagination into editable, multilingual sound worlds, powered by Sarvam AI. The cinematic episode attracts attention. The studio is why someone comes back. The research lab is why Beta Testers is the right track.

Keep the original line as the Experience tagline: *What if every object in the universe was secretly a voice actor?*

## Why this shape

Creativity without usefulness is a one-time “wow”. Someone can love Platform Zero and never open it again. The product must remain handmade and original, and also be a tool:

| Surface | Job |
|---|---|
| **Experience** `/` | Cinematic interactive world. Episode 01, Platform Zero. Do not turn this into a dashboard. |
| **Studio** `/studio` | Create and direct your own audio worlds with natural language, then export. |
| **Playground** `/playground` | Ridiculous character performances. Same engine, looser brief. |
| **Research** `/lab` and `/research` | Evaluate Sarvam voices. Blind tests, failure logs, exportable reports. |

Differentiator: ChatGPT writes a screenplay. TTS speaks lines. SFX models make noises. VOCALVERSE is an **editable, persistent audio world**. Every sound has identity, position, behaviour, personality and timeline. Change one actor without regenerating the whole mix.

Who it is for: YouTubers, indie filmmakers (audio previz), game audio prototyping, podcast / audio-drama producers, audiobook staging, teachers, animation dialogue mockups. You can use it on a YouTube channel.

Vocal rule (all surfaces): every audible sound originates in a documented vocal performance. No music, stock effects, noise generators, synthesized beeps or celebrity impersonation. Silence is fine.

## Target repository

Files marked + existed in the starter. Create remaining files as needed. One repo, one origin, one Vercel deployment. No account, database, external object store or GPU required.

### Technology stack

| Layer | Technology |
|---|---|
| Framework | Next.js App Router (not SvelteKit) |
| Package manager | Bun (`bun.lock`) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| 3D rendering | React Three Fiber |
| 3D utilities | Drei |
| Physics | Rapier, if necessary |
| Animation | GSAP |
| UI animation | Motion |
| State management | Zustand |
| Audio engine | Web Audio API |
| Audio processing | AudioWorklet |
| Backend | Next.js Route Handlers |
| AI integration | Sarvam APIs (Bulbul, Saaras, director model) |
| Storage | IndexedDB |
| Deployment | Vercel |

> **Critical architectural rule:** Keep the audio engine and real-time 3D simulation independent of React's render cycle. Drive `useFrame`, mouth levels, gain ramps, and GSAP timelines via refs, imperative modules, and transient Zustand subscriptions so continuous updates never trigger React re-renders.

~~~text
vocalverse/
├── VOCALVERSE-BUILD.md +
├── README.md +
├── .env.example +    .gitignore +
├── content/
│   ├── platform-zero.json +    cast, timing, dialogue, miscasts
│   ├── auditions.json +        30 candidate scripts
│   ├── takes.json +            approved audio manifest, initially empty
│   └── presets.json            six directed variations
├── web/
│   ├── package.json +
│   ├── next.config.ts   tsconfig.json
│   ├── public/takes/
│   └── src/
│       ├── app/
│       │   ├── layout.tsx   page.tsx   globals.css
│       │   ├── studio/page.tsx
│       │   ├── playground/page.tsx
│       │   ├── lab/page.tsx
│       │   ├── research/page.tsx
│       │   └── api/
│       │       ├── direct/route.ts
│       │       ├── speech/route.ts
│       │       └── audition/route.ts
│       └── lib/
│           ├── types.ts
│           ├── store/show.ts
│           ├── server/   schemas.ts cache.ts bulbul.ts director.ts saaras.ts
│           ├── audio/    mix.ts engine.ts transport.ts export.ts worklet/
│           ├── stage/    station.tsx cast.tsx reveal.ts fallback.svg
│           ├── components/
│           │   ├── Prologue.tsx   Stage.tsx   Director.tsx
│           │   ├── Mixer.tsx   CastCard.tsx   BlindTest.tsx
│           │   ├── SiteNav.tsx   WorldStudio.tsx
│           ├── director/ plan.ts presets.ts history.ts
│           └── lab/      results.ts storage.ts
├── tools/   seed.py audition.py approve.py
├── tests/   seed.test.mjs transport.test.ts director.test.ts lab.test.ts api.test.ts
└── docs/    status.md demo.md beta-feedback.md deployment.md
~~~

## 01 · Prove the sound first

Read the fixtures before editing. Run `bun --cwd web test ../tests`. Scaffold in place, retaining the mixer and fixtures. Lock dependencies with Bun (`bun.lock`), not npm. Verify the actual preview model, supported languages, speaker IDs, encoding and request syntax against the supplied Sarvam beta guide and current official docs. Never guess a private endpoint or style tag. Keep preview documentation and keys private. Ask for missing access only after completing independent work.

Build a local audition CLI with dry run as default. Start with three train and three rain variants. Generate only with explicit live opt-in, budget limit and valid settings. Audition raw clips before processing. Test alternate spellings and syllable spacing, then try all 30 inputs across train, rain, bell, pigeon, footsteps, thunder, clock, wind, chai seller and announcer. The last two are speech controls. Generate strike dialogue and miscast lines separately. Give each line a stable ID. Include a dedicated cheerful train take. Reuse the same speaker for each actor across dialogue and Foley where possible.

Save input text, normalized settings, model/version, speaker, language, latency, retries, duration, clip hash, review status and failure notes locally. Cache by full request hash, with explicit repeat trials for variability. Manually approve takes for timing, intelligibility, artifacts and humour. Record processing separately. Only ship material cleared for distribution. If an imitation fails, make the bad impression part of the joke and include the failure in the report.

Support three truthful states. In approved playback mode, the full show plays from local assets without API calls. Live mode adds new generations. With no clips, offer a clearly labelled silent rehearsal with timed captions, working scene controls and a missing-takes checklist. Never count rehearsal as a successful audio demo. Allow a private local voice import for testing with visible provenance. Reserve the all-AI claim for a fully verified AI cast.

## 02 · Build a playable vertical slice (Experience)

Use a single transport state machine shared by sound, captions and stage. Start with train, rain and announcer. Finish their entire path from Enter through reveal, solo, redirect and replay before adding the rest. Load only browser APIs on mount. Preload the approved intro before enabling Enter. Handle loading errors and provide Retry and Skip to stage.

1. **Blackout.** Black screen. “Put on your headphones. Everything you're about to hear is a voice.” Show Enter, captions and volume. Enter unlocks AudioContext. No microphone prompt. No opening dashboard. Do not put a marketing homepage in front of this.
2. **Station, 0–15 seconds.** Whispered rain and ticking clock. Footsteps approach from the left. “गरम चाय!” Bell. Pigeon. A voice doing “chhuk chhuk” travels right to left. “कृपया ध्यान दें।” Follow the fixture times. Keep the scene invisible until the strike lands.
3. **Strike.** Cut the engine with a short gain ramp. Leave a comic beat. Duck the background. The announcer says “Ladies and gentlemen, due to extremely unfortunate circumstances, our train has forgotten how to make train noises.” The train replies “Bhai, main pichhle do ghante se chhuk-chhuk kar raha hoon. Meri bhi koi life hai!” Rain asks for overtime. Pigeon auditions for the lead. Sequence by actual clip duration. Let the listener skip ahead.
4. **Reveal.** Light up an isometric station with a striped awning, Hindi and English station board, chai stall, bright engine and puddles. One large REVEAL THE CAST control slides the set apart. Behind the engine, an exhausted actor leans over a tiny microphone. Three rain actors whisper in shifts. A tiny thunder actor hides behind a huge mic. The pigeon grabs the spotlight. Resume the train on the director's cue. Keep all audio continuous through the transition.
5. **Direct.** Select any prop or performer, solo the raw voice, toggle the processed sound and change the performance. Muting closes the mouth and prompts a silent reaction. Rejoin the ensemble without restarting the show. Include replay and undo. After blackout, a quiet nav may link Studio, Playground and Research without covering the stage.

## 03 · Make it feel handmade

Fill the viewport with a toy theatre built with **React Three Fiber**, **Drei** (and **Rapier** only if physics are necessary), styled with **Tailwind CSS**, and animated with **GSAP** and **Motion**. Use original procedural clay shapes, curved edges, expressive eyes, warm pools of light, curtain folds and mechanical knobs. Midnight #15172B, red #E4414C, ivory #FFF1D6, lavender #9B78FF, gold #FFCA58 and mint #54D6A5. Keep headings short. One primary action per act. Put the mixer in a pull-up drawer on mobile. Support touch, pointer, bounded orbit and zoom, keyboard, visible focus, captions, reduced motion and an interactive SVG cutaway when WebGL fails. Load the lab separately. Dispose of resources on navigation.

Use AudioContext time as the master clock, kept completely outside React's render cycle. Decode each clip once. Schedule fresh source nodes on replay, with per-actor gain, stereo pan or positional attenuation, analyser and a master limiter. Use short fades, loop crossfades, seeded density variation and ducking under dialogue. Animate mouths from actual post-mute levels inside `useFrame`/refs (never via React `setState`). Keep movement and pan consistent. Preserve paused offsets, cancel stale cues and disconnect old nodes on reset. Expose volume, pan, mute, solo, rate, density and reset. Label rate's audible pitch coupling honestly. Add independent pitch processing or **AudioWorklet** nodes cleanly alongside the core graph. Manage UI state with **Zustand** and keep continuous audio/3D values out of reactive render paths.

## 04 · Give the director real control

Provide instant preset buttons, text input and optional push-to-talk via Saaras. Ask for the mic only on explicit action, stop tracks on release or failure and let the user edit the transcript. Keep recordings transient. Use Sarvam 105B for free-text direction if available. Bulbul performs voices. Verify each integration independently. Add translation only if supported and tested. No fake API usage.

POST `/api/direct` receives a bounded command and current scene revision. Return a strict validated patch. Example for “Make it horror but keep the train cheerful”...

~~~json
{"revision":7,"genre":"horror","changes":[{"id":"train","role":"cheerful","gain":0.72,"rate":1.08}]}
~~~

Whitelist actor IDs, available roles, genres and numeric ranges on server and client. Reject extra fields, arbitrary code, URLs, stale responses and impossible roles. Apply genre defaults first and explicit exceptions last. Prepare assets before swapping the scene atomically. Preserve the previous mix on failure. Add undo. Offer local matching for documented examples when offline and clearly label unsupported free text. Bound live requests, rate-limit, redact logs, set timeouts and keep paid generation disabled by default on public deployments. Keep audition endpoints local only.

Implement comedy, horror, drama, science fiction, detective and chaos as distinct combinations of timing, staging, colour, vocal processing and dialogue. Make the pigeon the lead, give thunder stage fright and let the train refuse to perform. Each must change something audible and visible. Offer a short downloadable mix via a master MediaStreamDestination and supported MediaRecorder format. Provide a local JSON scene recipe as a separate fallback. Add video export only after audio works.

## 05 · Studio — production tool (do not replace Experience)

Studio is the usefulness layer. Keep Platform Zero intact. Reuse the same transport, mixer, stage, patch validator and export path.

The creator types a world brief, for example:

> A railway station in India, 1998. Heavy rainfall. A little girl is waiting for her father. A train approaches from the distance. Make it emotionally intense.

VOCALVERSE must produce, using the existing cast (do not invent unsourced characters as fake actors):

- Spatially placed environmental vocal effects (rain density/gain, distant train pan).
- Distinct personalities on existing roles (announcer, chai, pigeon, thunder…).
- Emotional Hindi-capable direction when live Bulbul/Saaras are configured; otherwise honest rehearsal captions.
- Moving sources and an editable mix (per-actor mute, solo, role, rate, density).
- The same miniature stage as a live previz of the scene.

Then they refine without regenerating everything:

> Make the rain heavier, remove the crowd, and make the announcer sound frightened.

Map “crowd” to station people already in the cast (`chai`, `steps`). Heavier rain raises rain gain and density. Frightened announcer uses an allowed role such as `panicked`. Persist the world in the Zustand scene + JSON recipe. Export mix and recipe for a YouTube cut, game prototype, or class scene.

Local matcher must understand production language (heavier rain, remove crowd, distant train, frightened announcer, emotionally intense) **in addition to** the original genre/cast commands. Live Sarvam 105B still handles arbitrary text when enabled. Never fake a generation.

## 06 · Playground

Same engine. Faster, sillier. One-tap miscasts: pigeon as lead, bell as opera diva, thunder with stage fright, full chaos. Purpose: show personality preservation and vocal Foley range without a blank prompt. Still exportable. Still no stock SFX.

## 07 · Research laboratory (Beta Testers)

Keep `/lab` as the blind Foley test. `/research` is the same lab plus the evaluation frame Sarvam actually needs:

- Emotional consistency across takes of one actor.
- Multilingual expression (when live clips exist).
- Vocal Foley generation quality.
- Character personality preservation after redirects.
- Blind listening (already built).
- Pronunciation and repetition failure notes.
- Exportable JSON/CSV reports with **zero fabricated votes**.

Label missing data. Separate raw model quality from DSP. Include failed attempts. Do not claim a beta model was tested without verified outputs. This is the Beta Testers justification: a practical room for finding what the new voices can and cannot do.

At `/lab` offer a blind listening test using approved Foley only. Hide file names, actor visuals, captions that give away answers and source labels until voting. Randomize balanced trials and four choices including the target. Compare raw and processed versions separately. Count one answer per trial. Store locally in **IndexedDB** and allow reset and JSON/CSV export. Show actual counts, per-class accuracy and a confusion matrix with actual rows and guessed columns. Distinguish local trials from unique listeners.

## 08 · Definition of done

- Supply exact install, dev, test, build and **Vercel** deployment commands in README using **Bun** (`bun install`, `bun run dev`, `bun.lock`). Include `.env.example` and a no-key rehearsal path. Document `/`, `/studio`, `/playground`, `/lab`, `/research`.
- Run type checks, Next.js production build, unit tests, Route Handler tests and Playwright at 390×844 and 1440×900. Exercise blocked mic, denied autoplay, missing asset, slow generation, malformed model output, undo, double Enter, pause/resume, replay, export, no WebGL, reduced motion, **studio world brief**, **crowd-remove redirect**, and research empty-state honesty. Check the browser bundle for secrets.
- Verify with approved clips that solo rain isolates its voice, mute stops the train mouth, replay never doubles playback, director exceptions survive, and a downloaded recording is audible. If real clips are unavailable mark these checks blocked. Automated mocks belong only in tests.
- Demo script: blackout → strike → split station → solo rain → horror with cheerful train → pigeon lead → **studio brief (1998 station) → rain heavier / crowd off / frightened announcer → export recipe** → research report with no fake votes. Keep extra cinematic episodes out of scope; extra **tools** (studio/playground/research) are in scope.
- Return a concise handoff listing implemented features, commands run, test results, missing credentials or approvals and the shortest route to hear the show. Never claim deployment or submission without evidence.
- Do not regress Platform Zero’s blackout opening, vocal-only rule, or Next.js Route Handler architecture.
