# Deployment Guide (Vercel)

VOCALVERSE ships as a single Next.js App Router app with integrated Route Handlers under `/api`.

## Vercel Settings

- **Framework Preset:** Next.js
- **Root Directory:** `web`
- **Build Command:** `bun run build`
- **Install Command:** `bun install`
- **Package manager:** Bun (`web/bun.lock`)

## Environment Variables (Server-Only)

| Variable | Default | Notes |
|---|---|---|
| `ENABLE_LIVE` | `false` | Keep `false` on public demos to prevent accidental credit spend |
| `ENABLE_AUDITION_ROUTE` | `false` | Always `false` in production; run `tools/audition.py` locally |
| `SARVAM_API_KEY` | unset | Never expose with `NEXT_PUBLIC_` |
| `BULBUL_MODEL` | `bulbul:v4-flash` | Voices per actor are in `content/voices.json` |
| `SAARAS_MODEL` | `saaras:v4` | Speech direction |
| `SARVAM_DIRECTOR_MODEL` | `sarvam-105b-conversations` | Free-text direction |
| `SARVAM_MAX_CALLS_PER_DAY` | `400` | Counted per server process, so it is a brake and not a guarantee. Set a spending limit with Sarvam too |

## Secret Hygiene

Client bundles under `web/src/lib/components/`, `web/src/lib/stage/`, and `web/src/app/page.tsx` never read `process.env.SARVAM_API_KEY`. Run a quick scan before deploying:

```bash
grep -rn "SARVAM_API_KEY" web/.next/static || echo "Clean: no secrets in client bundle"
```

## Before a live public demo

With `ENABLE_LIVE=true`, anyone with the URL can spend your credits. Rate limits are per process and per address. Either keep it off and ship approved clips from `content/takes.json`, or put the deployment behind Vercel password protection.

The generated-voice cache lives on disk (`web/.cache/bulbul`). On Vercel that disk is not kept, so repeat visitors pay again. Approved clips avoid this.
