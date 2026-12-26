# Iteration 04: audit before building

Taken on 26 December 2026, at commit `752731e`, by reading the source, the tests and the running app. State of the build then: types clean, 99 of 99 unit tests, 28 of 28 browser tests, production build fine.

"Verified" means exercised by a test or a real run, not only read.

| Feature | State at the start | Notes |
|---|---|---|
| Platform Zero, the performance and the reveal | Working and verified | 21 approved recordings |
| Directing Platform Zero in words | Working and verified | Rules first, 105B when rules do not understand |
| Studio: stage, timeline, undo, autosave | Working and verified | |
| Describe a world (105B + Prism) | Working and verified | Live calls made earlier in the project |
| Paste a script | Partially implemented | "SCENE 1 — MIDNIGHT" was read as a person called Scene 1. Fixed |
| Takes, retakes, locks, versions, language versions | Working and verified | |
| Casting by description, Voice DNA | Working and verified | |
| Generation queue | Working and verified | Three at a time, cancel, retry, reuse. Unvoiced lines survive a reload; the queue itself does not |
| Vocal foley library and layering | Working and verified | 61 sounds, several spellings each |
| Raw and processed listening | Partially implemented | Raw and treated only. No layers, place or whole scene. Now "Reveal the voice" |
| Spoken directions (Saaras) | Implemented but unverified | Never tried with a person at a real microphone |
| Translation into a version (Mayura) | Working and verified | It did not say which lines no longer fitted. Now it does |
| Exports: mix, stems, loop, SRT, project, reel | Working and verified | No script, scene or archive export. Added |
| Lab: experiments, reports, inspector | Working and verified | Marking a studio take as an observation already existed |
| Reading documents | Missing | |
| Telling a story by voice | Missing | |
| Shared story format, faithful and creative reading | Missing | |
| Link from a line back to the source text | Missing | |
| List of Sarvam products and their real state | Missing | |
| Dubbing | Missing | Documented by Sarvam; ₹40 a minute for each language |

Nothing was simulated: with no key, live features say they are off. Nothing was blocked by credentials.
