# Iteration 04: results

26 December 2026, on an Apple M4 in Chromium.

| Check | Result |
|---|---|
| Types | Clean |
| Unit tests | 117 of 117, 18 of them new |
| Browser tests | 35 of 35, 7 of them new. Sarvam is replaced by stand-ins in all of them |
| Production build | Passes |

## Live calls made in this iteration

One Document AI page, two Dictate recordings (8 s and 35 s) and seven story readings, some with a retry or a Prism question. No Bulbul requests. The page and recordings come to about ₹1 at list price.

| Step | Time |
|---|---|
| Reading one page | 3 s |
| Dictate, 8 s recording | 0.9 s |
| Dictate, 35 s recording, as a job | about 6 s |
| Reading seven paragraphs into a scene | about 1 s |

## What live use changed

Tests with stand-ins passed before any of these were found.

- A handwritten page comes back as one block, page number included. The app now divides it at blank lines and leaves the page number out.
- 105B gives a different reading each time. Asked to be faithful, it once folded spoken lines into the narration, and once made "he said" a spoken line. Speech marks are now enforced in code: it is asked again, and if it still gets it wrong, the line is cut out and a person says who speaks.
- It can still skip part of a paragraph. "Compare with the original" shows skipped words faded.

## Acceptance demos

| Demo | Result |
|---|---|
| A. A page becomes a performance | Works from start to finish in a browser test with stand-ins. Reading a page and compiling a story were also run live, separately. No photograph of real handwriting has been tried |
| B. Platform Zero, reveal, back | The reveal is tested with the pigeon. Rain can be opened the same way, but has no approved recording, so it needs live voices. Changing the train's personality and exporting are covered by the older tests |
| C. A failed sound becomes feedback | Covered by the older Lab tests, with stand-ins. The spelling comparison was run for real earlier today; its results are in [beta feedback](beta-feedback.md) |
