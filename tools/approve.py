"""Approve a local audition take for distribution in web/public/takes/."""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "content" / "takes.json"
PUBLIC_TAKES = ROOT / "web" / "public" / "takes"


def main() -> int:
    parser = argparse.ArgumentParser(description="Copy an approved clip into web/public/takes/ and update content/takes.json")
    parser.add_argument("--id", required=True, help="Stable cue/script id (e.g. train-1)")
    parser.add_argument("--actor", required=True, help="Actor id (e.g. train)")
    parser.add_argument("--src", required=True, help="Source audio file path")
    parser.add_argument("--kind", default="foley", choices=["foley", "speech", "dialogue", "miscast"])
    parser.add_argument("--role", default="default")
    parser.add_argument("--source", default="sarvam-bulbul", choices=["sarvam-bulbul", "local-human-import"])
    parser.add_argument("--model", default="")
    parser.add_argument("--speaker", default="")
    parser.add_argument("--language", default="en-IN")
    parser.add_argument("--notes", default="")
    args = parser.parse_args()

    src = Path(args.src).expanduser().resolve()
    if not src.exists():
        print(f"Source file not found: {src}", file=sys.stderr)
        return 1

    PUBLIC_TAKES.mkdir(parents=True, exist_ok=True)
    ext = src.suffix.lower() or ".wav"
    dest_name = f"{args.actor}__{args.id}{ext}"
    dest = PUBLIC_TAKES / dest_name
    shutil.copy2(src, dest)
    clip_hash = hashlib.sha256(dest.read_bytes()).hexdigest()[:16]

    manifest = json.loads(MANIFEST.read_text(encoding="utf8")) if MANIFEST.exists() else {"approved": []}
    manifest["approved"] = [e for e in manifest["approved"] if e["id"] != args.id]
    manifest["approved"].append(
        {
            "id": args.id,
            "actor": args.actor,
            "kind": args.kind,
            "role": args.role,
            "url": f"/takes/{dest_name}",
            "clipHash": clip_hash,
            "source": args.source,
            "model": args.model,
            "speaker": args.speaker,
            "language": args.language,
            "processing": "raw",
            "notes": args.notes,
        }
    )
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    print(f"Approved {args.id} -> web/public/takes/{dest_name} (hash={clip_hash}, source={args.source})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
