# Known limitations

**Voices**
- Every line of the Platform Zero show is an approved recording. Afterwards, the bell, the clock and the footsteps have none: with live mode they still play sounds a listener called unreal, and without it they are silent.
- Emotion is approximated with pace, pitch, loudness and temperature.
- Changing speed also changes pitch.
- Every new take differs. Bulbul has no seed setting that we use.

- A language version gives a performer a new voice when theirs does not speak that language. It is not the same person.
- Without live access, *What if…* versions change delivery, staging and sound, but not the words.
- Casting ranks voices by their published name and style. It has not listened to them.

**Stories, documents and dictation**
- Document AI was tried once live, on a computer-made page in a handwriting font. Real handwriting, photographs and long PDFs are untested.
- A handwritten page comes back as one block, so the app cannot point to where each paragraph sits on it.
- Dictate was tried live with Bulbul voices, not with a person.
- 105B can put a line under the wrong kind or speaker. The storyboard is there to catch that.
- A generation queue does not survive a reload. Lines already recorded do, and the rest can be started again.
- Layers of a background use fixed offsets, not random ones, so each playback is the same.
- *The Last Train to Platform Zero*: its 16 spoken lines are recorded and wait for somebody to judge them. Until then only the pigeon's coo is included. Its rain and clock stay silent, because the same kind of sound was rejected before.
- Hindi typed in English letters is recognised by common small words. A very short line with only one of them is still read as English.

**Sets**
- Sets are built from a fixed list of places, props and small things. Something not on the list, such as a piano or a waterfall, does not appear however well it is described.
- Words are matched, not understood: "a blue fridge" works, "a fridge the colour of the sea" does not. Position ("left of the door") is ignored.

**Browser**
- Projects are saved in one browser. Clearing its data deletes them. Export a project file as a backup.
- Automated tests run in Chromium only. Safari and Firefox are untested.
- The 3D stage needs a fairly modern graphics chip. With the full cast in view it runs at about 40 to 60 fps on an Apple M4, and lowers its own quality when it falls behind.
- Tested at phone size, not on a physical phone.
- Push to talk was checked by sending a recording to the server route, not with a person at a microphone.

**Server**
- Rate limits and the daily budget are counted per server process. On Vercel this slows abuse but does not stop it.
- There are no accounts. A shared link carries the mix of Platform Zero, not a Studio project or its audio.

**Lab**
- Speaking rate and repeats are estimates from spelling and the loudness curve. Syllables that run together count as one. Text with digits gets no rate.
- Pitch is found between 60 and 500 Hz. Whispered or noisy clips may show none.
- The scripts for 61 Foley sounds are untested guesses until somebody runs and rates them.
- Ratings are one person's opinion. Blind test results count answers, not listeners.

**Reels**
- Video is recorded in real time with the tab in front. The format depends on the browser: MP4 where it can, otherwise WebM. Tested in Chromium only.
- Portrait shows the middle of the stage, so performers at the edges can be out of frame.

**Limits per project**
- 16 performers, 200 clips, 600 takes, 12 versions, 24 events, 64 points per curve.
- Events you set off by hand are left out of exports.

**Not built**
- Collaboration.
- Dubbing, and lip or voice matching.
