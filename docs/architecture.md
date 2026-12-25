# Architecture

One Next.js app in `web/`. Scripts, voices and cast live in `content/`. Tests are in `tests/` and `web/e2e/`.

## The path of a direction

1. You type or say "stop the rain after five seconds".
2. `POST /api/studio/direct` asks Prism whether this is a direction at all, and asks 105B for a list of edits, at the same time.
3. The server checks the edits against `ActionSchema`. One invalid edit rejects the whole reply.
4. The browser applies them with `applyActions` (`lib/project/actions.ts`). It works on a copy and checks the project revision, so a direction lands completely or not at all.
5. Lines whose words, emotion or voice changed are marked stale. The old audio keeps playing until the new take arrives. Everyone else is untouched.
6. If Sarvam cannot be reached, `parser.ts` handles common commands offline, and the result says so.

Model output is only ever data. Nothing it returns is executed.

## Where things live (`web/src/lib`)

| Folder | Job |
| --- | --- |
| `project/` | The project schema, edits, director actions, storage, import and export. Pure functions except `store.ts`, `db.ts` and `assets.ts`. |
| `audio/` | `graph.ts` builds the sound. `player.ts` plays it, `render.ts` exports it. `transport.ts` and `conductor.ts` run Platform Zero. |
| `stage/` | The 3D sets and performers. |
| `lab/` | Experiments, listening results and the report. |
| `server/` | The only code that sees the Sarvam key. |

## State

- The **project** is plain JSON, versioned and checked by Zod on every load. `migrateProject` upgrades old files and refuses newer ones.
- **Audio** is stored separately in IndexedDB and referenced by id.
- **Undo** keeps whole projects. They share unchanged parts, so this is cheap.
- Audio nodes, buffers and 3D objects never enter the store. Mouths read sound levels directly each frame, without React.
