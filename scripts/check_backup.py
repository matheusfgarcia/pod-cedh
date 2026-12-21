"""Offline checks for a Pod export. Never prints row values or runs SQL from an archive."""
import argparse
import json
import sqlite3
import zipfile
from pathlib import Path

TABLES = set("actions badges chairs clubs decks event_results games journal members moderation people preferences receipts rooms seats td_backfill topdeck versions".split())
D1 = ("profiles", "games", "seats", "decks")
SCHEMA = Path(__file__).resolve().parents[1] / "drizzle"


def require(condition, label):
    if not condition:
        raise ValueError(label)


def unique(rows, columns):
    keys = {tuple(row[k] for k in columns) for row in rows}
    require(len(keys) == len(rows) and all(None not in k for k in keys), "Missing or duplicate identifiers")
    return keys


def check_pod(pod, metadata):
    require(set(pod) == TABLES, "Unexpected pod table list")
    specs = {c["table_name"]: set(c["cols"].split(",")) for c in metadata}
    require(len(metadata) == len(TABLES) and set(specs) == TABLES, "Column inventory mismatch")
    for name, rows in pod.items():
        require(isinstance(rows, list) and all(set(r) == specs[name] for r in rows), "Column mismatch")
    games = unique(pod["games"], ["id"])
    people = unique(pod["people"], ["id"])
    unique(pod["seats"], ["game", "pos"])
    require(all((s["game"],) in games for s in pod["seats"]), "Seat without game")
    require(all((d["owner"],) in people for d in pod["decks"]), "Deck without owner")
    return sum(map(len, pod.values()))


def check_d1(tables):
    require(set(tables) == set(D1), "Unexpected D1 table list")
    db = sqlite3.connect(":memory:")
    try:
        for name in ("0000_pod.sql", "0001_decks.sql", "0002_details.sql"):
            db.executescript((SCHEMA / name).read_text(encoding="utf-8"))
        for table in D1:
            columns = [r[1] for r in db.execute(f"pragma table_info({table})")]
            rows = tables[table]
            require(isinstance(rows, list) and all(set(r) == set(columns) for r in rows), "D1 column mismatch")
            markers = ",".join("?" for _ in columns)
            db.executemany(f"insert into {table} values ({markers})", ([row[c] for c in columns] for row in rows))
            require(db.execute(f"select count(*) from {table}").fetchone()[0] == len(rows), "D1 row mismatch")
        require(db.execute("pragma integrity_check").fetchone() == ("ok",), "D1 integrity check failed")
        require(not db.execute("select 1 from seats s left join games g on s.game=g.id where g.id is null limit 1").fetchone(), "D1 seat without game")
    finally:
        db.close()


def verify(path):
    with zipfile.ZipFile(path) as archive:
        def read(name):
            require(archive.namelist().count(name) == 1, "Missing or duplicate file")
            return json.loads(archive.read(name))
        count = check_pod(read("pod.json"), read("columns.json"))
        check_d1(read("D1.json"))
        print(f"OK: pod export ({count} rows) checked. D1 restored in memory. PostgreSQL restore not tested.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    try:
        verify(parser.parse_args().archive)
    except (ValueError, KeyError, TypeError, OSError, sqlite3.Error, zipfile.BadZipFile, RuntimeError) as exc:
        raise SystemExit(f"Backup check failed ({type(exc).__name__}). No rows printed.") from None
