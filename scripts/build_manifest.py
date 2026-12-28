#!/usr/bin/env python3
"""Rebuild the manifests the app reads (static hosting cannot list folders):

  manifests/questions-manifest.json   every valid question file under ./questions (recursive), newest first
  manifests/iread-manifest.json       every interactive-reading file under ./iread (recursive)
  manifests/litype-manifest.json      every listen-and-typing file under ./litype (recursive)
  manifests/files-manifest.json       every file under ./files (recursive), with its size in bytes

Uses only the Python standard library (3.8+).
"""
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUESTIONS_DIR = ROOT / "questions"
FILES_DIR = ROOT / "files"
IREAD_DIR = ROOT / "idata"
LITYPE_DIR = ROOT / "litype"
OUT_QUESTIONS = ROOT / "manifests" / "questions-manifest.json"
OUT_FILES = ROOT / "manifests" / "files-manifest.json"
OUT_IREAD = ROOT / "manifests" / "iread-manifest.json"
OUT_LITYPE = ROOT / "manifests" / "litype-manifest.json"


def write(path: Path, entries: list, label: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"files": entries}, indent=2) + "\n", encoding="utf-8")
    print(f"Indexed {len(entries)} {label} -> {path.relative_to(ROOT).as_posix()}")


def created_at(data: dict):
    """meta.created (e.g. "2026-11-19") as a timestamp, or None."""
    try:
        return datetime.fromisoformat(str(data["meta"].get("created"))).timestamp()
    except (KeyError, TypeError, ValueError, AttributeError):
        return None


def check_sounds(data: dict, rel: str) -> None:
    """Warn when meta.soundpath + data.sound points at a file that is not in the repository."""
    base = data["meta"].get("soundpath")
    if not isinstance(base, str) or not base.strip() or base.strip().lower().startswith(("http:", "https:")):
        return
    for q in data["questions"]:
        name = (q.get("data") or {}).get("sound") if isinstance(q, dict) else None
        if isinstance(name, str) and name.strip() and not (ROOT / base.strip().lstrip("/") / name.strip().lstrip("./")).is_file():
            print(f"warning: missing sound file {base.strip()}{name.strip()} (used in {rel}, question {q.get('id')})", file=sys.stderr)


def build_questions() -> None:
    found = []  # (timestamp or None, path)
    for path in sorted(QUESTIONS_DIR.rglob("*")):
        if not path.is_file() or path.suffix.lower() != ".json":
            continue
        rel = path.relative_to(ROOT).as_posix()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as err:
            print(f"skip (invalid JSON): {rel} - {err}", file=sys.stderr)
            continue
        if isinstance(data, dict) and "meta" in data and isinstance(data.get("questions"), list):
            found.append((created_at(data), rel))
            check_sounds(data, rel)
        else:
            print(f"skip (not a question file): {rel}", file=sys.stderr)
    # Newest first (by meta.created, undated files last): the app treats the first entries as the newest tests.
    found.sort(key=lambda item: (item[0] is None, -(item[0] or 0), item[1]))
    write(OUT_QUESTIONS, [rel for _, rel in found], "test file(s)")


def trim_keys(value):
    """The app ignores stray spaces around keys and text, so check files the same way."""
    if isinstance(value, dict):
        return {str(k).strip(): trim_keys(v) for k, v in value.items()}
    if isinstance(value, list):
        return [trim_keys(v) for v in value]
    return value.strip() if isinstance(value, str) else value


def build_iread() -> None:
    files = []
    if IREAD_DIR.is_dir():
        for path in sorted(IREAD_DIR.rglob("*.json")):
            rel = path.relative_to(ROOT).as_posix()
            try:
                data = trim_keys(json.loads(path.read_text(encoding="utf-8")))
            except (OSError, ValueError) as err:
                print(f"skip (invalid JSON): {rel} - {err}", file=sys.stderr)
                continue
            if not (isinstance(data, dict) and isinstance(data.get("items"), list)):
                print(f"skip (no \"items\" list): {rel}", file=sys.stderr)
                continue
            files.append(rel)
            base = str(data.get("soundpath") or "").strip()
            for item in data["items"]:  # warn about audio files that are not in the repository
                audio = str(item.get("audio") or item.get("sound") or "").strip() if isinstance(item, dict) else ""
                if base and audio and not base.lower().startswith(("http:", "https:")) and not (ROOT / base.lstrip("/") / audio.lstrip("./")).is_file():
                    print(f"warning: missing audio file {base}{audio} (used in {rel}, item {item.get('id')})", file=sys.stderr)  # pyright: ignore[reportAttributeAccessIssue]
    write(OUT_IREAD, files, "interactive reading file(s)")


def build_litype() -> None:
    files = []
    if LITYPE_DIR.is_dir():
        for path in sorted(LITYPE_DIR.rglob("*.json")):
            rel = path.relative_to(ROOT).as_posix()
            try:
                data = trim_keys(json.loads(path.read_text(encoding="utf-8")))
            except (OSError, ValueError) as err:
                print(f"skip (invalid JSON): {rel} - {err}", file=sys.stderr)
                continue
            if not (isinstance(data, dict) and isinstance(data.get("sections"), list)):
                print(f"skip (no \"sections\" list): {rel}", file=sys.stderr)
                continue
            files.append(rel)
            meta = data.get("meta") if isinstance(data.get("meta"), dict) else {}
            base = str(meta.get("soundpath") or "").strip() # pyright: ignore[reportOptionalMemberAccess]
            for section in data["sections"]:
                for item in (section.get("items") or []) if isinstance(section, dict) else []:
                    raw = item.get("sound") if isinstance(item, dict) else None
                    if isinstance(raw, dict):  # { "file": "a.mp3", "voice": "female1" }
                        raw = raw.get("file") or raw.get("path")
                    sound = str(raw or "").strip()
                    if base and sound and not base.lower().startswith(("http:", "https:")) and not (ROOT / base.lstrip("/") / sound.lstrip("./")).is_file():
                        print(f"warning: missing sound file {base}{sound} (used in {rel}, item {item.get('id')}); the sentence is read aloud instead", file=sys.stderr)
    write(OUT_LITYPE, files, "listen-and-typing file(s)")


def build_files() -> None:
    entries = []
    if FILES_DIR.is_dir():
        for path in sorted(FILES_DIR.rglob("*")):
            parts = path.relative_to(FILES_DIR).parts
            if not path.is_file() or any(p.startswith(".") for p in parts):  # skip dotfiles such as .gitkeep
                continue
            entries.append({"path": path.relative_to(ROOT).as_posix(), "size": path.stat().st_size})
    write(OUT_FILES, entries, "teaching file(s)")


def main() -> int:
    build_questions()
    build_iread()
    build_litype()
    build_files()
    return 0


if __name__ == "__main__":
    sys.exit(main())
