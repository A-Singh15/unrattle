"""Inventory the pinned GitHub tarball using only Python 3.9+.

Run python3 scripts/analyze-source.py /path/to/rattle.tar.gz from the repository.
No network, filesystem extraction, link traversal or execution of archive code.
"""

import argparse
import hashlib
import json
from pathlib import Path
import re
import tarfile
from urllib.parse import quote

COMMIT = "3237c1496bb7566637d2bacf51c67d8c984d4e56"
REPO = "https://github.com/anthropics/rattle"
ARCHIVE = f"https://codeload.github.com/anthropics/rattle/tar.gz/{COMMIT}"
PREFIX = f"rattle-{COMMIT}/"
OUTPUT = Path(__file__).resolve().parents[1] / "packages/knowledge-base/source-stats.json"

# A lexical pass over bytes. Include named, starred and multiline clauses.
# Skip // to end of line. This deliberately avoids pretending to parse macros.
TOKENS = re.compile(
    rb"//[^\n]*|"
    rb"\b(?P<clause>requires|ensures)\b\s*\*?\s*(?:[A-Za-z_]\w*\s*)?\{|"
    rb"#\s*\[\s*(?P<attribute>test|total)\s*\]|"
    rb"\b(?P<macro>prove)\s*!"
)


def counters(path):
    return {
        "path": path, "source": f"{REPO}/tree/{COMMIT}" + ("/" + quote(path) if path else ""),
        "files": 0, "bytes": 0, "symlinks": 0,
        "rtFiles": 0, "rtBytes": 0, "rtLines": 0,
        "anttFiles": 0, "anttBytes": 0, "anttLines": 0,
        "requires": 0, "ensures": 0, "test": 0, "prove": 0, "total": 0,
    }


def inspect(archive):
    digest = hashlib.sha256()
    with archive.open("rb") as compressed:
        for chunk in iter(lambda: compressed.read(1024 * 1024), b""):
            digest.update(chunk)
    totals = counters("")
    top, folders, samples = {}, {}, {}
    with tarfile.open(archive, mode="r|gz", bufsize=16 * 1024) as stream:
        for entry in stream:
            # Older tarfile versions otherwise cache every member, even while streaming.
            stream.members.clear()
            if entry.isdir():
                continue
            if not entry.name.startswith(PREFIX):
                raise ValueError("Expected the GitHub archive from " + ARCHIVE)
            path = entry.name[len(PREFIX):]
            parts = path.split("/")
            if any(part in ("", ".", "..") for part in parts):
                raise ValueError("Invalid archive path")
            group = parts[0] if len(parts) > 1 else "(root)"
            if group not in top:
                top[group] = counters(group if len(parts) > 1 else "")
            groups = [totals, top[group]]
            if group == "rattle":
                folder = parts[1] if len(parts) > 2 else "(root)"
                if folder not in folders:
                    folders[folder] = counters("rattle/" + folder if len(parts) > 2 else "rattle")
                groups.append(folders[folder])
            if entry.issym():
                for row in groups:
                    row["symlinks"] += 1
                continue
            if not entry.isfile():
                raise ValueError("Unexpected archive member type at " + path)
            for row in groups:
                row["files"] += 1
                row["bytes"] += entry.size
            if not path.endswith((".rt", ".antt")):
                continue
            # The largest .rt/.antt member in this revision is under 3 MiB.
            if entry.size > 8 * 1024 * 1024:
                raise ValueError("Unexpectedly large source file at " + path)
            ext = path.rsplit(".", 1)[-1]
            with stream.extractfile(entry) as file:
                data = file.read()
            lines = data.count(b"\n") + int(bool(data) and not data.endswith(b"\n"))
            for row in groups:
                row[ext + "Files"] += 1
                row[ext + "Bytes"] += entry.size
                row[ext + "Lines"] += lines
            if ext == "rt":
                for match in TOKENS.finditer(data):
                    if not match.lastgroup:
                        continue
                    token = match.group(match.lastgroup).decode("ascii")
                    for row in groups:
                        row[token] += 1
                    if token not in samples:
                        line = data.count(b"\n", 0, match.start()) + 1
                        samples[token] = f"{REPO}/blob/{COMMIT}/{quote(path)}#L{line}"

    # Independent regular-file and symlink totals from the pinned Git trees.
    if (totals["files"], totals["symlinks"]) != (57870, 1281):
        raise ValueError(f"Archive does not match pinned tree counts: {totals}")
    return {
        "repository": REPO, "commit": COMMIT, "archive": ARCHIVE,
        "archiveSha256": digest.hexdigest(),
        "method": [
            "Files and bytes count regular files only. Symlinks are counted separately and never followed.",
            "Physical lines include blanks, comments and a final unterminated line. Paths ending in .rt and .antt include fixtures, generated and third-party sources.",
            "Heuristic .rt counts cover requires and ensures before a brace (optional star/name), #[test], prove! and #[total]. The scan skips // line comments. Block comments, strings, macros and unusual syntax can distort counts.",
            "These counts measure text, not compiled functions, executed tests or successful proofs. Each (root) row covers only direct files.",
        ],
        "totals": totals, "topLevel": dict(sorted(top.items())),
        "rattleDirectories": dict(sorted(folders.items())), "firstMatches": samples,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help=ARCHIVE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    report = inspect(args.archive)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report["totals"], indent=2))
