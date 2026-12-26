# Known limitations

**Voices**
- 17 of the 32 demo lines are approved, 14 were rejected and one has not been judged. Without live mode, seven performers in Platform Zero have no sound of their own, the train included. With live mode, rejected lines still play.
- Emotion is approximated with pace, pitch, loudness and temperature.
- Changing speed also changes pitch.
- Every new take differs. Bulbul has no seed setting that we use.

- A language version gives a performer a new voice when theirs does not speak that language. It is not the same person.
- Without live access, *What if…* versions change delivery, staging and sound, but not the words.
- Casting ranks voices by their published name and style. It has not listened to them.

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
