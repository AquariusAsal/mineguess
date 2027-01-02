"""Rendert Inventar-Bilder (assets/mc/inv/<item>.png) direkt aus den Item-Modellen von Minecraft (client.jar).
Aufruf: python tools/render-inventory-icons.py <client.jar> [item item ...]   Ohne Liste: alle Items aus assets/mc/inv-list.json
Gleiche Regeln wie im Spiel: items/<id>.json -> Modell (mit Eltern), display.gui, Toenung, flache Sprites fuer item/generated."""
import sys, json, zipfile, io, math, os
import numpy as np
from PIL import Image
SIZE = 96
J = zipfile.ZipFile(sys.argv[1]); NAMES = set(J.namelist()); ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(ROOT, 'assets', 'mc', 'inv')
_t, _m = {}, {}
def rj(p): return json.loads(J.read(p))
def bare(s): return s.split(':')[-1]
def tex(n):
    n = bare(n)
    if n not in _t:
        im = Image.open(io.BytesIO(J.read('assets/minecraft/textures/%s.png' % n))).convert('RGBA'); w, h = im.size
        if h > w and not n.startswith('entity/') and ('assets/minecraft/textures/%s.png.mcmeta' % n) in NAMES: im = im.crop((0, 0, w, w))   # Animation: erstes Bild
        _t[n] = np.asarray(im).astype(float)
    return _t[n]
def model(n):
    n = bare(n)
    if n in _m: return _m[n]
    if n.startswith('builtin/'): return {'gen': n == 'builtin/generated', 'textures': {}, 'display': {}}
    m = rj('assets/minecraft/models/%s.json' % n); r = dict(model(m['parent'])) if 'parent' in m else {'textures': {}, 'display': {}}
    r['textures'] = {**r['textures'], **m.get('textures', {})}; r['display'] = {**r['display'], **m.get('display', {})}
    for k in ('elements', 'gui_light'):
        if k in m: r[k] = m[k]
    _m[n] = r; return r
def res(m, k):
    for _ in range(20):
        if isinstance(k, dict): k = k.get('sprite')
        if k is None: return None
        if not k.startswith('#') and ('/' in k or k not in m['textures']): return k
        k = m['textures'].get(k.lstrip('#'))
def rot(ax, a):
    c, s = math.cos(a), math.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
GRASS, LEAF = (0x7c, 0xbd, 0x6b), (0x48, 0xb5, 0x18)
def tint(t):
    k = bare(t['type'])
    v = {'grass': GRASS, 'potion': (0x38, 0x5d, 0xc6), 'firework': (0x8a, 0x8a, 0x8a), 'dye': (0xa0, 0x65, 0x40)}.get(k)
    if v is None: c = t.get('value', -1) & 0xffffff; v = (c >> 16, c >> 8 & 255, c & 255)
    return np.array(v) / 255.0
