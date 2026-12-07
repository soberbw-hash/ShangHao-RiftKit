import json
import os
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "lol-assets"
VERSION = "16.23.1"

HEADERS = {"User-Agent": "ShangHao-LoL-AssetFetcher/1.0"}


def fetch_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: Path) -> bool:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 200:
        return True
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = resp.read()
        if len(data) < 100:
            return False
        dest.write_bytes(data)
        return True
    except Exception as exc:
        print(f"WARN: failed {url}: {exc}")
        return False


def main():
    print(f"Fetching DataDragon {VERSION} zh_CN metadata...")
    champ_data = fetch_json(f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/data/zh_CN/champion.json")["data"]
    item_data = fetch_json(f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/data/zh_CN/item.json")["data"]
    spell_data = fetch_json(f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/data/zh_CN/summoner.json")["data"]
    runes_data = fetch_json(f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/data/zh_CN/runesReforged.json")

    wanted_champ_keys = [
        "Ahri", "LeeSin", "Kaisa", "Thresh", "Darius", "Jinx", "Yone", "Lulu",
        "Kassadin", "Syndra", "Viktor", "JarvanIV", "Vi", "Poppy", "Taliyah",
        "Udyr", "Yasuo", "Orianna", "Draven", "Caitlyn", "Aphelios", "Nautilus",
        "Leona", "Rakan", "Morgana", "Braum", "Zyra", "Lucian", "Kalista", "Quinn",
        "Vayne", "Kennen", "Ornn", "Zilean", "Zed", "Leblanc", "Pantheon", "Akali",
        "Diana", "Malphite", "Rell", "Xerath", "Blitzcrank", "Pyke", "KogMaw",
        "Twitch", "Jax", "MasterYi", "Volibear", "Gragas", "Lux", "Ezreal", "Sylas",
        "Viego", "Camille", "Riven", "Aatrox", "MissFortune", "Ashe", "Katarina",
    ]
    champ_ok = 0
    champ_lookup = {}
    for key in wanted_champ_keys:
        info = champ_data.get(key)
        if not info:
            continue
        cid = int(info["key"])
        champ_lookup[key] = {"id": cid, "name": info["name"], "title": info["title"]}
        if download_file(
            f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/img/champion/{key}.png",
            OUT / "champions" / f"{key}.png",
        ):
            champ_ok += 1

    # Featured champion P/Q/W/E/R spell icons
    featured_champs = ["Ahri", "LeeSin", "Kaisa", "Thresh", "Darius", "Jinx", "Yone", "Lulu"]
    ability_ok = 0
    for key in featured_champs:
        detail = fetch_json(f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/data/zh_CN/champion/{key}.json")["data"][key]
        passive_img = detail["passive"]["image"]["full"]
        if download_file(
            f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/img/passive/{passive_img}",
            OUT / "abilities" / f"{key}_P.png",
        ):
            ability_ok += 1
        for slot, sp in zip(["Q", "W", "E", "R"], detail["spells"]):
            sp_img = sp["image"]["full"]
            if download_file(
                f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/img/spell/{sp_img}",
                OUT / "abilities" / f"{key}_{slot}.png",
            ):
                ability_ok += 1

    # Core + Boots + Starter + Situational Items
    wanted_item_names = [
        "多兰之戒", "多兰之刃", "多兰之盾", "生命药水", "控制守卫", "监视图腾", "云游图鉴", "焰爪猫幼崽",
        "法师之靴", "铁板靴", "水银之靴", "狂战士胫甲", "明朗之靴", "轻灵之靴",
        "卢登的伙伴", "影焰", "中娅沙漏", "灭世者的死亡之帽", "虚空之杖",
        "三相之力", "星蚀", "焚天", "黑色切割者", "斯特拉克的挑战护手", "守护天使",
        "海妖杀手", "鬼索的狂暴之刃", "纳什之牙", "界弓", "育恩塔尔荒野箭", "卢安娜的飓风", "无尽之刃",
        "多米尼克领主的致意", "饮血剑", "破败王者之刃", "不朽盾弓", "死亡之舞", "智慧末刃",
        "钢铁烈阳之匣", "骑士之誓", "基克的聚合", "冰霜之心", "米凯尔的祝福",
        "挺进破坏者", "亡者的板甲", "自然之力", "兰顿之兆",
        "月石再生器", "炽热香炉", "流水法杖", "救赎", "舒瑞娅的战歌",
        "收集者", "风暴狂涌", "炽天使之拥", "恶意", "心之钢", "无终恨意",
    ]
    item_map = {}
    for iid_str, idata in item_data.items():
        if not idata.get("maps", {}).get("11", True) and not idata.get("maps", {}).get("12", True):
            pass
        name = idata.get("name", "")
        iid = int(iid_str)
        if name in wanted_item_names and iid < 10000:
            # prefer Summoner's Rift standard ID if duplicates exist
            if name not in item_map or iid < item_map[name]:
                item_map[name] = iid

    extra_item_ids = {
        3078, 6655, 3031, 3157, 3190, 6692, 3020, 4645, 3089, 1056, 3153, 6673, 3006, 6333, 1054,
        3869, 3109, 3158, 2055, 3340, 3047, 3111, 3071, 3053, 3026, 6672, 3124, 3115, 3085,
        3036, 3072, 6631, 3742, 4401, 3143, 6617, 3504, 6616, 3107, 2065, 1055, 2003,
        1101, 1102, 1103, 3865, 3135, 3091, 3110, 3222, 6610, 6676,
    }
    all_item_ids = sorted(set(item_map.values()) | extra_item_ids)
    item_ok = 0
    valid_items = {}
    for iid in all_item_ids:
        info = item_data.get(str(iid))
        if not info:
            continue
        if download_file(
            f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/img/item/{iid}.png",
            OUT / "items" / f"{iid}.png",
        ):
            item_ok += 1
            valid_items[iid] = info["name"]

    # Summoner spells
    spell_ok = 0
    for sdata in spell_data.values():
        skey = int(sdata["key"])
        if skey in {1, 3, 4, 6, 7, 11, 12, 14, 21, 32}:
            if download_file(
                f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/img/spell/{sdata['id']}.png",
                OUT / "spells" / f"{skey}.png",
            ):
                spell_ok += 1

    # Runes & styles
    rune_ok = 0
    for style in runes_data:
        sid = int(style["id"])
        icon_path = style["icon"]
        if download_file(
            f"https://ddragon.leagueoflegends.com/cdn/img/{icon_path}",
            OUT / "runes" / f"{sid}.png",
        ):
            rune_ok += 1
        for slot in style["slots"]:
            for r in slot["runes"]:
                rid = int(r["id"])
                if rid in {8005, 8008, 8010, 8021, 8112, 8128, 9923, 8214, 8229, 8230, 8351, 8360, 8369, 8437, 8439, 8465} or slot == style["slots"][0]:
                    if download_file(
                        f"https://ddragon.leagueoflegends.com/cdn/img/{r['icon']}",
                        OUT / "runes" / f"{rid}.png",
                    ):
                        rune_ok += 1

    # Ranked mini-crests from CommunityDragon
    rank_ok = 0
    for tier in ["iron", "bronze", "silver", "gold", "platinum", "emerald", "diamond", "master", "grandmaster", "challenger"]:
        if download_file(
            f"https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/{tier}.svg",
            OUT / "ranks" / f"{tier}.svg",
        ):
            rank_ok += 1

    manifest = {
        "version": VERSION,
        "champions": champ_lookup,
        "itemNameToId": item_map,
        "validItems": valid_items,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"DONE: champs={champ_ok}, abilities={ability_ok}, items={item_ok}, spells={spell_ok}, runes={rune_ok}, ranks={rank_ok}")


if __name__ == "__main__":
    main()
