# Known limitations

**Voices**
- No recordings are approved in `content/takes.json` yet. Without live mode, the show is silent and the blind test cannot start.
- Emotion is approximated with pace, pitch, loudness and temperature.
- Changing speed also changes pitch.
- Every new take differs. Bulbul has no seed setting that we use.

**Browser**
- Projects are saved in one browser. Clearing its data deletes them. Export a project file as a backup.
- Automated tests run in Chromium only. Safari and Firefox are untested.
- Tested at phone size, not on a physical phone.
- Push to talk was checked by sending a recording to the server route, not with a person at a microphone.

**Server**
- Rate limits and the daily budget are counted per server process. On Vercel this slows abuse but does not stop it.
- There are no accounts. A shared link carries the mix of Platform Zero, not a Studio project or its audio.

**Lab**
- Ratings are one person's opinion. Blind test results count answers, not listeners.

**Not built**
- Video export and collaboration.
