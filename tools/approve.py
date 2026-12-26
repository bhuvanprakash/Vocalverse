"""Record a listening verdict on an audition. Approved clips ship in web/public/takes/.

python3 tools/approve.py train-2 --notes "clean rhythm"
python3 tools/approve.py thunder-2 --reject --notes "reads it as a word"
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys

from audition import ROOT, load_log, save_log

MANIFEST = ROOT / "content" / "takes.json"
PUBLIC_TAKES = ROOT / "web" / "public" / "takes"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("id", help="script id, e.g. train-2")
    parser.add_argument("--trial", type=int, default=1)
    parser.add_argument("--reject", action="store_true")
    parser.add_argument("--rating", type=int, choices=range(1, 6))
    parser.add_argument("--notes", default="")
    args = parser.parse_args()

    log = load_log()
    entry = next((e for e in reversed(log) if e["id"] == args.id and e["trial"] == args.trial and e.get("file")), None)
    if not entry:
        print(f"No generated clip for {args.id} trial {args.trial}. Run tools/audition.py first.", file=sys.stderr)
        return 1
    entry["reviewStatus"] = "rejected" if args.reject else "approved"
    entry["notes"] = args.notes
    if args.rating:
        entry["rating"] = args.rating
    if entry["kind"] == "sound":
        # A spelling test. It is judged for the report and never plays in the show.
        save_log(log)
        print(f"rated: {args.id}")
        return 0

    takes = json.loads(MANIFEST.read_text(encoding="utf8"))["approved"]
    takes = [t for t in takes if t["id"] != args.id]
    if not args.reject:
        PUBLIC_TAKES.mkdir(parents=True, exist_ok=True)
        name = f"{args.id}.wav"
        shutil.copy2(ROOT / entry["file"], PUBLIC_TAKES / name)
        takes.append(
            {
                "id": args.id,
                "actor": entry["actor"],
                "kind": entry["kind"],
                "text": entry["text"],
                "role": "default",
                "url": f"/takes/{name}",
                "clipHash": entry["clipHash"],
                "source": "sarvam-bulbul",
                "model": entry["model"],
                "speaker": entry["speaker"],
                "language": entry["language"],
                "processing": "raw",
                "notes": args.notes,
            }
        )
    MANIFEST.write_text(json.dumps({"approved": takes}, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    save_log(log)
    print(f"{entry['reviewStatus']}: {args.id}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
