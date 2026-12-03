"""Validate the source data and build the offline-friendly catalog."""

import argparse
import json
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "src"
OUTPUT = ROOT / "docs" / "index.html"
CATALOG_PATH = ROOT / "data" / "opportunities.json"
GITHUB_FEED = "https://raw.githubusercontent.com/ReachableX/opportunity-radar/main/data/opportunities.json"
KINDS = {"event", "program", "market"}
MODES = {"contest", "performance", "contract", "employment"}
REWARDS = {"cash", "mixed", "variable"}
EVIDENCE = {"official", "crosschecked", "public"}
TEXT_FIELDS = (
    "id", "title", "platform", "kind", "skill", "mode", "rewardType", "reward",
    "format", "eligibility", "action", "url", "note", "evidence",
)


def validate(data):
    date.fromisoformat(data["checkedOn"])
    if not isinstance(data["entries"], list) or not data["entries"]:
        raise ValueError("entries must be a nonempty list")
    seen = set()
    for entry in data["entries"]:
        if any(not isinstance(entry.get(key), str) or not entry[key].strip() for key in TEXT_FIELDS):
            raise ValueError(f"Missing text field in {entry.get('id', 'unknown entry')}")
        entry_id = entry["id"]
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", entry_id) or entry_id in seen:
            raise ValueError(f"Invalid or duplicate ID: {entry_id}")
        seen.add(entry_id)
        if (entry["kind"] not in KINDS or entry["mode"] not in MODES
                or entry["rewardType"] not in REWARDS or entry["evidence"] not in EVIDENCE):
            raise ValueError(f"Unrecognized classification in {entry_id}")
        urls = [entry["url"]]
        if "secondary" in entry:
            urls.append(entry["secondary"])
        for url in urls:
            parsed = urlparse(url)
            if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
                raise ValueError(f"Expected a public HTTPS link in {entry_id}: {url}")
        start = entry.get("startsAt")
        deadline = entry["deadline"]
        if start:
            if entry["kind"] != "event" or not entry.get("startLabel"):
                raise ValueError(f"Missing event start label: {entry_id}")
            if len(start) == 10:
                date.fromisoformat(start)
            elif datetime.fromisoformat(start).utcoffset() != timedelta(hours=8):
                raise ValueError(f"Timed starts must use Beijing time: {entry_id}")
            if deadline and (start[:10] > deadline[:10] or
                    (len(start) > 10 and len(deadline) > 10 and datetime.fromisoformat(start) > datetime.fromisoformat(deadline))):
                raise ValueError(f"Start after deadline: {entry_id}")
        if deadline is None:
            continue
        if entry["kind"] != "event" or not entry["deadlineLabel"]:
            raise ValueError(f"Dated entries need an event deadline label: {entry_id}")
        if len(deadline) == 10:
            date.fromisoformat(deadline)
        elif datetime.fromisoformat(deadline).utcoffset() != timedelta(hours=8):
            raise ValueError(f"Timed deadlines must use Beijing time: {entry_id}")


def build(data, feed_url):
    validate(data)
    values = {
        "FEED": feed_url,
        "CSS": (SOURCE / "style.css").read_text(encoding="utf-8"),
        "JS": (SOURCE / "app.js").read_text(encoding="utf-8"),
        "DATA": json.dumps(data, ensure_ascii=False).replace("<", r"\u003c"),
    }
    template = (SOURCE / "index.html").read_text(encoding="utf-8")
    return re.sub(r"/\* BUILD:(CSS|DATA|JS|FEED) \*/", lambda match: values[match[1]], template)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Check that the tracked build is current.")
    mode.add_argument("--cloudflare", action="store_true", help="Build a self-contained Workers asset directory.")
    args = parser.parse_args()
    catalog = CATALOG_PATH.read_bytes()
    rendered = build(json.loads(catalog), "/data/opportunities.json" if args.cloudflare else GITHUB_FEED)
    if args.cloudflare:
        destination = ROOT / "dist"
        (destination / "data").mkdir(parents=True, exist_ok=True)
        (destination / "index.html").write_text(rendered, encoding="utf-8", newline="\n")
        (destination / "data" / "opportunities.json").write_bytes(catalog)
        print("Built Cloudflare assets in dist/.")
        return
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != rendered:
            parser.exit(1, "docs/index.html is stale. Run python build.py.\n")
        print("Catalog data and generated page verified.")
        return
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(rendered, encoding="utf-8", newline="\n")
    print("Built docs/index.html.")


if __name__ == "__main__":
    main()
