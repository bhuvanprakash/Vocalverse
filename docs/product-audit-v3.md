# Product audit, iteration 3

Done on 26 December 2026, before anything new was built.

## How it was tested

- 53 unit tests, 9 browser tests, a type check and a production build: all passed.
- A crawl of every route at 1440×900 and 390×844: `/`, `/experience/platform-zero`, `/studio`, `/playground`, `/projects`, `/lab`, `/research`, a project that does not exist, and an unknown address.
- Targeted probes for repeat takes, very large projects and damaged data, plus reading the code that handles generation and saving.

The browser checks used Chromium on an Apple M4 with a mock voice. Nothing was sent to Sarvam.

**Clean in the crawl:** no page errors, no requests to other sites, no sideways scrolling, no unnamed controls, no microphone request on load. Waveforms and mouths follow real samples.

## P0: loses work or does not do what it says

| Finding | How we know | Now |
| --- | --- | --- |
| **Perform it again** returned the same audio. The request was identical, so the cache answered. | Compared the two request bodies | Fixed. Each repeat is a new request. Browser test. |
| A project with more than 200 clips saved, then never opened again and vanished from the list. | Duplicated a clip 200 times and reloaded | Fixed. The limit is enforced while editing. Browser test. |

## P1: blocks an important job

| Finding | How we know | Now |
| --- | --- | --- |
| The old performance could not be reached after re-voicing a line. | Code reading | Fixed by take histories. Tests. |
| Changing a voice while it was generating attached the old voice as if it were current. | Code reading | Fixed: the clip is marked as needing a new take. |
| Damaged projects were hidden without a word. | Put a broken record in storage | Fixed. They are listed, with their data to download. Browser test. |
| Translating more than 30 lines failed. | Code reading; the server accepts 30 per request | Fixed: sent in groups. Not tested live. |
| Project files left out recordings that were not on the timeline. | Code reading | Fixed. Unit test. |
| Duplicated projects had no "Original" to go back to. | Code reading | Fixed. |
| No recordings are approved, so without live voices the show is silent. | `content/takes.json` is empty | **Open.** Needs a person to listen and approve, and spends credits. |

## P2: weak or awkward

| Finding | Now |
| --- | --- |
| Saved versions could not be reached on a phone | Fixed |
| Timeline markers could only be removed by double-clicking | Fixed: Delete works too |
| Performers on stage ignored planned movement curves | Fixed |

## P3: polish

| Finding | Now |
| --- | --- |
| The link on the "project did not open" page is a small target | Fixed |

## Found while building this iteration

| Finding | Severity | Now |
| --- | --- | --- |
| Switching versions while lines were being voiced could put the new performance into the other version, including the original. | P0 | Fixed. Browser test, which fails without the fix. |
| Live directions with a mood change inside an event were refused. Only the real model showed this. | P1 | Fixed: clearer rules, and one chance to correct itself. |
| Close did not respond to clicks in the version dialogs. Escape did. | P1 | Fixed. Browser test. |
| Leaving a Lab tab removed the Stop button while a batch kept sending requests. | P1 | Fixed: leaving stops the batch. |
| The curve editor opened below the visible part of the timeline. | P2 | Fixed. Browser test. |
| Fitting a translated scene to the original timing left background beds short. | P2 | Fixed. Unit test. |
