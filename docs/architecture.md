# Architecture

One Next.js app in `web/`. Scripts, voices and cast live in `content/`. Tests are in `tests/` and `web/e2e/`.

## The path of a direction

1. You type or say "stop the rain after five seconds".
2. `readCommand` reads the direction in the browser first and lists every part it could not read. If nothing is left over, it is applied at once and no request is made.
   Otherwise `POST /api/studio/direct` asks 105B for a list of edits. Prism checks that it is a direction at all, unless it names somebody on stage.
3. The server checks the edits against `ActionSchema`. One invalid edit rejects the whole reply.
4. The browser applies them with `applyActions` (`lib/project/actions.ts`). It works on a copy and checks the project revision, so a direction lands completely or not at all.
5. Lines whose words, emotion or voice changed are marked stale. The old audio keeps playing until the new take arrives. Everyone else is untouched.
6. If Sarvam cannot be reached, `parser.ts` handles common commands offline, and the result says so.

Model output is only ever data. Nothing it returns is executed.

## From paper to performance

Every way in but one ends in the same place. **Upload**, **Tell your story**, **Paste** and the built-in story produce a *source*: paragraphs with ids. A *story* is read from it, by rules (`readAsWritten`) or by 105B (`/api/studio/story`), and becomes a script and then an ordinary project (`storyToProject`). **Describe a world** keeps its own planner, because there is no source text to compare with.

- `checkReading` in `project/story.ts` is the only door for model output. It checks the shape and compares every line with its paragraph. `source`, `adapted` and `added` are worked out there, whatever the model claims. In faithful mode, words that are not on the page are refused once, then dropped, and any paragraph left out comes back as narration.
- Each clip keeps the id of its paragraph. `sourceEdit` uses it to work out which recordings a corrected sentence affects, before anything changes.
- `project/reveal.ts` removes one processing step at a time from a copy of the project. The normal player plays that copy, so what you hear is what the mix does.

## Takes, versions, locks and events

- A clip points to one recording. **Takes** are the list of every recording made for that performance, and are never edited. Accepting a take changes the pointer.
- A **version** is a stored copy of the scene. Recordings are shared between versions, so a version costs only its JSON.
- **Locks** are checked in one place, `studio.edit`. It compares the project before and after a change and puts locked parts back, whoever made the change.
- **Events** are resolved into a plain project by `playable()` before sound is scheduled. The player, the exporter and the reel all use it, so they agree. Circular events are refused.
- **Timing commands** such as "one second earlier" are calculated in `timeline.ts`. No model does arithmetic.

## Where things live (`web/src/lib`)

| Folder | Job |
| --- | --- |
| `project/` | The project schema, edits, director actions, storage, import and export. Pure functions except `store.ts`, `db.ts` and `assets.ts`. |
| `audio/` | `graph.ts` builds the sound. `player.ts` plays it, `render.ts` exports it. `transport.ts` and `conductor.ts` run Platform Zero. |
| `stage/` | The 3D sets and performers. `textures.ts` computes every surface in the browser, `props.tsx` holds the models and merges them to save draw calls, `look.tsx` does wet-floor reflections, contact shading, focus, glow and colour grade, and lowers quality on slow devices. |
| `lab/` | Experiments, listening results and reports. `measure.ts` and `fft.ts` read numbers from the samples, in a worker. `plan.ts` decides exactly what a batch will send. |
| `server/` | The only code that sees the Sarvam key. |

## State

- The **project** is plain JSON, versioned and checked by Zod on every load. `migrateProject` upgrades old files and refuses newer ones.
- **Audio** is stored separately in IndexedDB and referenced by id.
- **Undo** keeps whole projects. They share unchanged parts, so this is cheap.
- Audio nodes, buffers and 3D objects never enter the store. Mouths read sound levels directly each frame, without React.

## The opening

- `TransportMachine` lays every line of the opening and the breakdown end to end, from the real lengths of the recordings, so two voices never overlap. `speaker()` says whose moment it is, 0.8 s before they start.
- `stage/speakers.tsx` holds what speaks before the reveal and where the camera stands for each (`SHOTS`). The loudness of the voice moves the thing: the smokebox door, the kettle lid, the beak, the horns, the cloud, the newspaper. People stay hidden until **Reveal the cast**.
- After the reveal, `ShowConductor.perform` gives everybody their own rhythm but one floor: whoever has waited longest speaks next.
- The whole script uses recordings a person approved, so it plays without live voices. Two lines reuse Night Shift recordings.

## Built sets and the follow camera

