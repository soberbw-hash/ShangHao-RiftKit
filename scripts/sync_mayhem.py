"""python scripts/sync_mayhem.py CACHE
Use Riot zh_CN championFull, item (JSON), heroes/{key.lower()} (public HTML
from https://alunhex.com/heroes/{slug}/). Refuse incomplete/mixed snapshots.
"""
import html
import json
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
data = Path(__file__).resolve().parents[1] / 'src' / 'data'


def read(path):
    return path.read_text(encoding='utf8')


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


def plain(s):
    return html.unescape(re.sub('<[^>]*>', '', s)).strip()


champions = json.loads(read(root/'championFull'))
items = json.loads(read(root/'item'))
patch = champions['version'].rsplit('.', 1)[0]
assert champions['version'] == items['version']
sea = {it['name']: int(k) for k, it in sorted(items['data'].items(), key=lambda pair: -int(pair[0]))
       if it['maps'].get('12') and it['gold']['total'] > 0}
heroes, rarities, dates = {}, {}, set()
for key, c in champions['data'].items():
    page = read(root/'heroes'/key.lower())
    dates.add(re.search(re.escape(patch) + r' · 截至 (\d{4}-\d\d-\d\d) ·', page)[1])
    win = float(re.search(r'<meta name="description" [^>]*?胜率 ([\d.]+)%', page)[1])
    count = int(re.search(r'<dt>样本</dt><dd>([\d,]+)场', page)[1].replace(',', ''))
    route, build = re.search(r'1\. 实测·([^：]+)：([^\n"]+)', page).groups()
    names = [i.strip() for i in re.split('→|（鞋：',build.rstrip('）'))]
    rows = {}
    for name, rarity, row in re.findall(r'<tr data-name="([^"]+)" data-rar="([^"]+)"(.*?)</tr>',page,re.S):
        name = html.unescape(name)
        rank, _, wr, pick, n = re.findall('data-v="([^"]+)"',row)
        assert rarities.setdefault(name, rarity) == rarity
        assert 0 <= float(wr) <= 100 and 0 <= float(pick) <= 100 and int(n) > 0
        rows[name] = [float(wr), float(pick), int(n)]
    assert rows and count and 0 < win < 100
    heroes[c['name']] = dict(win=win, count=count, route=route, items=names, stats=rows)
assert len(dates) == 1 and len(heroes) == len(champions['data'])
snapshot = dict(patch=patch, date=dates.pop(), source='https://alunhex.com/heroes/',
                tiers=rarities, shop=sea, heroes=heroes)
print(len(heroes), len(rarities), sum(len(h['stats']) for h in heroes.values()),
      'unmatched map 12', set(i for h in heroes.values() for i in h['items']) - set(sea))

# Same Riot patch as the guides. Keep rank-specific cooldowns for the calculator.
skills = {c['key']: [dict(name=spell['name'], cd=spell['cooldown']) for spell in c['spells']]
          for c in champions['data'].values()}
assert all(len(row) == 4 and all(spell['cd'] for spell in row) for row in skills.values())
(data/'spellCooldowns.json').write_text(dump(dict(patch=champions['version'], skills=skills)) + '\n',
                                       encoding='utf8', newline='\n')

# Preserve custom builds and update all 5 skills including curated heroes.
generated = data/'generatedChampions.ts'
prefix, raw = read(generated).split('GENERATED_CHAMPIONS_META: ChampionMeta[] = ')
records = json.loads(raw.strip(';\n'))
curated = read(data/'knowledgeBase.ts')
for key, c in champions['data'].items():
    spells = [dict(slot=slot, name=ability['name'], summary=plain(ability['description']))
              for slot, ability in zip('PQWER', [c['passive'], *c['spells']])]
    assert len(spells) == 5 and all(s['summary'] for s in spells)
    record = next((v for v in records if v['id'] == int(c['key'])), None)
    if record:
        assert record['key'] == key
        record.update(spells=spells, name=c['title'], title=c['name'])
        record['patchNotes'] = '技能来源 Data Dragon ' + champions['version'] + '，峡谷符文与装备为通用参考。'
    else:
        start = curated.index('    spells: [', curated.index('    key: "'+key+'"'))
        end = curated.index('    ],', start)
        curated = curated[:start] + '    spells: [\n' + ''.join('      ' + dump(s) + ',\n' for s in spells) + curated[end:]
prefix = re.sub(r'\(\d+\.\d+\.\d+\)', '('+champions['version']+')', prefix)
updated = prefix + 'GENERATED_CHAMPIONS_META: ChampionMeta[] = ' + json.dumps(records, ensure_ascii=False, indent=2) + ';\n'
generated.write_text(updated.replace('卢登的伙伴','卢登的回声'), encoding='utf8', newline='\n')
(data/'knowledgeBase.ts').write_text(curated, encoding='utf8', newline='\n')
(data/'generatedMayhem.json').write_text(dump(snapshot)+'\n', encoding='utf8', newline='\n')
