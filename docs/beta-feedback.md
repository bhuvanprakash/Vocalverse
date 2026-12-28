# Sarvam beta feedback

Only things that were observed. The listening results are one person's opinion of 60 recordings. The live totals are in the Lab, under Findings.

## Observed while integrating (26 December 2026)

| What | Observation | Sample |
| --- | --- | --- |
| Bulbul v4-flash speed | 344 ms and 587 ms for short Hindi lines | 2 calls |
| Saaras on a Bulbul voice | "बारिश को बंद कर दो" came back word for word | 1 call |
| 105B on Hindi and Hinglish directions | Two-part Hindi command and a Hinglish "everyone except" both gave correct edits | 2 commands |
| 105B planning a scene | Once returned a setting outside our list, despite JSON mode. We now fall back to a default | 1 of 2 plans |
| Prism request format | Our first two attempts were refused with 422 before we found the `questions` and `criteria` shape. A full example in the docs would help | 3 calls |

## Document AI, Dictate and story reading (26 December 2026)

| What | Observation | Sample |
| --- | --- | --- |
| Document AI Parse | Every word right on a page mixing English, romanised Hindi and Devanagari, in 3 s | 1 computer-made page in a handwriting font |
| Document AI, handwritten setting | The whole page came back as one block with a box covering the page, so title, paragraphs and page number were not told apart | same page |
| Document AI documentation | How long files are kept is given as 8 days in one place and 45 in another | docs |
| Dictate, short | 0.9 s, text right | 1 clip of 8 s |
| Dictate, long job | Done by the second check, 6 s after sending. It put a new paragraph at each change of speaker. It wrote an English sentence in Devanagari | 1 clip of 35 s |
| 105B reading a story | About 1 s for seven paragraphs. Faithful readings kept the words but differed each time: once it called a spoken sentence a sound, once it folded spoken lines into narration | 7 readings |

## Requests

- A way to delete a document from Document AI, as Dictate allows.
- Paragraph boxes for handwritten pages.

- An emotion or style setting for Bulbul, so scared and angry do not have to be faked with pace and pitch.
- A way to ask for a sound rather than a word ("टिप टिप" as rain).
- A seed, so a good take can be reproduced.

## How to fill in the rest

Open `/lab`, run experiments, listen and rate them, take the blind test, then export the report. It separates model issues from issues in our own audio processing. For the scripted cast, use `tools/audition.py` as described in the README.

## Listening results, 26 December 2026

One listener, bulbul:v4-flash, one recording per line. Enough to choose clips with, too little to generalise from.

| What was performed | Kept |
| --- | --- |
| Spoken lines | 15 of 18 |
| Sounds performed by a voice | 2 of 13 |

Spelling test: eight sounds, three spellings each, `ashok_hi_character` at default settings.

- Average 1.8 of 5. Nothing scored above 3.
- The 3s were sustained sounds: pressure cooker (both Hindi spellings), door creak, mosquito, and one drawn-out thunder. Every spelling of the train and the autorickshaw, which are fast repeats, scored 1.
- Hindi spellings averaged 1.9 over 16, English spellings 1.5 over 8. A small difference on few clips.
- Usual complaint: it sounds like a person saying the word, not the object.

Some of the "lagging" complaints may be our own settings. The wind's two rejected lines run at pace 0.7 and are English text in a Hindi voice. The tired train lines run at about 5 characters a second against 8.5 for the train line that was liked. Redo those faster before blaming the model.

We then recorded those four lines once more at a faster pace. Lengths, first and second recording:

| Line | Pace | Length |
|---|---|---|
| Wind, "Wait. You didn't think..." | 0.7 to 1 | 5.48 s to 4.24 s |
| Wind, "Let me show you..." | 0.7 to 1 | 4.45 s to 3.52 s |
| Train, "बस। आज से मैं..." | 0.71 to 0.95 | 7.05 s to 4.03 s |
| Train, "मैं एक आवाज़ हूँ, मीरा..." | 0.71 to 0.95 | 7.72 s to 7.64 s |

The last line hardly changed, and the extra time is slow speech, not silence. This is one recording per setting, and the train lines also changed pitch, loudness and temperature, so it is a question for Sarvam, not proof of a pace bug. The same listener then kept all four new recordings, and the one line not judged before, so all 19 spoken lines are now kept.
