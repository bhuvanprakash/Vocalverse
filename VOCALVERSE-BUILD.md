# VOCALVERSE · Master coding prompt

Act as the lead creative developer, audio engineer and QA engineer. Build the working web experience VOCALVERSE for the Sarvam Year-End Hackathon, Beta Testers track. Work in this repository until the experience runs locally. Implement, run, inspect and fix it. Preserve existing work. Make reversible design decisions yourself. Keep a checklist in docs/status.md. Never publish, spend credits or commit credentials without authorization.

**What if every object in the universe was secretly a voice actor?**

Ship one unforgettable episode called **Platform Zero**. A miniature Indian railway station goes on strike when the actor playing the train gets tired. The listener discovers the cast and takes over as director. Every audible sound, including UI cues if any, must originate in a documented vocal performance. No music, stock effects, noise generators, synthesized beeps or celebrity impersonation. Silence is fine.

## Target repository

Files marked + are included in the starter. Create the remaining files as needed. If starting from this prompt alone, reconstruct the seed data from the scene below. Use **Next.js (App Router)**, **React Three Fiber**, **Web Audio API**, and strict **TypeScript**. Eliminate FastAPI initially: **Next.js Route Handlers** handle Sarvam API integrations in one repo, one origin, and one Vercel deployment. No account, database, external object store or GPU required.

### Technology stack

| Layer | Technology |
|---|---|
| Framework | Next.js App Router |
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
| AI integration | Sarvam APIs |
| Storage | IndexedDB |
| Deployment | Vercel |

> **Critical architectural rule:** Keep the audio engine and real-time 3D simulation independent of React's render cycle. Drive `useFrame`, mouth levels, gain ramps, and GSAP timelines via refs, imperative modules, and transient Zustand subscriptions so continuous updates never trigger React re-renders.

> **Migration note:** If the original starter files are SvelteKit-based, preserve fixtures (`content/`) and mixer logic while scaffolding the app on Next.js App Router + React Three Fiber + Web Audio API.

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
│   ├── package.json +          minimal ESM stub, complete it
│   ├── next.config.ts   tsconfig.json   next-env.d.ts
│   ├── public/takes/           approved distributable clips only
│   └── src/
│       ├── app/
│       │   ├── layout.tsx   page.tsx   globals.css
│       │   ├── lab/page.tsx
│       │   └── api/
│       │       ├── direct/route.ts
│       │       ├── speech/route.ts
│       │       └── audition/route.ts
│       └── lib/
│           ├── types.ts
│           ├── store/
│           │   └── show.ts     Zustand store (UI state + transient slices)
│           ├── server/
│           │   ├── schemas.ts   cache.ts
│           │   ├── bulbul.ts   director.ts   saaras.ts
│           ├── audio/
│           │   ├── mix.ts +
│           │   ├── engine.ts   transport.ts   export.ts
│           │   └── worklet/    AudioWorklet processors
│           ├── stage/
│           │   ├── station.tsx   cast.tsx   reveal.ts   fallback.svg
│           ├── components/
│           │   ├── Prologue.tsx   Stage.tsx   Director.tsx
│           │   ├── Mixer.tsx   CastCard.tsx   BlindTest.tsx
│           ├── director/
│           │   ├── plan.ts   presets.ts   history.ts
│           └── lab/
│               ├── results.ts
│               └── storage.ts  IndexedDB persistence
├── tools/
│   ├── seed.py +
│   ├── audition.py   approve.py
├── tests/
│   ├── seed.test.mjs +
│   ├── transport.test.ts   director.test.ts   lab.test.ts
│   ├── api.test.ts   show.spec.ts
└── docs/
    ├── status.md   demo.md   beta-feedback.md   deployment.md
~~~

## 01 · Prove the sound first