class Cv:
    def __init__(s, zoom=1, mid=(0, 0)): s.k, s.m = zoom, np.array([mid[0], mid[1], 0.0]); s.c = np.zeros((SIZE, SIZE, 4)); s.z = np.full((SIZE, SIZE), -1e9)
    def quad(s, P, UV, im, lum=1.0, tn=None):
        """P: 4 Ecken (Bildraum: x rechts, y oben, z zum Betrachter), UV in 0..1; affine Abbildung"""
        P = [(p - s.m) * s.k for p in P]; p0, e1, e2 = P[0], P[1] - P[0], P[3] - P[0]; d = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(d) < 1e-7: return
        xs = [(p[0] + .5) * SIZE for p in P]; ys = [(.5 - p[1]) * SIZE for p in P]
        x0, x1, y0, y1 = max(0, int(min(xs)) - 1), min(SIZE, int(max(xs)) + 2), max(0, int(min(ys)) - 1), min(SIZE, int(max(ys)) + 2)
        if x0 >= x1 or y0 >= y1: return
        gx, gy = np.meshgrid((np.arange(x0, x1) + .5) / SIZE - .5, .5 - (np.arange(y0, y1) + .5) / SIZE); dx, dy = gx - p0[0], gy - p0[1]
        a = (dx * e2[1] - dy * e2[0]) / d; b = (dy * e1[0] - dx * e1[1]) / d; E = 1e-4; ok = (a >= -E) & (a <= 1 + E) & (b >= -E) & (b <= 1 + E)
        z = p0[2] + a * e1[2] + b * e2[2]; u = UV[0][0] + a * (UV[1][0] - UV[0][0]) + b * (UV[3][0] - UV[0][0]); v = UV[0][1] + a * (UV[1][1] - UV[0][1]) + b * (UV[3][1] - UV[0][1])
        h, w = im.shape[:2]; lo_u, hi_u = min(q[0] for q in UV), max(q[0] for q in UV); lo_v, hi_v = min(q[1] for q in UV), max(q[1] for q in UV)
        iu = np.clip(np.floor(np.clip(u, lo_u + 1e-5, max(lo_u, hi_u - 1e-5)) * w).astype(int), 0, w - 1); iv = np.clip(np.floor(np.clip(v, lo_v + 1e-5, max(lo_v, hi_v - 1e-5)) * h).astype(int), 0, h - 1)
        px = im[iv, iu].copy(); px[..., :3] *= lum
        if tn is not None: px[..., :3] *= tn
        ok &= px[..., 3] > 12; C, Z = s.c[y0:y1, x0:x1], s.z[y0:y1, x0:x1]; fr = ok & (z >= Z - 1e-6); A = px[..., 3:4] / 255
        n = C.copy(); n[..., :3] = px[..., :3] * A + C[..., :3] * (1 - A) * (C[..., 3:4] > 0) + (C[..., 3:4] == 0) * px[..., :3] * (1 - A); n[..., 3] = np.maximum(px[..., 3], C[..., 3] + px[..., 3] * (1 - C[..., 3] / 255))
        C[fr] = n[fr]; Z[fr & (px[..., 3] > 250)] = z[fr & (px[..., 3] > 250)]
FACES = {'up': lambda a, b: [(a[0], b[1], a[2]), (b[0], b[1], a[2]), (b[0], b[1], b[2]), (a[0], b[1], b[2])], 'down': lambda a, b: [(a[0], a[1], b[2]), (b[0], a[1], b[2]), (b[0], a[1], a[2]), (a[0], a[1], a[2])],
 'north': lambda a, b: [(b[0], b[1], a[2]), (a[0], b[1], a[2]), (a[0], a[1], a[2]), (b[0], a[1], a[2])], 'south': lambda a, b: [(a[0], b[1], b[2]), (b[0], b[1], b[2]), (b[0], a[1], b[2]), (a[0], a[1], b[2])],
 'west': lambda a, b: [(a[0], b[1], a[2]), (a[0], b[1], b[2]), (a[0], a[1], b[2]), (a[0], a[1], a[2])], 'east': lambda a, b: [(b[0], b[1], b[2]), (b[0], b[1], a[2]), (b[0], a[1], a[2]), (b[0], a[1], b[2])]}
UVD = {'up': lambda a, b: (a[0], a[2], b[0], b[2]), 'down': lambda a, b: (a[0], 16 - b[2], b[0], 16 - a[2]), 'north': lambda a, b: (16 - b[0], 16 - b[1], 16 - a[0], 16 - a[1]), 'south': lambda a, b: (a[0], 16 - b[1], b[0], 16 - a[1]),
 'west': lambda a, b: (a[2], 16 - b[1], b[2], 16 - a[1]), 'east': lambda a, b: (16 - b[2], 16 - b[1], 16 - a[2], 16 - a[1])}
def gui(m, spot=None):
    g = (spot or m['display'].get('gui') or {}); r = [math.radians(x) for x in g.get('rotation', [0, 0, 0])]
    return rot('x', r[0]) @ rot('y', r[1]) @ rot('z', r[2]) @ np.diag(g.get('scale', [1, 1, 1])), np.array(g.get('translation', [0, 0, 0])) / 16
