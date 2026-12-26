# Implementation status

Last checked 26 December 2026.

## Done and tested

- [x] Act I: blackout, sound-first station, captions
- [x] Act II: scripted breakdown timed to real clip lengths, Hindi and English captions, pause, resume, replay, skip
- [x] Act III: staged reveal of ten performers with their own costumes and movement
- [x] Act IV: directing by text, presets, mixer, undo, shareable mix link
- [x] Save Platform Zero as an editable Studio project
- [x] Studio: scene from a sentence, script review, cast, 3D stage, inspector, timeline, versions, autosave
- [x] Director: checked, all-or-nothing edits, with an offline fallback
- [x] Export: mix, region, stems, subtitles, project file, archive
- [x] Projects: rename, duplicate, delete, import, storage use
- [x] Playground: Miscast and Mouth Machine
- [x] Lab: twelve experiment types, blind challenge with confusion matrix, beta report
- [x] No-WebGL and reduced-motion fallbacks, phone layout
- [x] Live check of Bulbul, 105B, Prism, Saaras and Mayura

## Iteration 3: Director's Cut

Tested with a mock voice and, where noted in [final-validation-v3.md](final-validation-v3.md), not yet with live Sarvam.

- [x] Audit first, P0 and P1 fixed ([product-audit-v3.md](product-audit-v3.md))
- [x] Retakes: history, A/B with matched loudness, three timing choices, restore
- [x] Versions of a scene: eight presets, your own idea, language versions, side by side, borrow one performance
- [x] Character notes and locks that directions respect
- [x] Script to scene: plain text, dialogue, Markdown, JSON
- [x] Voice DNA, Foley Lab, problem labels, audio inspector, feedback reports
- [x] Casting by description
- [x] Timeline edits in words, with questions and previews
- [x] Events and automation curves, the same live and exported
- [x] Director's reel: video, sound, subtitles, recipe
- [x] The Night Shift example, without recordings

## Needs a person

- [ ] Listen to the auditions and approve recordings (uses Sarvam credits)
- [ ] Rate experiments and run the blind test with real listeners, then finish `beta-feedback.md`
- [ ] Confirm the Beta Testers model name with the organisers and set `BULBUL_MODEL`
- [ ] Try it on a real phone, in Safari, and with a microphone
- [ ] Deploy and submit

## Not planned for the hackathon

- [ ] Accounts, sharing a Studio project by link, working together
