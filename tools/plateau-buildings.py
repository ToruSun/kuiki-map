# 区域マップ：国土交通省 PLATEAU（3D都市モデル）の建物を、会衆の範囲の分だけ取り出して plateau/buildings.json にする
# ・GitHub Actions「PLATEAU の建物」から動く（Apps Script からは大きすぎて読めないため、こちらで作る）
# ・config.js の munis（市町村コード）ごとに、PLATEAU のデータカタログで建築物モデル（3D Tiles・いちばん新しい年度）をさがす
#   PLATEAU がまだ無い市町村はとばす（その分は OpenStreetMap などで入れる）
# ・中身は建物の中心・広さ（㎡）・用途・地上階数・外形の四角の半分の幅と高さ（m）だけ。名前は入れない
# ・壁の無い建物（車庫・カーポートなどの無壁舎）は入れない
# ・出典：国土交通省 Project PLATEAU（3D都市モデル）。データの出典の市町村名と年度はカタログから取る（CC BY 4.0）
import json, math, os, re, struct, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

CATALOG = 'https://api.plateau.reearth.io/datacatalog/plateau-datasets'
UA = {'User-Agent': 'kuiki-map (GitHub Actions; territory map for a congregation)'}
APT_USES = ('共同住宅', '店舗等併用共同住宅')
SKIP_CLASS = ('普通無壁舎', '堅ろう無壁舎', '無壁舎')
UNKNOWN_STOREYS = 9999


