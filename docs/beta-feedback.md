# Sarvam Beta Feedback Report (Honest Template)

> **Status:** No live Sarvam beta API calls were executed in this workspace because `SARVAM_API_KEY`, `BULBUL_MODEL`, `SAARAS_MODEL`, and `SARVAM_DIRECTOR_MODEL` are unset. No outputs or latency benchmarks are fabricated here.

## How to Populate After Obtaining Credentials

1. Run `python3 tools/audition.py --subset core --live --budget 6`
2. Run `python3 tools/audition.py --subset all --live --budget 40 --repeat 2`
3. Inspect `private/auditions-log.json` for exact latency, retries, hashes, and failures.
4. Record raw model quality separately from Web Audio DSP filter adjustments (`processed: true`).

## Tracking Table

| Script ID | Actor | Language | Model / Speaker | Repeated Syllable Stability | Latency (ms) | Raw Rating | Failure / Fix Notes |
|---|---|---|---|---|---|---|---|
| `train-1` | train | en-IN | pending | pending | pending | pending | pending |
| `train-2` | train | hi-IN | pending | pending | pending | pending | pending |
| `rain-1` | rain | en-IN | pending | pending | pending | pending | pending |
| `rain-2` | rain | hi-IN | pending | pending | pending | pending | pending |
