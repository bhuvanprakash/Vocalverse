# Audio engine

There is one `AudioContext`. Its clock is the only clock: captions, mouths, the playhead and the reveal all follow it.

## Signal path in the Studio (`audio/graph.ts`)

```
clip -> fades and gain -> performer effect -> 3D position -> volume, mute, solo -> master -> limiter
```

`buildGraph` accepts a live or an offline context. Playback and export use the same function.

## What the controls really do

| Control | Effect on the sound |
| --- | --- |
| Position | Panner node relative to the listener, so moving either changes direction and distance |
| Speed and pitch | Playback rate. The two change together, like tape |
| Density | Above 1, extra copies of a loop are layered. Below 1, silence is added between repeats |
| Emotion | Asks Bulbul for a new take with different pace, pitch, loudness and temperature |
| Dark, hall, radio, robot | Low-pass, echoes, band-pass, ring modulation |
| Curves | Volume, position, distance, speed, reverb, filter and density over time. Each is calculated the same way for playback and export |
| Ducking | Background loops drop while someone audible is speaking |

## Timing

Generated clips are trimmed to the voiced part, and later lines move so nobody talks over anybody. Loops are crossfaded at the seam to avoid clicks.

## Export

Rendered at 44.1 kHz stereo, then checked for clipping and silence before download. Options: full mix, one region, one file per performer, subtitles, project file, or everything in one archive.
