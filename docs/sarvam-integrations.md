# Sarvam integrations

Every call goes through `web/src/lib/server/sarvam.ts`: timeout, one retry for rate limits and server errors, a daily call budget, and readable errors. Keys and message bodies are not logged.

| Product | Endpoint | Our route | Checked against the live API |
| --- | --- | --- | --- |
| Bulbul | `/text-to-speech` | `/api/speech` | Yes, `bulbul:v4-flash` |
| 105B | chat completions, JSON mode | `/api/direct`, `/api/studio/direct`, `/api/studio/scene`, `/api/studio/line` | Yes |
| Prism | `/v2/systemone` | inside the Studio routes | Yes |
| Document AI | `/doc-ai/v1/job/parse`, then `/status` and `/results` | `/api/import/document` | Yes, one computer-made page |
| Dictate | `/v2/dictate`, `/v2/dictate/jobs` | `/api/import/dictate` | Yes, two Bulbul recordings |
| Saaras | speech to text | `/api/audition` | Yes, with one Bulbul recording |
| Mayura | `/translate` | `/api/translate` | Yes |

## Notes

- **Bulbul has no emotion setting.** We translate emotions into pace, pitch, loudness and temperature (`DELIVERY` in `project/cast.ts`). It is an approximation.
- **Voices differ between v3 and v4.** `content/voice-library.json` lists them, and the server refuses a voice the model does not have.
- **Prism's request shape** is `{model, state, questions: {id: {type: "choice", instructions, criteria: {option: description}}}}`. A confident "not a direction" stops the request. An unsure answer never does.
- **Identical voice requests are cached** on disk, and two at once share one call.

## Spending

| Action | Requests |
| --- | --- |
| First Platform Zero visit with live voices | about 19 Bulbul, plus a few miscast lines |
| Direction | 1 of 105B, 1 of Prism |
| New scene | 1 of 105B, 1 of Prism, then 1 Bulbul per line when you press Voice |
| Reading a document | 1 of Document AI, ₹0.50 a page |
| Telling a story | 1 of Dictate, ₹0.50 a minute |
| Reading a story into scenes | 1 of 105B for about every 3,000 characters, and 1 of Prism if a speaker is unclear. "Read it as written" uses none |
| Lab batch | the number on the button, after you tick the box. At most 40 |