Read the fixtures before editing. Run node --test tests/*.mjs with Node 24. Scaffold in place, retaining the mixer and fixtures. Use a temporary skeleton if a generator would overwrite files. Lock dependencies. Verify the actual preview model, supported languages, speaker IDs, encoding and request syntax against the supplied Sarvam beta guide and current official docs. Never guess a private endpoint or style tag. Keep preview documentation and keys private. Ask for missing access only after completing independent work.

Build a local audition CLI with dry run as default. Start with three train and three rain variants. Generate only with explicit live opt-in, budget limit and valid settings. Audition raw clips before processing. Test alternate spellings and syllable spacing, then try all 30 inputs across train, rain, bell, pigeon, footsteps, thunder, clock, wind, chai seller and announcer. The last two are speech controls. Generate strike dialogue and miscast lines separately. Give each line a stable ID. Include a dedicated cheerful train take. Reuse the same speaker for each actor across dialogue and Foley where possible.

Save input text, normalized settings, model/version, speaker, language, latency, retries, duration, clip hash, review status and failure notes locally. Cache by full request hash, with explicit repeat trials for variability. Manually approve takes for timing, intelligibility, artifacts and humour. Record processing separately. Only ship material cleared for distribution. If an imitation fails, make the bad impression part of the joke and include the failure in the report.

Support three truthful states. In approved playback mode, the full show plays from local assets without API calls. Live mode adds new generations. With no clips, offer a clearly labelled silent rehearsal with timed captions, working scene controls and a missing-takes checklist. Never count rehearsal as a successful audio demo. Allow a private local voice import for testing with visible provenance. Reserve the all-AI claim for a fully verified AI cast.

## 02 · Build a playable vertical slice

Use a single transport state machine shared by sound, captions and stage. Start with train, rain and announcer. Finish their entire path from Enter through reveal, solo, redirect and replay before adding the rest. Load only browser APIs on mount. Preload the approved intro before enabling Enter. Handle loading errors and provide Retry and Skip to stage.

1. **Blackout.** Black screen. “Put on your headphones. Everything you're about to hear is a voice.” Show Enter, captions and volume. Enter unlocks AudioContext. No microphone prompt. No opening dashboard.
2. **Station, 0–15 seconds.** Whispered rain and ticking clock. Footsteps approach from the left. “गरम चाय!” Bell. Pigeon. A voice doing “chhuk chhuk” travels right to left. “कृपया ध्यान दें।” Follow the fixture times. Keep the scene invisible until the strike lands.
3. **Strike.** Cut the engine with a short gain ramp. Leave a comic beat. Duck the background. The announcer says “Ladies and gentlemen, due to extremely unfortunate circumstances, our train has forgotten how to make train noises.” The train replies “Bhai, main pichhle do ghante se chhuk-chhuk kar raha hoon. Meri bhi koi life hai!” Rain asks for overtime. Pigeon auditions for the lead. Sequence by actual clip duration. Let the listener skip ahead.
4. **Reveal.** Light up an isometric station with a striped awning, Hindi and English station board, chai stall, bright engine and puddles. One large REVEAL THE CAST control slides the set apart. Behind the engine, an exhausted actor leans over a tiny microphone. Three rain actors whisper in shifts. A tiny thunder actor hides behind a huge mic. The pigeon grabs the spotlight. Resume the train on the director's cue. Keep all audio continuous through the transition.
5. **Direct.** Select any prop or performer, solo the raw voice, toggle the processed sound and change the performance. Muting closes the mouth and prompts a silent reaction. Rejoin the ensemble without restarting the show. Include replay and undo.

## 03 · Make it feel handmade

Fill the viewport with a toy theatre built with **React Three Fiber**, **Drei** (and **Rapier** only if physics are necessary), styled with **Tailwind CSS**, and animated with **GSAP** (timeline/scene choreography) and **Motion** (UI transitions). Use original procedural clay shapes, curved edges, expressive eyes, warm pools of light, curtain folds and mechanical knobs. Midnight #15172B, red #E4414C, ivory #FFF1D6, lavender #9B78FF, gold #FFCA58 and mint #54D6A5. Keep headings short. One primary action per act. Put the mixer in a pull-up drawer on mobile. Support touch, pointer, bounded orbit and zoom, keyboard, visible focus, captions, reduced motion and an interactive SVG cutaway when WebGL fails. Load the lab separately. Dispose of resources on navigation.

Use AudioContext time as the master clock, kept completely outside React's render cycle. Decode each clip once. Schedule fresh source nodes on replay, with per-actor gain, stereo pan or positional attenuation, analyser and a master limiter. Use short fades, loop crossfades, seeded density variation and ducking under dialogue. Animate mouths from actual post-mute levels inside `useFrame`/refs (never via React `setState`). Keep movement and pan consistent. Preserve paused offsets, cancel stale cues and disconnect old nodes on reset. Expose volume, pan, mute, solo, rate, density and reset. Label rate's audible pitch coupling honestly. Add independent pitch processing or **AudioWorklet** nodes cleanly alongside the core graph. Manage UI state with **Zustand** and keep continuous audio/3D values out of reactive render paths.

## 04 · Give the director real control

Provide instant preset buttons, text input and optional push-to-talk via Saaras. Ask for the mic only on explicit action, stop tracks on release or failure and let the user edit the transcript. Keep recordings transient. Use Sarvam 105B for free-text direction if available. Bulbul performs voices. Verify each integration independently. Add translation only if supported and tested. No fake API usage.

POST /api/direct receives a bounded command and current scene revision. Return a strict validated patch. Example for “Make it horror but keep the train cheerful”...

~~~json
{"revision":7,"genre":"horror","changes":[{"id":"train","role":"cheerful","gain":0.72,"rate":1.08}]}
~~~

Whitelist actor IDs, available roles, genres and numeric ranges on server and client. Reject extra fields, arbitrary code, URLs, stale responses and impossible roles. Apply genre defaults first and explicit exceptions last. Prepare assets before swapping the scene atomically. Preserve the previous mix on failure. Add undo. Offer local matching for documented examples when offline and clearly label unsupported free text. Bound live requests, rate-limit, redact logs, set timeouts and keep paid generation disabled by default on public deployments. Keep audition endpoints local only.

Implement comedy, horror, drama, science fiction, detective and chaos as distinct combinations of timing, staging, colour, vocal processing and dialogue. Make the pigeon the lead, give thunder stage fright and let the train refuse to perform. Each must change something audible and visible. Offer a short downloadable mix via a master MediaStreamDestination and supported MediaRecorder format. Provide a local JSON scene recipe as a separate fallback. Add video export only after audio works.

## 05 · Make the beta evidence useful

At /lab offer a blind listening test using approved Foley only. Hide file names, actor visuals, captions that give away answers and source labels until voting. Randomize balanced trials and four choices including the target. Compare raw and processed versions separately. Count one answer per trial. Store locally in **IndexedDB** and allow reset and JSON/CSV export. Show actual counts, per-class accuracy and a confusion matrix with actual rows and guessed columns. Label missing data and small samples. Never seed the public report with fake votes. Distinguish local trials from unique listeners.

For the Sarvam feedback report include exact reproducible examples where sharing is allowed, repeated syllable stability, timing, language, speaker consistency, failures, latency and suggested improvements. Keep raw model quality separate from DSP improvements. Include failed attempts. Do not claim a beta model was tested without verified outputs.

## 06 · Definition of done

- Supply exact install, dev, test, build and **Vercel** deployment commands in README. Include one local startup command for the Next.js app (and its Route Handlers), dependency locks, .env.example and a no-key rehearsal path.
- Run type checks, Next.js production build, unit tests, Route Handler tests and Playwright at 390×844 and 1440×900. Exercise blocked mic, denied autoplay, missing asset, slow generation, malformed model output, undo, double Enter, pause/resume, replay, export, no WebGL and reduced motion. Check the browser bundle for secrets.
- Verify with approved clips that solo rain isolates its voice, mute stops the train mouth, replay never doubles playback, director exceptions survive, and a downloaded recording is audible. If real clips are unavailable mark these checks blocked. Automated mocks belong only in tests.
- Write a 60-second demo script. Open on black, land the strike, split the station, solo the rain, switch to horror with a cheerful train, promote the pigeon, then show one genuine beta failure and its fix. Keep extra worlds out of scope.
- Return a concise handoff listing implemented features, commands run, test results, missing credentials or approvals and the shortest route to hear the show. Never claim deployment or submission without evidence.
