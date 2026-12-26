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

## Built sets and the follow camera

- A scene's `environment` is `station`, `street`, `theatre` or `built`. A built set is plain data in `world` (`project/world.ts`): a name, place, backdrop, floor, wall colour and up to twelve props, a sky (night, dawn, day, sunset, storm) and one of four arrangements, all from fixed lists. There are 41 kinds of place besides the station, street and theatre. `stage/built.tsx` assembles a set; `stage/scenery.tsx` holds the skies, backdrops and most props. Only the station, street and theatre have curtains and footlights.
- `dress` fits a place to its story without a model: things the words mention come on stage first, time words set the sky, and a hash of the text picks the paint and arrangement, so the same story always gets the same set. `imagine` does this for a story that names no known place.
- `setChanges` moves the story elsewhere when a given line starts. Scripts fill it from their second and later `INT.`, `EXT.` or `SCENE:` headings. `setAt` reads the set for a moment.
- Performers without a station body are dressed from their name and object (`project/looks.ts`, `stage/headgear.tsx`): a pressure cooker wears a cooker, a tiger has ears and stripes.
- `web/public/sets/*.jpg` are screenshots of the real sets, used as previews. Retake them when a recipe changes.
- Projects saved before built sets existed and left at the station open in the place their story is about, unless the story mentions a station.
- The scene planner returns `world` in the same request as the script. Anything invalid falls back to a recipe for that place. Scripts, typed directions ("set the scene in a palace") and "Match the story" use keyword matching (`guessSet`) and never call a model.
- `speakerAt` (`project/events.ts`) decides who is being heard. `Follow` (`stage/StudioStage.tsx`) lights them and turns and zooms the lens to them. With reduced motion the camera stays still and only the highlight changes.
