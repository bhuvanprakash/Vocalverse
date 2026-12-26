# Final validation, iteration 3

Checked on 26 December 2026, on an Apple M4 with Chromium.

## Results

| Check | Result |
| --- | --- |
| Type check and production build | Clean |
| Unit tests | 99 of 99 |
| Browser tests, against the production build with a mock voice | 28 of 28 |
| Crawl of 9 addresses at 1440×900, 1280×800, 1024×768 and 390×844 | No page errors, sideways scrolling, unnamed controls, outside requests or microphone requests. Two small links found and enlarged. |
| Search of the browser bundle for the key name and Sarvam's address | Not there |

**Largest project allowed** (16 performers, 200 voiced clips, 6 curves, 110 s):

| Measure | Result |
| --- | --- |
| Frame time, still and playing | 16.7 ms median, 16.8 ms at the 95th percentile |
| One edit while playing | 17 ms median, 20 ms worst of 12 |
| Full mix export | 3.4 s, no clipping |
| Memory in use after export | 254 MB, 304 MB when run again after built sets were added (one run each) |
| Opening and leaving the Studio 18 times | No lost 3D contexts |

## Speed and cost, second pass

Loading with the processor slowed 4×, on a 10 Mbit/s connection, one run each:

| Longest freeze while loading | Before | After |
| --- | --- | --- |
| Platform Zero | 3.9 s | 1.0 s |
| Studio | 3.7 s | 0.8 s |

- Surfaces are painted in workers. The pixels of all ten are byte-identical to before.
- Directions that are fully understood in the browser make no request. The box says which kind it is before you press Direct.
- Translation runs five lines at a time, and a repeated line is asked for once.
- A browser test checks that the stage holds still with reduced motion.

## Live test of the replies

About 90 small requests on the Night Shift scene, one of them a new voice clip. Real replies were applied to a real project. Mocks had hidden all of these; each now has a test unless noted.

| What Sarvam did | What went wrong | Now |
| --- | --- | --- |
| Copied "1.5s:" and "(whispering)" into lines | They would have been spoken | Times are sent separately, notes are removed |
| Left out line numbers in a rewrite | Every rewrite landed on the first line | Matched in order |
| Counted sounds as lines | Rewrites landed one line off | Counted the same way |
| Returned the old words as a rewrite | Identical lines would be paid for again | Asked once more, otherwise left alone and reported |
| Pointed at a selection, event or person that is not there | The direction failed | Sent back once with the reason |
| Added a harmless extra field, or wrote `set_environment` | The whole answer was refused | Accepted, still validated |
| Reset a volume by repeating the performer's own | The rain stayed quiet | Set back to normal |
| Wrote a malformed wedding scene | Error 502 | Asked once more |
| Answered in English for Hindi performers | Wrong language | Told to keep the language (prompt only, no test) |

After the fixes all eight "What if" presets applied and rewrote the dialogue in one run. Replies vary: when "Strictly professional" was run again it kept most of the old words, and the app said so. The quality of the writing has not been judged by a Hindi speaker.
Tamil translations came back with many English words, because Mayura is asked for everyday speech.

## Second check against the brief

Every example command in the brief was run through the offline reader. These were wrong and are fixed, each with a test:

| Command | What it did | Now |
| --- | --- | --- |
| "Replace the second announcement with a nervous performance" | Made the announcer say "a nervous performance" | Changes the delivery |
| "Insert a moment of silence before the train arrives" | Used the playhead | Goes before the train's first line |
| "When the train arrives, make the rain twice as heavy" | Changed the rain at once | An event thickens the rain on cue |
| "Make this entire scene fifteen seconds long", "Keep the dialogue but remove all environmental sounds" | Needed Sarvam | Understood for free |

Also added: density as an event action, and 13 Foley sounds the brief names that were missing (61 in total, none run or rated).
New since the first check: each story gets its own set, and the camera follows whoever is speaking. See [architecture.md](architecture.md).

## Recordings

33 new Bulbul requests, none failed: 9 for the Night Shift (the tenth line and all 22 Platform Zero lines were already saved) and 24 for a spelling test, eight Foley sounds in three spellings with one voice. A person then judged 55 of the 56. Results are in [beta-feedback.md](beta-feedback.md).

Four more requests, none failed, re-recorded the four slow lines at a faster pace. That makes 37. The results are in `beta-feedback.md`. The listener kept all four, plus the one unjudged pigeon line, so 21 recordings ship.
In a scratch copy with every clip approved and live voices off, the Night Shift opened with 10 of 10 lines and Platform Zero ran with no Sarvam request. Those approvals were not carried into the project.

## Real Sarvam calls this iteration

Nine small requests, all from the server.

| Product | Call | Outcome |
| --- | --- | --- |
| Bulbul v4 flash | One line, asked for as a new take | Fresh audio in 549 ms |
| 105B | Cast a tired night guard who writes poetry | Six real voices with reasons |
| 105B | Rewrite a line, funnier and shorter | Three options in character |
| 105B and Prism | "Make everyone terrified except the pigeon. He thinks this is his big break." | Correct |
| 105B and Prism | "When the train arrives, stop the rain, make the pigeon panic and have the announcer apologize" | Works. The pigeon got louder, but was not given a panicked line. This command is now read without a model, and the pigeon does get a line. |
| 105B and Prism | "…stop the rain and make the announcer whisper" (three tries) | Refused twice, then worked after a fix. The line it wrote was the word "whispering". |
| Mayura | One line into Tamil | Translated |

Saaras was checked live in an earlier iteration and not again.

## The twelve questions

1. **Experience Platform Zero from start to finish?** Yes, tested. It is silent without live voices, because no recordings are approved.
2. **Reveal and interact with the performers?** Yes, tested.
3. **Create their own production?** Yes: from a script, a sentence, an example or nothing. Tested.
4. **Change one performance without regenerating everything?** Yes. A test checks that no other line moves.
5. **Compare two takes?** Yes: one click each, loudness matched or raw.
6. **Make a different interpretation of a scene?** Yes. Tests check that the original does not change, even when versions are switched during voicing. The words change only with live access.
7. **Save and reopen a project?** Yes, including takes. Damaged projects are listed and their data can be downloaded.
8. **Export usable audio?** Yes: WAV, checked for silence and clipping.
9. **Investigate the limits of the model?** The tools work: Foley Lab, Voice DNA, inspector, blind test. **There are no findings yet**, because nobody has run and rated the scripts.
10. **Produce actionable beta feedback?** The report includes the exact request, the marked seconds, how often it repeated and measurements. It is never sent by the app. No real report exists yet.
11. **Are all claimed Sarvam integrations real?** Yes, see above. Mocks exist only in tests.
12. **Can judges reach the demo reliably?** **Not yet.** It is not deployed, and without approved recordings a public site would be silent.

## Partly done

- **The Night Shift** is written, cast and wired up, but has no recordings. Voicing its first version takes 10 requests.
- **Emotion** is approximated. Bulbul has no emotion setting, and the retake screen says exactly what is sent instead.
- **Dialogue quality** in versions and translations has not been judged by people.
- **Reel:** the MP4 path was recorded, reopened and checked in Chromium. WebM and other browsers were not.

## Blocked, waiting for a person

- Approve the 38-line audition batch, listen, and approve recordings
- Rate Foley and voice experiments
- Confirm the beta model name with the organisers
- Deploy and submit

## Known issues

See [known-limitations.md](known-limitations.md). Safari, Firefox, a real phone and a real microphone remain untested.