- A scene's `environment` is `station`, `street`, `theatre` or `built`. A built set is plain data in `world` (`project/world.ts`): a name, place, backdrop, floor, wall colour and up to twelve props, a sky (night, dawn, day, sunset, storm) and one of four arrangements, all from fixed lists. It also has weather in the air, small things lying about, an age from new to ruined, a light, and colours for single props; each has a default, so older projects still open. There are 41 kinds of place besides the station, street and theatre. `stage/built.tsx` assembles a set; `stage/scenery.tsx` holds the backdrops and most props, `stage/nature.tsx` the sky, sea, land, trees and weather, `stage/rooms.tsx` interiors and city, `stage/small.tsx` the small things, and `stage/paint.ts` computes the surfaces. Only the station, street and theatre have curtains and footlights.
- `dress` fits a place to its story without a model: things the words mention come on stage first, time words set the sky, and a hash of the text picks the paint and arrangement, so the same story always gets the same set. `imagine` does this for a story that names no known place.
- `readScene` picks out what a text says about a set: hour, weather, light, age, wall and floor, props, their colours, and what is said to be missing ("no chairs"). `honour` puts that over any set, including one the model made, so the person's own words win. `noticed` lists it in the studio while they type. All of it is keyword rules in English, with some Hindi; it does not understand a sentence.
- `setChanges` moves the story elsewhere when a given line starts. Scripts fill it from their second and later `INT.`, `EXT.` or `SCENE:` headings. `setAt` reads the set for a moment.
- Performers without a station body are dressed from their name and object (`project/looks.ts`, `stage/headgear.tsx`): a pressure cooker wears a cooker, a tiger has ears and stripes.
- `web/public/sets/*.jpg` are screenshots of the real sets, used as previews. Retake them when a recipe changes.
- Projects saved before built sets existed and left at the station open in the place their story is about, unless the story mentions a station.
- The scene planner returns `world` in the same request as the script. Anything invalid falls back to a recipe for that place, and a place that is indoors keeps an indoor backdrop. Scripts, typed directions ("set the scene in a palace") and "Match the story" use keyword matching (`guessSet`) and never call a model.
- `focusAt` (`project/events.ts`) decides who the camera is on: whoever is speaking, or whoever starts within 0.75 seconds, so it arrives in time. `Follow` (`stage/StudioStage.tsx`) lights them, picks a side where nobody else (and no locomotive) stands in the way, travels there and comes back at the end. Dragging the view hands it to the user until the next play. With reduced motion the camera stays still and only the highlight changes.
- `stage/living.tsx` holds the studio's cast as things: about 30 have a model of their own, animals share one body with their own ears and nose, people are their hat on a stand, and a name that means nothing to us is a microphone. Everything that moves is driven by the measured loudness of that voice. One lamp serves whoever is speaking.
- `stage/curtain.ts` says how far each person has come out. **Reveal the cast** opens it; opening a project closes it. The people are built and drawn once, too small to see, soon after the stage loads. Doing that at the reveal froze the page for 0.9 seconds on an M4; now the worst frame is 20 ms.

## Changing the scene by typing

`director/scene.ts` holds the scene (guests, weather, sky, place, paint) as data and reads commands offline. What it cannot read goes to `/api/direct`. Sarvam's answer is a choice from lists (`PlanSchema`), checked on the server and again in the browser; no geometry or code is ever taken from the model. `stage/guests.tsx` moves the guests, `stage/planned.tsx` builds the plans, `stage/built.tsx` supplies the 41 places and the moon. Undo, share links, export and "Edit in Studio" all carry the scene. In the Studio a guest without a ready studio model appears as a microphone.

Lamps in scenery and guests that come and go stay unlit (`Unlit`), and `Steady` keeps the number of lights constant. One light more or less makes every material compile again, which froze the page for 8 seconds.

## The country round the station

`stage/country.tsx` builds the world Platform Zero stands in: rolling fields and hills to the horizon on every side, a town, a village, a temple, a road, a footbridge, and two lines of track that run out of sight. The theatre curtain frames the closed set and flies away in the reveal; after that the camera can go all the way round. Open places get the same freedom by using their own scenery a second time behind the camera (`Behind`). Rooms, the cave, the reef and the spaceship are only built on one side, so there the camera keeps to the front.

It is all still grown in the browser, with nothing downloaded. To keep it fast, the scenery is on its own layer (puddles do not reflect it), casts no shadows from far away, is never measured again once placed (`Settled`), uses simpler edges (`Coarse`), and is planted in quarters so that what is behind the camera is not drawn. Tall things stand nearer than 8 or further than 29 units, because the camera travels in between.

`stage/carriage.tsx` is the passenger coach. The coaches stay coupled to the back half of the engine every frame, so when it opens and its driver stands up out of it the whole train moves back with it. Rain and snow fill a block of air that travels with the camera and wraps round at its edges, moved by the graphics card, so the weather has no border.

Two sums keep loading short. Every box with worn edges comes from one formula with exact normals (`wornBox`), which needs a quarter of the triangles for the same shading. And before the first picture `look.tsx` asks for all shaders at once with `compileAsync`, so the page is not held up while they are built one by one.

## Weather that moves

React Three Fiber copies the `uniforms` prop, so a clock changed on the original object never reaches the shader and the rain hangs still. `sharing` in `stage/props.tsx` hands the shader the object itself. Every `shaderMaterial` with a clock uses it, and `tests/scenes.test.ts` fails if one does not.

## How a template is staged

A performer has a height (`up`), a facing (`turn`) and a size (`size`), and a set has a `centre`: the thing the story is about. A line can carry its own delivery, a walk (`moveTo`, which lasts until they walk again) and a change of sky. On stage everyone turns to whoever is talking. A scene with no voices still plays, silently, as a read-through with captions. All of it is optional, so older projects open unchanged.
