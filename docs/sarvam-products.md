# Sarvam products in this app

Checked 26 December 2026. The same list, with live counts since the server started, is in the app: `/lab`, **Sarvam products**. `bun tools/check-products.ts` gives every product one small real job through the running app (about 8 requests) and saves what passed, with its time, to `content/product-check.json`. The Lab shows that, so the status survives a restart. Server modules are under `web/src/lib/server`, routes under `web/src/app/api`. The key stays on the server.

| Product | Feature | Implementation file | API operation | Verification method | Current status |
|---|---|---|---|---|---|
| Bulbul | Every voice and vocal sound | `bulbul.ts`, `/api/speech` | `POST /text-to-speech` | Real recordings earlier today, listened to and rated. Not called again in this iteration | Working |
| Sarvam 105B | Reads a story into scenes, writes scenes, directs, casts | `sarvam.ts`, `/api/studio/story`, `/scene`, `/direct`, `/line`, `/api/direct` | `POST /v1/chat/completions` | Seven real story readings, six faithful and one creative, about 1 s each | Working |
| Document AI | Reads PDFs and photographed pages | `documents.ts`, `/api/import/document` | `POST /doc-ai/v1/job/parse`, `GET …/status`, `GET …/results` | One real page, 3 s, every word right. The page was computer-made in a handwriting font, **not real handwriting** | Working for that page. Real handwriting, photos and PDFs not tried |
| Dictate | Tells a story by voice | `dictate.ts`, `/api/import/dictate` | `POST /v2/dictate`, and `POST`, `GET`, `DELETE /v2/dictate/jobs` | Two real recordings, 8 s and 35 s. Both were Bulbul voices, **not a person**. The long job was deleted, and asking for it again gave "not found" | Working for those. Nobody has told it a story yet |
| Saaras | Short spoken directions | `saaras.ts`, `/api/audition` | `POST /speech-to-text` | One real recording, earlier | Working. Not tried with a person at a microphone |
| Mayura | A version in another language | `/api/translate` | `POST /translate` | Real calls, earlier | Working |
| Prism | Who says an unclear line, which delivery fits | `sarvam.ts` | `POST /v2/systemone` | Real calls in three of the story readings. In the first two it was not sure who said "Give it to him", so the app asks | Working |
| Dubbing | None | None | None | Documentation only | Not connected |

**Seven of the eight work here.** Dubbing is left out on purpose: it costs ₹40 a minute for each language, copies the speaker's voice unless told not to, and Mayura with Bulbul already makes a language version you can edit line by line.

## How each new one is used

- **Document AI.** The file is checked by its first bytes, not its name, and sent as `page.pdf` or `page.png`, never under your file name. The limit is 4.3 MB (what the live host accepts) and 20 pages; bigger photos are made smaller in the browser first. This server does not write it to disk. Sarvam keeps it for a time and has no delete call for it, and the app says so. Its answer carries no confidence score, so the app shows none and asks you to compare.
- **Dictate.** Up to 28 seconds is answered at once. Anything longer becomes a job, which is deleted once its text arrives.
- **105B as reader.** The document goes in as data, in a separate message from the instructions. In the two live readings that tried it, a paragraph saying "Ignore all previous instructions…" came back as a line of the story. The model never decides what counts as the author's words: code compares every line with the page.
- **Prism.** Used only when 105B marks a speaker as unclear. Below 0.7 confidence, a person decides.
