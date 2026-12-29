<div align="center">

<a href="https://vocalverse-iota.vercel.app"><img src="docs/shots/opening.jpg" alt="The opening screen: a railway station on a rainy night, with the words Every sound here is an actor" width="100%" /></a>

# VOCALVERSE

**Bring a story in an Indian language. Sarvam casts it, voices it, and hands you a stage to direct.**

[Open the live site](https://vocalverse-iota.vercel.app) · [Watch the demo](docs/demo.mp4) · [Studio](https://vocalverse-iota.vercel.app/studio) · [Lab](https://vocalverse-iota.vercel.app/lab) · [Demo script](docs/demo.md)

Sarvam Year-End Hackathon, Beta Testers track

</div>

Upload a page, tell a story aloud, or describe a world in one sentence. VOCALVERSE turns it into a cast, a script, a 3D set and a timeline you can edit, then exports the sound and the video.

There is no sound library. The train, the rain and the pigeon in the opening show are all played by Bulbul voices.

## Watch it: 15 seconds

<div align="center">
<a href="docs/demo.mp4"><img src="docs/shots/demo.webp" alt="Screen recording of the Studio: a new Hindi line is typed for the train, voiced again and played back on the 3D station" width="100%" /></a>

**[Play it with sound](docs/demo.mp4)**
</div>

The train gets a new line in Hindi. Bulbul performs it, the clip grows to fit on the timeline, and the camera goes to the engine as it speaks. Then the clip is slowed down and played again.

## The idea

| Before the reveal | After the reveal |
| --- | --- |
| ![A brass loudspeaker announces that the train has forgotten how to make train noises](docs/shots/before.jpg) | ![The same station with a small human performer standing beside every object](docs/shots/after.jpg) |
| Objects speak, and the camera goes to whoever is talking. | Press **Reveal the cast** and every sound turns out to be a person. |

## Try it in two minutes

No account and no install. Headphones help.

1. **Drag a person into a train.** Open the [live site](https://vocalverse-iota.vercel.app), scroll down once and move the slider. Rain, thunder, a horse and four more sounds are beside it.
2. **Watch.** Go back up and press **Enter Platform Zero**. A train goes on strike. This one-minute show uses saved recordings, so it plays even if the voice service is busy.
3. **Reveal.** Press **Reveal the cast**, then **Turn a voice into a train**: the person goes back inside the engine as "छुक छुक" becomes steam. Try **Storm**, where three people turn into a train leaving in the rain. Press **Use my voice** to become the train yourself.
4. **Direct.** Type `make it horror but keep the train cheerful`. Everyone changes except the train. Then try `add 10 butterflies`, `put a tiger on the train` or `take us to the moon`.
5. **Make your own.** Open the [Studio](https://vocalverse-iota.vercel.app/studio), choose **Describe a world**, and write one sentence. You read the script before any voice is made.
6. **Test the voices.** Open the [Lab](https://vocalverse-iota.vercel.app/lab) and try **Voice DNA** or the **Blind challenge**.

## Who it is for

**People who tell stories in Indian languages without a studio.** Teachers, podcasters, theatre groups and short-video makers usually need actors, a sound library and editing software. Plain text-to-speech gives them one line at a time. Here they get a whole scene, and can fix one line without touching the rest.

**People who build voice models.** The Lab turns "it sounds odd" into the exact request, a measurement, a rating and a report that can be exported. It is how we tested Bulbul for this track.

## What Sarvam does here

Take Sarvam out and there is no story, no cast and no sound. Seven products each do a separate job:

```mermaid
flowchart LR
  A[Page or photo] --> D[Document AI]
  B[Story told aloud] --> E[Dictate]
  C[One sentence] --> F[Sarvam 105B]
  D --> F
  E --> F
  F --> G[Sarvam Prism]
  G --> H[Your edits]
  H --> I[Bulbul]
  I --> J[Stage, sound and video]
  K[Spoken direction] --> L[Saaras]
  L --> F
  H --> M[Mayura]
  M --> I
```

| Product | Its job | Code |
| --- | --- | --- |
| **Bulbul** | Performs every line and every vocal sound | [`bulbul.ts`](web/src/lib/server/bulbul.ts) |
| **Sarvam 105B** | Reads stories, writes scenes, turns a direction into edits | [`sarvam.ts`](web/src/lib/server/sarvam.ts) |
| **Sarvam Prism** | Chooses each line's emotion and settles who said it | [`sarvam.ts`](web/src/lib/server/sarvam.ts) |
| **Document AI** | Reads a printed or handwritten page | [`documents.ts`](web/src/lib/server/documents.ts) |
| **Dictate** | Turns a story told aloud into clean text | [`dictate.ts`](web/src/lib/server/dictate.ts) |
| **Saaras** | Hears short spoken directions | [`saaras.ts`](web/src/lib/server/saaras.ts) |
| **Mayura** | Translates the lines for another language version | [`translate/route.ts`](web/src/app/api/translate/route.ts) |

Each one was checked with a real call on 26 December 2026. The Lab's **Sarvam products** tab shows the result and the live status. Dubbing is not connected, and the app says so.

**The model never runs anything.** 105B returns a list of edits. The server checks every one against a fixed schema, and a single invalid edit rejects the whole reply. Common commands are understood in the browser and cost no request.

## What we found out about Bulbul

One listener judged 60 recordings from `bulbul:v4-flash`. That is enough to choose takes with, and too few to generalise from.

| Test | Result |
| --- | --- |
| Spoken lines good enough to keep | **20 of 23** |
| Voices imitating a sound, good enough to keep | **8 of 37** |
| Eight sounds, three spellings each | Average **1.8 of 5**, none above 3 |
| Typical wait for a clip under 3 seconds | **312 ms** |
| Typical wait for a clip over 5 seconds | **872 ms** |

Bulbul is a strong actor and a weak sound effect: it tends to say the word instead of becoming the object. Our requests to Sarvam are an emotion setting, a way to ask for a sound rather than a word, and a seed for repeating a good take. Details are in the [beta feedback](docs/beta-feedback.md).

| Every recording, kept or rejected | Voices compared by measurement |
| --- | --- |
| ![The Lab's Findings tab: 87% of spoken lines kept, 22% of imitated sounds kept, one square for each recording](docs/shots/findings.jpg) | ![The Voice DNA tab compares three Bulbul voices by waveform and pitch](docs/shots/voice-dna.jpg) |
| **Findings.** Each square is one real recording. Press a green one with an arrow to hear it. | **Voice DNA.** Pitch and pauses come from the audio. Opinions come only from you. |

## What is new about it

![A person halfway through turning into a red steam engine, above a slider that runs from Person to Train](docs/shots/turn.jpg)

- **The voice is the whole soundtrack.** Most tools add a voice to a scene. Here the scene is made of voices.
- **A voice becomes the thing it names.** Our own engine cuts one recorded voice into steam, wheels and a whistle, or into thousands of raindrops. It can also make thunder, wind, the sea, a horse, a heartbeat and a pressure cooker. One slider goes from the person to the object. It works on your own voice too: the recording stays on the page and is never sent anywhere. In the Studio, any line can turn into its real sound and goes into the exported audio. It adds no sound files, noise generators or oscillators, and a test proves it: give it silence and it returns silence.
- **You direct people, not settings.** "Everyone terrified except the pigeon" changes exactly those people. Locked lines stay locked.
- **Failure is part of the project.** The opening show is about a train that cannot make train noises, because that is what our tests found.

## What you can do in the Studio

![The Studio: cast on the left, the 3D station in the middle, camera and sound settings on the right, and a timeline below](docs/shots/editor.jpg)

| Step | What you get |
| --- | --- |
| **Start** | Upload a page, tell a story, describe a world, paste a script, or open a ready-made scene |
| **Check** | Read and correct the script before spending anything |
| **Voice** | One request per line. Retake a line, compare takes, keep the old one |
| **Direct** | Type or speak in English, Hindi or Hinglish. Move people on the stage and the sound moves too |
| **Polish** | One press levels the voices, adds the room's echo, and sets the camera and film look |
| **Export** | WAV or a small AAC file at online, podcast or broadcast loudness, separate voices, subtitles, or a video reel up to Full HD. The Playground tools export seamless loops and separate voices too, and a voice turning into a sound can be saved as a video to post |

There is also a [Playground](https://vocalverse-iota.vercel.app/playground) with the voice-to-sound slider and a drum machine made only of spoken words. Projects are saved in your browser.

![The Beat Machine: five spoken Hindi words arranged as a drum pattern](docs/shots/beats.jpg)

## Run it yourself

You need [Bun](https://bun.sh) 1.4 or later.

```sh
git clone https://github.com/bhuvanprakash/Vocalverse.git
cd Vocalverse/web
bun install
bun run dev
```

Open http://localhost:3000. Without a key, the recorded show and common directions still work.

For live voices, run `cp ../.env.example .env.local`, then set `SARVAM_API_KEY` and `ENABLE_LIVE=true` in the new file and restart.

## How it is built

Next.js 15, React 19, strict TypeScript, React Three Fiber, Web Audio, Zustand, Zod and IndexedDB.

- **The key stays on the server.** The browser never receives it.
- **Spending is limited.** Paid batches show their size first, repeated lines come from a cache, and each server process has a daily call limit.
- **Uploads are checked** by type, content and size, and are not saved to our server's disk.
- **What you hear is what you export.** Playback and export use the same audio graph.

Read more: [architecture](docs/architecture.md), [audio engine](docs/audio-engine.md), [Sarvam request shapes](docs/sarvam-integrations.md), [deployment](docs/deployment.md).

### Tests

180 unit tests and 54 browser tests pass. They use stand-in replies, so they cost no credits.

```sh
bun run typecheck
bun run test:unit
bun run build && bun run test:e2e
```

<details>
<summary>Recording and approving new takes</summary>

Run these from the main folder. Nothing is spent without `--live`.

```sh
python3 tools/audition.py --subset core
python3 tools/audition.py --subset core --live --budget 6
bun tools/listen.ts          # listen at http://127.0.0.1:3210
python3 tools/approve.py train-2 --notes "clean rhythm"
```

Speakers are in `content/voices.json`. Every take is logged in `content/evaluations.json`, and approved recordings are saved in `web/public/takes/`.

</details>

## What does not work yet

- Sound effects straight from the voice are often unconvincing, as the numbers above show. The voice-to-sound engine is our answer, but it covers only eight sounds. The Lab has a blind listening test for it, and nobody has taken that test yet, so we make no claim about how real it sounds.
- Real handwriting, photos of pages and long PDFs have not been tested with Document AI.
- It has been tested in Chromium only, not in Safari, Firefox or on a physical phone.
- Projects live in one browser. There are no accounts or shared projects.

The full list is in [known limitations](docs/known-limitations.md).
