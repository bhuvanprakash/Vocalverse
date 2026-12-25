# Sarvam beta feedback

Only things that were observed. No listening test or batch of auditions has been done yet, so there is no verdict on voice quality here.

## Observed while integrating (26 December 2026)

| What | Observation | Sample |
| --- | --- | --- |
| Bulbul v4-flash speed | 344 ms and 587 ms for short Hindi lines | 2 calls |
| Saaras on a Bulbul voice | "बारिश को बंद कर दो" came back word for word | 1 call |
| 105B on Hindi and Hinglish directions | Two-part Hindi command and a Hinglish "everyone except" both gave correct edits | 2 commands |
| 105B planning a scene | Once returned a setting outside our list, despite JSON mode. We now fall back to a default | 1 of 2 plans |
| Prism request format | Our first two attempts were refused with 422 before we found the `questions` and `criteria` shape. A full example in the docs would help | 3 calls |

## Requests

- An emotion or style setting for Bulbul, so scared and angry do not have to be faked with pace and pitch.
- A way to ask for a sound rather than a word ("टिप टिप" as rain).
- A seed, so a good take can be reproduced.

## How to fill in the rest

Open `/lab`, run experiments, listen and rate them, take the blind test, then export the report. It separates model issues from issues in our own audio processing. For the scripted cast, use `tools/audition.py` as described in the README.
