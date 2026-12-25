# Deployment Guide (Vercel)

VOCALVERSE ships as a single Next.js App Router app with integrated Route Handlers (`/api/direct`, `/api/speech`, `/api/audition`). No separate FastAPI service is required initially.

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
| `BULBUL_MODEL` | unset | Confirmed preview model ID |
| `BULBUL_SPEAKER` | unset | Confirmed speaker ID |
| `SAARAS_MODEL` | unset | Optional STT model ID |
| `SARVAM_DIRECTOR_MODEL` | unset | Optional Sarvam 105B director model ID |

## Secret Hygiene

Client bundles under `web/src/lib/components/`, `web/src/lib/stage/`, and `web/src/app/page.tsx` never read `process.env.SARVAM_API_KEY`. Run a quick scan before deploying:

```bash
grep -rn "SARVAM_API_KEY" web/.next/static || echo "Clean: no secrets in client bundle"
```