def light(n): return float(np.clip(.786 + .247 * n[1] - .16 * n[0], .5, 1))
def quads(m, tints):
    """Liste (Eckpunkte in Modellraum 0..16, UV, Bild, Toenung, Schatten)"""
    out = []
    for e in m.get('elements', []):
        a, b = np.array(e['from'], float), np.array(e['to'], float); R = None
        if 'rotation' in e:
            q = e['rotation']; o = np.array(q['origin'], float); R = np.eye(3)
            if 'axis' in q:
                R = rot(q['axis'], math.radians(q['angle']))
                if q.get('rescale'): k = 1 / math.cos(math.radians(abs(q['angle']) if abs(q['angle']) <= 45 else 90 - abs(q['angle']))); S = [k, k, k]; S['xyz'.index(q['axis'])] = 1; R = R @ np.diag(S)
            else: R = rot('z', math.radians(q.get('z', 0))) @ rot('y', math.radians(q.get('y', 0))) @ rot('x', math.radians(q.get('x', 0)))
        for f, d in e['faces'].items():
            t = res(m, d['texture'])
            if not t: continue
            P = np.array(FACES[f](a, b)); u = d.get('uv') or UVD[f](a, b); u = [x / 16 for x in u]; U = [(u[0], u[1]), (u[2], u[1]), (u[2], u[3]), (u[0], u[3])]; k = (d.get('rotation', 0) // 90) % 4; U = [U[(i - k) % 4] for i in range(4)]
            if R is not None: P = (P - o) @ R.T + o
            i = d.get('tintindex', -1); out.append((P, U, tex(t), tints[i] if 0 <= i < len(tints) else None, e.get('shade', True)))
    return out
def draw(cv, Q, A, T, front=False, extra=None):
    L = []
    for P, U, im, tn, sh in Q:
        p = P / 16
        if extra is not None: p = (np.c_[p, np.ones(4)] @ extra.T)[:, :3]
        p = (p - .5) @ A.T + T; n = np.cross(p[3] - p[0], p[1] - p[0]); l = np.linalg.norm(n)
        if l < 1e-9: continue
        n /= l
        if n[2] <= 1e-4: continue   # Rueckseite
        L.append((p[:, 2].mean(), p, U, im, 1 if front else light(n), tn))
    for z, p, U, im, l, tn in sorted(L, key=lambda q: q[0]): cv.quad(p, U, im, l, tn)
# ── Modelle, die das Spiel im Code baut: Kisten (x,y,z,w,h,d) mit Entity-UV (u,v), Textur oben = y oben ──
def box(x, y, z, w, h, d, u, v, im, flip=False, tn=None, tw=64, th=64):
    """Entity-Wuerfel; flip: Textur steht auf dem Kopf (Truhen)"""
    a, b = (x, y, z), (x + w, y + h, z + d); F = {'up': (u + d, v, w, d), 'down': (u + d + w, v, w, d), 'west': (u, v + d, d, h), 'south': (u + d, v + d, w, h), 'east': (u + d + w, v + d, d, h), 'north': (u + 2 * d + w, v + d, w, h)}
    if flip: F['up'], F['down'] = F['down'], F['up']
    o = []
    for f, (p, q, r, s) in F.items():
        U = [(p / tw, q / th), ((p + r) / tw, q / th), ((p + r) / tw, (q + s) / th), (p / tw, (q + s) / th)]
        if flip: U = [U[3], U[2], U[1], U[0]]
        o.append((np.array(FACES[f](a, b), float), U, im, tn, True))
    return o
DYE = dict(white=(249, 255, 254), orange=(249, 128, 29), magenta=(199, 78, 189), light_blue=(58, 179, 218), yellow=(254, 216, 61), lime=(128, 199, 31), pink=(243, 139, 170), gray=(71, 79, 82), light_gray=(157, 157, 151), cyan=(22, 156, 156), purple=(137, 50, 184), blue=(60, 68, 170), brown=(131, 84, 50), green=(94, 124, 22), red=(176, 46, 38), black=(29, 29, 33))
def special(key, s):
    k = bare(s['type']); t = bare(s.get('texture', ''))
    if k == 'chest':
        im = tex('entity/chest/' + t); return box(1, 0, 1, 14, 10, 14, 0, 19, im, True) + box(1, 9, 1, 14, 5, 14, 0, 0, im, True) + box(7, 7, 15, 2, 4, 1, 0, 0, im, True)
    if k == 'shulker_box':
        im = tex('entity/shulker/' + t); return box(0, 0, 0, 16, 8, 16, 0, 28, im) + box(0, 4, 0, 16, 12, 16, 0, 0, im)
    if k in ('head', 'player_head'):
        kind = s.get('kind', 'player'); f = {'skeleton': 'skeleton/skeleton', 'wither_skeleton': 'skeleton/wither_skeleton', 'zombie': 'zombie/zombie', 'creeper': 'creeper/creeper', 'piglin': 'piglin/piglin', 'player': 'player/wide/steve', 'dragon': 'enderdragon/dragon'}[bare(kind)]
        im = tex('entity/' + f); H = 32 if im.shape[0] * 2 == im.shape[1] else 64
        if kind == 'dragon': return [(P * .75 + np.array([2, 0, 2]), U, i, a, b) for P, U, i, a, b in box(0, 0, 0, 16, 16, 16, 112, 30, im, tw=256, th=256) + box(2, 4, 16, 12, 5, 8, 176, 44, im, tw=256, th=256)]
        q = box(4, 0, 4, 8, 8, 8, 0, 0, im, tw=64, th=H) if kind != 'piglin' else box(3, 0, 4, 10, 8, 8, 0, 0, im) + box(6, 0, 12, 4, 4, 1, 31, 1, im)
        if kind in ('player', 'zombie'): q += box(3.75, -.25, 3.75, 8.5, 8.5, 8.5, 32, 0, im) if False else []
        return q
    if k == 'banner':
        b = tex('entity/banner/banner_base' if 'assets/minecraft/textures/entity/banner/banner_base.png' in NAMES else 'entity/banner_base'); c = np.array(DYE[bare(s['color'])]) / 255; f = .5
        q = box(-10, 12, 1, 20, 40, 1, 0, 0, b, tn=c) + box(-1, 10, -1, 2, 42, 2, 44, 0, b) + box(-10, 52, -1, 20, 2, 2, 0, 42, b); return [(P * .36 + np.array([8, -3, 8]), U, i, a, d) for P, U, i, a, d in q]
    if k == 'shield': return [(P * .68 + np.array([8, 8, 8]), U, i, a, d) for P, U, i, a, d in box(-6, -11, 1, 12, 22, 1, 0, 0, tex('entity/shield/shield_base_nopattern' if 'assets/minecraft/textures/entity/shield/shield_base_nopattern.png' in NAMES else 'entity/shield_base_nopattern'))]
    if k == 'conduit': return box(5, 5, 5, 6, 6, 6, 0, 0, tex('entity/conduit/base'), tw=32, th=16)
    if k == 'decorated_pot':
        b, sd = tex('entity/decorated_pot/decorated_pot_base'), tex('entity/decorated_pot/decorated_pot_side'); q = box(4, 17, 4, 8, 3, 8, 0, 0, b, tw=32, th=32) + box(5, 16, 5, 6, 1, 6, 0, 5, b, tw=32, th=32)
        a, e = (1, 0, 1), (15, 16, 15)
        for f in ('north', 'south', 'east', 'west'): q.append((np.array(FACES[f](a, e), float), [(1 / 16, 0), (15 / 16, 0), (15 / 16, 1), (1 / 16, 1)], sd, None, True))
        q.append((np.array(FACES['up'](a, e), float), [(0, 13 / 32), (14 / 32, 13 / 32), (14 / 32, 27 / 32), (0, 27 / 32)], b, None, True)); return [(P * .8 + np.array([1.6, 0, 1.6]), U, i, c, d) for P, U, i, c, d in q]
    return None
def tf(t):
    if not t: return None
    if isinstance(t, list): return np.array(t, float).reshape(4, 4)
    def q(v): x, y, z, w = v; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = q(t.get('left_rotation', [0, 0, 0, 1])) @ np.diag(t.get('scale', [1, 1, 1])) @ q(t.get('right_rotation', [0, 0, 0, 1])); M[:3, 3] = t.get('translation', [0, 0, 0]); return M
def paint(cv, key, d):
    k = bare(d['type'])
    if k == 'model':
        m = model(d['model']); ts = [tint(t) for t in d.get('tints', [])]; A, T = gui(m); X = tf(d.get('transformation'))
        if m.get('gen'):
            i = 0
            while 'layer%d' % i in m['textures']:
                im = tex(res(m, '#layer%d' % i)); q = np.array([[-.5, .5, i * .001], [.5, .5, i * .001], [.5, -.5, i * .001], [-.5, -.5, i * .001]]); cv.quad(q @ np.diag([A[0, 0] or 1, A[1, 1] or 1, 1]) if False else q, [(0, 0), (1, 0), (1, 1), (0, 1)], im, 1, ts[i] if i < len(ts) else None); i += 1
            return i > 0
        Q = quads(m, ts); draw(cv, Q, A, T, m.get('gui_light') == 'front', X); return bool(Q)
    if k == 'composite':
        # alle Teile gemeinsam sortieren: gleiche GUI-Lage
        return any([paint(cv, key, x) for x in d['models']])
    if k == 'select':
        if d.get('property', '').endswith('display_context'):
            for c in d['cases']:
                w = c['when']; w = w if isinstance(w, list) else [w]
                if 'gui' in w: return paint(cv, key, c['model'])
        return paint(cv, key, d.get('fallback') or d['cases'][0]['model'])
    if k == 'condition': return paint(cv, key, d['on_false'])
    if k == 'range_dispatch': return paint(cv, key, d['entries'][0]['model'] if d.get('entries') else d['fallback'])
    if k == 'special':
        b = model(d['base']); Q = special(key, d['model'])
        if Q is None: return False
        A, T = gui(b); t = bare(d['model']['type'])
        if t in ('head', 'player_head', 'chest', 'shulker_box', 'banner', 'decorated_pot', 'conduit', 'shield'): r = rot('x', math.radians(30)) @ rot('y', math.radians(-45 if t != 'banner' else -20)) if t != 'shield' else rot('x', math.radians(10)) @ rot('y', math.radians(-25)); s = {'head': 1.05, 'player_head': 1.05, 'banner': .9, 'shield': 1, 'conduit': 1}.get(t, .625); A = r * s; T = np.array([0, {'head': .22, 'player_head': .22}.get(t, 0), 0])
        draw(cv, Q, A, T); return True
    return False
def main():
    keys = sys.argv[2:] or json.load(open(os.path.join(ROOT, 'assets', 'mc', 'inv-list.json'), encoding='utf8')); os.makedirs(OUT, exist_ok=True); bad = []
    for k in keys:
        p = 'assets/minecraft/items/%s.json' % k
        try:
            cv = Cv(); ok = p in NAMES and paint(cv, k, rj(p)['model'])
            if not ok or cv.c[..., 3].max() == 0: bad.append(k); continue
            ys, xs = np.where(cv.c[..., 3] > 0); d = max(np.ptp(xs), np.ptp(ys)) + 1
            if d < SIZE * .52 and not k.endswith('_bud'):   # Knoepfe, Hebel, Fackeln: groesser als im Inventar, sonst bei 24 px nicht erkennbar
                cv = Cv(SIZE * .56 / d, ((xs.min() + xs.max() + 1) / 2 / SIZE - .5, .5 - (ys.min() + ys.max() + 1) / 2 / SIZE)); paint(cv, k, rj(p)['model'])
            if 'stained_glass' in k: a = cv.c[..., 3]; a[a > 0] = np.maximum(a[a > 0], 185)   # Farbe bleibt auf dunklem Grund sichtbar
            im = Image.fromarray(np.clip(cv.c, 0, 255).astype('uint8'), 'RGBA'); im.save(os.path.join(OUT, k + '.png'), optimize=True)
        except Exception as e: bad.append(k + ': ' + repr(e))
    print(len(keys), 'Items,', len(bad), 'ohne Bild:', bad)
if __name__ == '__main__': main()
