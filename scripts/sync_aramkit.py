"""Build a compact snapshot from ARAMKit public champion pages' JSON resources.
Usage: python scripts/sync_aramkit.py CACHE
CACHE holds the public 16.24 all-ranks champion-details/{id}.json, augments.json,
items.json and champion index HTML ("champs"). Never merge across patches.
"""
from pathlib import Path
import json
import sys

cache = Path(sys.argv[1])
data = Path(__file__).resolve().parents[1] / "src/data"
patch, day = "16.24", "2026-12-12"
base = "https://data.aramkit.cn/data/16.24-20261212-e5df6e1fdb40/stats/all/champion-details/"
index = (cache/"champs").read_text(encoding="utf8")
assert base.split("/stats/")[0].split(".cn/")[1] in index
assert json.loads((data/"generatedMayhem.json").read_text(encoding="utf8"))["patch"] == patch


def load(name):
    return json.loads((cache/(str(name)+".json")).read_text(encoding="utf8"))


augments = load("augments")
items = load("items")
ids = json.loads((data/"spellCooldowns.json").read_text(encoding="utf8"))["skills"]
names, gear, heroes = {}, {}, {}


def aug(i):
    names[i] = augments[str(i)]["name"]
    return i


def rate(row):
    assert row["sampleCount"] > 0 and 0 <= row["winRate"] <= 1 and 0 <= row["pickRate"] <= 1
    return [round(row["winRate"]*100, 2), round(row["pickRate"]*100, 2), row["sampleCount"]]


for key in ids:
    blob = load(key)
    assert str(blob["champion"]["id"]) == key
    stats = blob["champion"]["stats"]
    pairs, links = [], []
    for row in blob["augmentCombinations"]:
        a, b = row["augmentIds"]
        assert a != b
        pairs.append([aug(a), aug(b), *rate(row)])
    for row in blob["items"]["unfiltered"]["all"]:
        for link in row.get("augmentSpecific", []):
            item = row["id"]
            gear[item] = items[str(item)]["name"]
            links.append([aug(link["id"]), item, *rate(link), round(link["synergyDelta"]*100, 2)])
    pool = [[aug(a["id"]), *rate(a)] for a in blob["augments"]["all"]]
    stages = [[[aug(a["id"]), *rate(a)] for a in blob["augments"]["stages"][str(s)][:6]]
              for s in range(1, 5)]
    heroes[key] = dict(stats=[*rate(stats), stats["kda"], round(stats["damageToChampions"]),
                              round(stats["damageTaken"])], pairs=pairs, links=links, pool=pool, stages=stages)
assert len(heroes) == len(ids) and len(heroes) >= 173
snapshot = dict(source=base, patch=patch, date=day, names=names, items=gear, heroes=heroes)
print(len(heroes), "heroes", len(names), "augments", len(gear), "items",
      {k: sum(len(h[k]) for h in heroes.values()) for k in ("pool", "pairs", "links")})
(data/"aramKit.json").write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n",
                                 encoding="utf8", newline="\n")
