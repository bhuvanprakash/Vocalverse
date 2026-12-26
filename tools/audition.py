"""Local Sarvam Bulbul audition CLI.

Dry run by default. Never calls any external API unless --live is passed with
SARVAM_API_KEY, BULBUL_MODEL, and ENABLE_LIVE=true set in environment.
Saves provenance, full request hashes, retries, latency, and review status in
private/auditions-log.json and caches clips under .cache/auditions/.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request
import io
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
CACHE_DIR = ROOT / ".cache" / "auditions"
LOG_PATH = ROOT / "private" / "auditions-log.json"

CORE_TRAIN_RAIN = ["train-1", "train-2", "train-3", "rain-1", "rain-2", "rain-3"]
CHEERFUL_TRAIN = {
    "id": "train-cheerful",
    "actor": "train",
    "text": "छुक-छुक! सब बढ़िया है, चलो चलो!",
    "kind": "foley",
}


def load_scripts(subset: str) -> list[dict]:
    auditions = json.loads((CONTENT / "auditions.json").read_text(encoding="utf8"))
    scene = json.loads((CONTENT / "platform-zero.json").read_text(encoding="utf8"))
    strike = [
        {"id": f"strike-{i}-{row['actor']}", "actor": row["actor"], "text": row.get("speak") or row["text"], "kind": "dialogue"}
        for i, row in enumerate(scene["strike"])
    ]
    miscast = [
        {"id": f"miscast-{i}-{row['actor']}", "actor": row["actor"], "text": row.get("speak") or row["text"], "kind": "miscast", "role": row["role"]}
        for i, row in enumerate(scene["miscast"])
    ]
    if subset == "core":
        return [t for t in auditions if t["id"] in CORE_TRAIN_RAIN]
    if subset == "all":
        return auditions + [CHEERFUL_TRAIN] + strike + miscast
    if subset == "show":
        return [t for t in auditions if t["id"].endswith("-2")] + strike + miscast
    if subset == "strike":
        return strike + miscast
    return [t for t in auditions if t["actor"] == subset or t["id"] == subset]


def payload_for(item: dict, model: str) -> dict:
    """Same request the app sends, so auditions match what listeners hear."""
    voices = json.loads((CONTENT / "voices.json").read_text(encoding="utf8"))
    family = "bulbul:v3" if model.startswith("bulbul:v3") else "bulbul:v4"
    text = item.get("speak") or item["text"]
    hindi = any("\u0900" <= ch <= "\u097f" for ch in text)
    return {"text": text, "language_code": "hi-IN" if hindi else "en-IN", "model": model, **voices[family][item["actor"]]}


def load_env() -> None:
    for path in (ROOT / ".env", ROOT / "web" / ".env.local"):
        if path.exists():
            for line in path.read_text(encoding="utf8").splitlines():
                key, sep, value = line.strip().partition("=")
                if sep and value and not key.startswith("#"):
                    os.environ.setdefault(key, value.strip().strip("\"'"))


def publish_evaluations(log: list[dict]) -> None:
    """Shareable subset for /research: no audio, no paths."""
    keys = ["id", "actor", "kind", "model", "speaker", "language", "trial", "latencyMs", "durationSec", "reviewStatus", "rating", "text", "error", "notes"]
    rows = [{k: e.get(k, "" if k == "notes" else None) for k in keys} for e in log]
    (CONTENT / "evaluations.json").write_text(json.dumps(rows, indent=2, ensure_ascii=False) + "\n", encoding="utf8")


def request_hash(payload: dict) -> str:
    canonical = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf8")
    return hashlib.sha256(canonical).hexdigest()[:16]


def load_log() -> list[dict]:
    if LOG_PATH.exists():
        return json.loads(LOG_PATH.read_text(encoding="utf8"))
    return []


def save_log(entries: list[dict]) -> None:
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    LOG_PATH.write_text(json.dumps(entries, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    publish_evaluations(entries)


def call_bulbul(base_url: str, api_key: str, payload: dict, timeout: float = 30.0) -> tuple[bytes, float]:
    url = base_url.rstrip("/") + "/text-to-speech"
    data = json.dumps(payload).encode("utf8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Content-Type": "application/json",
            "api-subscription-key": api_key,
        },
        method="POST",
    )
    start = time.monotonic()
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = json.loads(resp.read().decode("utf8"))
    elapsed_ms = round((time.monotonic() - start) * 1000, 1)
    audios = body.get("audios") or []
    if not audios:
        raise ValueError("Response missing audios array")
    return base64.b64decode(audios[0]), elapsed_ms


def main() -> int:
    load_env()
    parser = argparse.ArgumentParser(description="VOCALVERSE local audition CLI (dry run default)")
    parser.add_argument("--subset", default="core", help="core (3 train + 3 rain), show (22 lines Platform Zero plays), all, strike, actor id, or script id")
    parser.add_argument("--live", action="store_true", help="Actually call Sarvam API (requires ENABLE_LIVE=true & key)")
    parser.add_argument("--budget", type=int, default=6, help="Max live requests allowed in this run")
    parser.add_argument("--repeat", type=int, default=1, help="Repeat trials per script for variability")
    parser.add_argument("--model", default=os.environ.get("BULBUL_MODEL") or "bulbul:v4-flash")
    args = parser.parse_args()

    scripts = load_scripts(args.subset)
    if not scripts:
        print(f"No scripts matched subset={args.subset!r}", file=sys.stderr)
        return 1

    print(f"Loaded {len(scripts)} script(s) for subset={args.subset!r} (live={args.live}, budget={args.budget}, repeat={args.repeat})")

    if not args.live:
        for item in scripts:
            payload = payload_for(item, args.model)
            h = request_hash(payload)
            print(f"[DRY-RUN] {item['id']:16s} actor={item['actor']:10s} kind={item['kind']:8s} hash={h} voice={payload['speaker']} text={payload['text']!r}")
        print("Dry run complete. No API calls made.")
        return 0

    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    enable_live = os.environ.get("ENABLE_LIVE", "false").lower() == "true"
    base_url = os.environ.get("SARVAM_BASE_URL", "https://api.sarvam.ai")
    if not enable_live or not api_key or not args.model:
        print("BLOCKED: --live requires ENABLE_LIVE=true, SARVAM_API_KEY, and BULBUL_MODEL in environment.", file=sys.stderr)
        return 2

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    log = load_log()
    spent = 0

    for item in scripts:
        for trial in range(1, args.repeat + 1):
            payload = payload_for(item, args.model)
            h = request_hash({**payload, "trial": trial})
            out_file = CACHE_DIR / f"{item['id']}__{h}.wav"
            if out_file.exists():
                print(f"[CACHE] {item['id']} hash={h} -> {out_file.relative_to(ROOT)}")
                continue
            if spent >= args.budget:
                print(f"[BUDGET] Stopped at budget={args.budget}.", file=sys.stderr)
                save_log(log)
                return 0
            spent += 1
            entry = {
                "id": item["id"],
                "actor": item["actor"],
                "kind": item["kind"],
                "text": payload["text"],
                "model": args.model,
                "speaker": payload["speaker"],
                "language": payload["language_code"],
                "trial": trial,
                "hash": h,
                "reviewStatus": "pending",
                "retries": 0,
                "latencyMs": None,
                "clipHash": None,
                "durationSec": None,
                "notes": "",
                "error": None,
                "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
            try:
                audio_bytes, latency = call_bulbul(base_url, api_key, payload)
                out_file.write_bytes(audio_bytes)
                entry["latencyMs"] = latency
                entry["clipHash"] = hashlib.sha256(audio_bytes).hexdigest()[:16]
                with wave.open(io.BytesIO(audio_bytes)) as wav:
                    entry["durationSec"] = round(wav.getnframes() / wav.getframerate(), 2)
                entry["file"] = str(out_file.relative_to(ROOT))
                print(f"[OK] {item['id']} trial={trial} latency={latency}ms hash={entry['clipHash']}")
            except (urllib.error.HTTPError, urllib.error.URLError, ValueError, wave.Error, EOFError) as exc:
                entry["error"] = str(exc)
                entry["reviewStatus"] = "failed"
                print(f"[FAIL] {item['id']} trial={trial}: {exc}", file=sys.stderr)
            log.append(entry)
            save_log(log)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