def get(url, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read()
        except Exception as ex:
            if k == tries - 1: raise
            print('もう一度：', url, ex); time.sleep(5 * (k + 1))


def config_text():
    return open('config.js', encoding='utf-8').read()


def config_area(s):
    i = s.index('area: [') + 6; d = 0
    for j in range(i, len(s)):
        if s[j] == '[': d += 1
        elif s[j] == ']':
            d -= 1
            if d == 0: break
    return json.loads(s[i:j + 1])


def config_munis(s):
    m = re.search(r"\bmunis\s*:\s*\{([^}]*)\}", s)
    return re.findall(r"['\"](\d{5})['\"]\s*:", m.group(1)) if m else []


def pick_tilesets(codes, catalog):
    """市町村ごとに、建築物モデル（3D Tiles）のいちばん新しい年度を1つ。LOD1（軽い）を先に"""
    out = []
    for code in codes:
        cand = [d for d in catalog if d.get('type_en') == 'bldg' and d.get('format') == '3D Tiles' and d.get('url')
                and (str(d.get('city_code') or '') == code or str(d.get('ward_code') or '') == code)]
        if not cand:
            print('PLATEAU の建物がまだありません：', code); continue
        y = max(int(d.get('year') or 0) for d in cand)
        cand = [d for d in cand if int(d.get('year') or 0) == y]
        # 政令市は区ごとに分かれていることがある：区ごとに1つずつ
        by = {}
        for d in cand:
            key = str(d.get('ward_code') or d.get('city_code'))
            rank = (0 if str(d.get('lod')) == '1' else 1, 0 if d.get('texture') is False else 1)
            if key not in by or rank < by[key][0]: by[key] = (rank, d)
        for _, d in by.values():
            out.append({'code': code, 'city': (d.get('city') or '') + (d.get('ward') or ''), 'year': y, 'url': d['url']})
    return out


def leaves(url, bb, seen):
    """tileset.json をたどって、会衆の範囲（bb：南・西・北・東の度）に重なる、いちばん下の b3dm の URL を集める"""
    if url in seen: return []
    seen.add(url)
    ts = json.loads(get(url))
    base = url.rsplit('/', 1)[0] + '/'
    out = []

    def hit(n):
        r = (n.get('boundingVolume') or {}).get('region')
        if not r: return True
        w, s, e, nn = [math.degrees(v) for v in r[:4]]
        return not (e < bb[1] or w > bb[3] or nn < bb[0] or s > bb[2])

    def walk(n):
        if not hit(n): return
        kids = n.get('children') or []
        c = n.get('content') or {}
        uri = c.get('uri') or c.get('url')
        if uri and uri.split('?')[0].endswith('.json'):
            out.extend(leaves(urllib.request.urljoin(base, uri), bb, seen)); return
        if kids:
            for k in kids: walk(k)
        elif uri:
            out.append(urllib.request.urljoin(base, uri))
    walk(ts['root'])
    return out


COMP = {'DOUBLE': ('d', 8), 'FLOAT': ('f', 4), 'INT': ('i', 4), 'UNSIGNED_INT': ('I', 4),
        'SHORT': ('h', 2), 'UNSIGNED_SHORT': ('H', 2), 'BYTE': ('b', 1), 'UNSIGNED_BYTE': ('B', 1)}


def batch_table(buf):
    """b3dm の batch table を {名前: [値, ...]} にする（JSON の配列と、バイナリの数の両方）"""
    if buf[:4] != b'b3dm': return None, 0
    ftj, ftb, btj, btb = struct.unpack_from('<4I', buf, 12)
    ft = json.loads(buf[28:28 + ftj].decode('utf-8') or '{}')
    n = int(ft.get('BATCH_LENGTH') or 0)
    if not n or not btj: return None, n
    o = 28 + ftj + ftb
    bt = json.loads(buf[o:o + btj].decode('utf-8'))
    bin0 = o + btj
    out = {}
    for k, v in bt.items():
        if isinstance(v, list): out[k] = v
        elif isinstance(v, dict) and 'byteOffset' in v and v.get('type', 'SCALAR') == 'SCALAR' and v.get('componentType') in COMP:
            f, size = COMP[v['componentType']]
            out[k] = list(struct.unpack_from('<' + f * n, buf, bin0 + int(v['byteOffset'])))
    return out, n


def col(t, n, *names):
    for k in names:
        if k in t and len(t[k]) >= n: return t[k]
    return [None] * n


def rows_of(buf, bb):
    t, n = batch_table(buf)
    if not t: return []
    gid = col(t, n, 'gml_id', 'gml:id')
    use = col(t, n, 'bldg:usage')
    cls = col(t, n, 'bldg:class')
    sto = col(t, n, 'bldg:storeysAboveGround')
    x, y = col(t, n, '_x'), col(t, n, '_y')
    x0, x1, y0, y1 = col(t, n, '_xmin'), col(t, n, '_xmax'), col(t, n, '_ymin'), col(t, n, '_ymax')
    roof = col(t, n, 'uro:BuildingDetailAttribute_uro:buildingRoofEdgeArea')
    out = []
    for i in range(n):
        if x[i] is None or y[i] is None: continue
        lat, lng = float(y[i]), float(x[i])
        if not (bb[0] <= lat <= bb[2] and bb[1] <= lng <= bb[3]): continue
        if str(cls[i] or '') in SKIP_CLASS: continue
        cos = math.cos(math.radians(lat))
        hw = hh = 0
        if None not in (x0[i], x1[i], y0[i], y1[i]):
            hw = max(0.0, (float(x1[i]) - float(x0[i])) / 2 * 111320 * cos)
            hh = max(0.0, (float(y1[i]) - float(y0[i])) / 2 * 111320)
        a = roof[i]
        a = float(a) if isinstance(a, (int, float)) and a > 0 else (4 * hw * hh if hw and hh else None)
        s = sto[i]
        s = int(s) if isinstance(s, (int, float)) and 0 < s < UNKNOWN_STOREYS else 0
        out.append((str(gid[i] or ''), lat, lng, a, str(use[i] or '不明'), s, hw, hh))
    return out


def main():
    s = config_text()
    area = config_area(s)
    lats = [p[0] for p in area]; lngs = [p[1] for p in area]
    bb = (min(lats) - 0.003, min(lngs) - 0.003, max(lats) + 0.003, max(lngs) + 0.003)
    codes = config_munis(s)
    if not codes: sys.exit('config.js に munis（市町村コード）がありません')
    catalog = json.loads(get(CATALOG))
    catalog = catalog.get('datasets', []) if isinstance(catalog, dict) else catalog
    sets = pick_tilesets(codes, catalog)
    rows, seen_gid, srcs = [], set(), []
    for ts in sets:
        urls = leaves(ts['url'], bb, set())
        print(ts['city'], ts['year'], '年度：', len(urls), 'タイル')
        got = 0
        with ThreadPoolExecutor(16) as ex:
            for part in ex.map(lambda u: rows_of(get(u), bb), urls):
                for r in part:
                    if r[0] and r[0] in seen_gid: continue
                    if r[0]: seen_gid.add(r[0])
                    rows.append(r); got += 1
        print('  建物：', got)
        if got: srcs.append({'code': ts['code'], 'city': ts['city'], 'year': ts['year']})
    uses = sorted({r[4] for r in rows})
    ui = {u: k for k, u in enumerate(uses)}
    keep = sorted([[round(r[1], 6), round(r[2], 6), None if r[3] is None else round(r[3]), ui[r[4]], r[5], round(r[6], 1), round(r[7], 1)] for r in rows])
    credit = '、'.join(f"{x['city']}（{x['year']}年度）" for x in srcs)
    os.makedirs('plateau', exist_ok=True)
    json.dump({'v': 1, 'at': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'bbox': [round(v, 5) for v in bb],
               'src': srcs, 'license': ('出典：国土交通省 Project PLATEAU 3D都市モデル ' + credit + '（CC BY 4.0）を加工して作成') if srcs else '',
               'uses': uses, 'apt': [ui[u] for u in APT_USES if u in ui],
               'cols': ['lat', 'lng', 'area_m2', 'use', 'storeys', 'half_w_m', 'half_h_m'], 'b': keep},
              open('plateau/buildings.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('plateau/buildings.json：', len(keep), '件', os.path.getsize('plateau/buildings.json'), 'バイト')


if __name__ == '__main__':
    main()
