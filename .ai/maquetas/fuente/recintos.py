# blender -b -P recintos.py -- <salida.png> <parametros.json> [ancho alto muestras]
# Una plantilla = geometría paramétrica + piezas compartidas (butaca, persona, armadura, bocina, pantalla).
# El JSON trae solo lo que cambia entre eventos.
import bpy, sys, json, os, math
import numpy as np
from math import sin, cos, pi, radians, hypot
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(a[0]); P = json.load(open(a[1], encoding='utf8'))
W, H, N = (int(a[2]), int(a[3]), int(a[4])) if len(a) > 4 else (800, 500, 48)
R = np.random.default_rng(P.get('semilla', 7))
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = True
C = S.cycles; C.device = 'GPU'; C.samples = N; C.use_denoising = True; C.max_bounces = 6; C.sample_clamp_indirect = 4; C.use_light_tree = True
S.render.resolution_x = W; S.render.resolution_y = H; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = P.get('exposicion', 0)

def lin(h): h = h.lstrip('#'); return [((c / 255) / 12.92 if c / 255 <= .04045 else ((c / 255 + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) for i in (0, 2, 4))] + [1]
_m = {}
def mat(h, rug=.6, emi=0, metal=0, coat=0, alfa=1):
    k = (h, rug, emi, metal, coat, alfa)
    if k in _m: return _m[k]
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; i = b.inputs
    i['Base Color'].default_value = lin(h); i['Roughness'].default_value = rug; i['Metallic'].default_value = metal; i['Coat Weight'].default_value = coat; i['Alpha'].default_value = alfa
    if emi: i['Emission Color'].default_value = lin(h); i['Emission Strength'].default_value = emi
    _m[k] = m; return m
def matcol(rug=.7, emi=0, coat=0):
    k = ('col', rug, emi, coat)
    if k in _m: return _m[k]
    m = mat('ffffff', rug + 1e-4, 0, 0, coat).copy(); n = m.node_tree.nodes; t = n.new('ShaderNodeAttribute'); t.attribute_name = 'col'; b = n['Principled BSDF']; m.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    if emi: m.node_tree.links.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emi
    _m[k] = m; return m
def ruido(m, esc, h1, h2, bump=0, det=6):
    m = m.copy(); n = m.node_tree.nodes; l = m.node_tree.links; tc = n.new('ShaderNodeTexCoord'); x = n.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = esc; x.inputs['Detail'].default_value = det; r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = lin(h1); r.color_ramp.elements[1].color = lin(h2); r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .65
    l.new(tc.outputs['Object'], x.inputs['Vector']); l.new(x.outputs[0], r.inputs[0]); b = n['Principled BSDF']; l.new(r.outputs[0], b.inputs['Base Color'])
    if bump: u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; l.new(x.outputs[0], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
    return m
def malla(v, f, m, col=None, suave=False):
    me = bpy.data.meshes.new('x'); me.from_pydata([tuple(p) for p in v] if not isinstance(v, np.ndarray) else v.tolist(), [], f if isinstance(f, list) else f.tolist()); me.materials.append(m)
    if col is not None: c = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.asarray(col, 'f').ravel())
    if suave: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    o = bpy.data.objects.new('x', me); S.collection.objects.link(o); return o
def caja(x, y, z, w, d, h, m, g=0, bis=0):  # centro en x,y; z = base
    v = [(sx * w / 2, sy * d / 2, sz * h) for sz in (0, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; o = malla(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m); o.location = (x, y, z); o.rotation_euler.z = g
    if bis: b = o.modifiers.new('b', 'BEVEL'); b.width = bis; b.segments = 3
    return o
def tubo(p, q, r, m, n=8):
    p, q = Vector(p), Vector(q); d = q - p; bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=d.length, location=(p + q) / 2); o = bpy.context.object; o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(m); return o
def lineas(segs, r, m):  # muchos tubos en una sola curva
    c = bpy.data.curves.new('l', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 1
    for s in segs:
        sp = c.splines.new('POLY'); sp.points.add(len(s) - 1)
        for k, p in zip(sp.points, s): k.co = (*p, 1)
    c.materials.append(m); o = bpy.data.objects.new('l', c); S.collection.objects.link(o); return o
def disco(x, y, z, r, m, n=64, r0=0):
    if r0: v = [(x + q * cos(2 * pi * i / n), y + q * sin(2 * pi * i / n), z) for q in (r0, r) for i in range(n)]; f = [(i, (i + 1) % n, n + (i + 1) % n, n + i)[::-1] for i in range(n)]
    else: v = [(x + r * cos(2 * pi * i / n), y + r * sin(2 * pi * i / n), z) for i in range(n)]; f = [tuple(range(n))]
    return malla(v, f, m)
def armadura(p, q, m, s=.5, r=.035):
    p, q = Vector(p), Vector(q); d = q - p; L = d.length; d.normalize(); u = d.cross(Vector((0, 0, 1))) if abs(d.z) < .9 else Vector((1, 0, 0)); u.normalize(); w = d.cross(u); n = max(2, int(L / s)); E = [(u * i + w * j) * s / 2 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    g = [[p + e, q + e] for e in E]
    for k in range(4): e1, e2 = E[k], E[(k + 1) % 4]; g.append([p + d * (L * i / n) + (e1 if i % 2 else e2) for i in range(n + 1)])
    lineas(g, r, m)
# ---------- piezas base ----------
def base(partes):
    V, F, G = [], [], []; n = 0
    for v, f, g in partes: V.append(np.asarray(v, float)); F += [tuple(i + n for i in q) for q in f]; G += [g] * len(v); n += len(v)
    return np.vstack(V), F, np.array(G)
def bloque(x, y, z, w, d, h, r=.03):
    ps = [];
    for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
        for t in (0, 1): g = {(1, 1): 0, (-1, 1): 90, (-1, -1): 180, (1, -1): 270}[(sx, sy)] + t * 90; ps.append((x + sx * (w / 2 - r) + r * cos(radians(g)), y + sy * (d / 2 - r) + r * sin(radians(g))))
    v = [(*p, z) for p in ps] + [(*p, z + h - r) for p in ps] + [(x + (p[0] - x) * .9, y + (p[1] - y) * .8, z + h) for p in ps]; n = 8
    return v, [tuple(range(n))[::-1], tuple(range(2 * n, 3 * n))] + [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in (0, 1) for i in range(n)]
def elip(x, y, z, rx, ry, rz, n=8, m=5):
    v = [(x, y, z - rz)] + [(x + rx * cos(2 * pi * i / n) * sin(pi * j / m), y + ry * sin(2 * pi * i / n) * sin(pi * j / m), z - rz * cos(pi * j / m)) for j in range(1, m) for i in range(n)] + [(x, y, z + rz)]
    f = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)] + [(1 + j * n + i, 1 + j * n + (i + 1) % n, 1 + (j + 1) * n + (i + 1) % n, 1 + (j + 1) * n + i) for j in range(m - 2) for i in range(n)] + [(1 + (m - 2) * n + i, 1 + (m - 2) * n + (i + 1) % n, len(v) - 1) for i in range(n)]
    return v, f
# mira hacia -Y. grupos: 0 color propio, 1 piel, 2 pantalón, 3 pelo, 4 fijo oscuro
BUTACA = base([(*bloque(0, 0, .3, .48, .44, .13), 0), (*bloque(0, .24, .38, .48, .11, .56, .04), 0), (*bloque(-.27, .02, .1, .05, .4, .48, .015), 4), (*bloque(.27, .02, .1, .05, .4, .48, .015), 4)])
SENTADO = base([(*elip(0, .06, .72, .19, .13, .32), 0), (*elip(0, .03, 1.17, .1, .115, .135), 1), (*elip(0, .06, 1.22, .108, .115, .11), 3), (*elip(-.1, -.16, .5, .085, .27, .09), 2), (*elip(.1, -.16, .5, .085, .27, .09), 2), (*elip(-.21, -.04, .7, .06, .13, .2), 0), (*elip(.21, -.04, .7, .06, .13, .2), 0)])
PIE = base([(*elip(0, 0, 1.17, .2, .13, .34), 0), (*elip(0, -.01, 1.62, .1, .115, .135), 1), (*elip(0, .02, 1.67, .108, .115, .11), 3), (*elip(-.09, 0, .48, .09, .1, .48), 2), (*elip(.09, 0, .48, .09, .1, .48), 2), (*elip(-.24, 0, 1.1, .055, .07, .3), 0), (*elip(.24, 0, 1.1, .055, .07, .3), 0)])
BRAZOS = base([(*elip(0, 0, 1.17, .2, .13, .34), 0), (*elip(0, -.01, 1.62, .1, .115, .135), 1), (*elip(0, .02, 1.67, .108, .115, .11), 3), (*elip(-.09, 0, .48, .09, .1, .48), 2), (*elip(.09, 0, .48, .09, .1, .48), 2), (*elip(-.24, -.05, 1.75, .05, .06, .32), 1), (*elip(.24, -.05, 1.75, .05, .06, .32), 1)])
PIEL = np.array([lin(c)[:3] for c in ('e8b48c', 'd39a70', 'b87b52', '8d5a3a', 'f0c8a4')]); PANT = np.array([lin(c)[:3] for c in ('26324a', '1a1c22', '4a4238', '5a6b86', '2c2c30')]); PELO = np.array([lin(c)[:3] for c in ('17110d', '2a1a10', '3b2415', '0d0d0f')])
ROPA = np.array([lin(c)[:3] for c in P.get('ropa', ['b5473f', 'ece8df', '34548f', 'c99a4a', '23262d', '4c7a68', '3b3f4a', 'c98f9d', '8fa9c4', 'b9b4a8', 'dcd6ca', '5d4a40', '2b3550', '767c88', 'f4f1ea'])])
def inst(b, pos, ang, esc=1, col=None, m=None, gente=False, suave=True):
    V, F, G = b; n = len(pos)
    if not n: return
    pos = np.asarray(pos, float); ang = np.broadcast_to(np.asarray(ang, float), n); esc = np.broadcast_to(np.asarray(esc, float), n); c, s = np.cos(ang)[:, None], np.sin(ang)[:, None]
    x = V[:, 0] * c - V[:, 1] * s; y = V[:, 0] * s + V[:, 1] * c; z = np.broadcast_to(V[:, 2], x.shape); v = np.stack([x, y, z], -1) * esc[:, None, None] + pos[:, None, :]
    K = np.ones((n, len(V), 4), 'f')
    if gente: tab = {0: ROPA[R.integers(0, len(ROPA), n)] * R.uniform(.7, 1.05, (n, 1)), 1: PIEL[R.integers(0, 5, n)], 2: PANT[R.integers(0, 5, n)], 3: PELO[R.integers(0, 4, n)]}
    else: cc = np.broadcast_to(np.asarray(col, float)[..., :3], (n, 3)); tab = {0: cc, 4: np.tile(lin('16181d')[:3], (n, 1))}
    for g, t in tab.items():
        i = np.where(G == g)[0]
        if len(i): K[:, i, :3] = t[:, None, :]
    tam = np.array([len(q) for q in F]); plano = np.concatenate([np.array(q) for q in F]); fo = (plano[None] + (np.arange(n) * len(V))[:, None]).ravel(); me = bpy.data.meshes.new('i'); me.vertices.add(n * len(V)); me.vertices.foreach_set('co', v.ravel().astype('f')); me.loops.add(len(fo)); me.loops.foreach_set('vertex_index', fo.astype('i')); t = np.tile(tam, n); me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(t)[:-1]]).astype('i'))
    if suave: me.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
    me.update(calc_edges=True); q = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); q.data.foreach_set('color', K.ravel()); me.materials.append(m or matcol()); o = bpy.data.objects.new('i', me); S.collection.objects.link(o)
def luz(p, a, e, tam=1, col='ffffff', tipo='AREA', ang=40):
    l = bpy.data.lights.new('l', tipo); l.energy = e; l.color = lin(col)[:3]
    if tipo == 'AREA': l.size = tam
    elif tipo == 'SPOT': l.spot_size = radians(ang); l.spot_blend = .4; l.shadow_soft_size = tam
    o = bpy.data.objects.new('l', l); o.location = p; o.rotation_euler = (Vector(a) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o); o.visible_camera = False; o.visible_glossy = tipo != 'AREA' or tam < 3
def haz(p, q, r, col, f=.5):  # haz de luz: cono que se desvanece
    p, q = Vector(p), Vector(q); d = q - p; n = 24; e = d.to_track_quat('Z', 'Y'); v = []; c = []
    for k in range(9):
        t = k / 8
        for i in range(n): v.append(p + e @ Vector(((.08 + r * t) * cos(2 * pi * i / n), (.08 + r * t) * sin(2 * pi * i / n), d.length * t))); c.append([f * (1 - t) ** 1.6] * 3 + [1])
    k = ('haz', col)
    if k not in _m:
        m = bpy.data.materials.new('h'); m.use_nodes = True; no = m.node_tree.nodes; l = m.node_tree.links; no.remove(no['Principled BSDF']); at = no.new('ShaderNodeAttribute'); at.attribute_name = 'col'; em = no.new('ShaderNodeEmission'); em.inputs[0].default_value = lin(col); tr = no.new('ShaderNodeBsdfTransparent'); ad = no.new('ShaderNodeAddShader'); lw = no.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5; mu = no.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; su = no.new('ShaderNodeMath'); su.operation = 'SUBTRACT'; su.inputs[0].default_value = 1
        l.new(lw.outputs[1], su.inputs[1]); l.new(at.outputs[2], mu.inputs[0]); l.new(su.outputs[0], mu.inputs[1]); l.new(mu.outputs[0], em.inputs[1]); l.new(em.outputs[0], ad.inputs[0]); l.new(tr.outputs[0], ad.inputs[1]); l.new(ad.outputs[0], no['Material Output'].inputs[0]); _m[k] = m
    o = malla(v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(8) for i in range(n)], _m[k], c, True); o.visible_shadow = False; o.visible_diffuse = False; o.visible_glossy = False
def imagen(x, y, z, w, h, ruta, g=0, f=2.2, inc=0):  # pantalla LED vertical, mira hacia -Y con g=0
    k = ('img', ruta, f)
    if k not in _m:
        m = bpy.data.materials.new('p'); m.use_nodes = True; no = m.node_tree.nodes; l = m.node_tree.links; no.remove(no['Principled BSDF']); t = no.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(ruta)); e = no.new('ShaderNodeEmission'); e.inputs[1].default_value = f; l.new(t.outputs[0], e.inputs[0]); l.new(e.outputs[0], no['Material Output'].inputs[0]); _m[k] = m
    o = malla([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [(0, 1, 2, 3)], _m[k]); u = o.data.uv_layers.new()
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): u.data[i].uv = c
    o.location = (x, y, z); o.rotation_euler = (inc, 0, g)
def texto(s, x, y, z, tam, m, g=0, acostado=False, ext=.04):
    c = bpy.data.curves.new('x', 'FONT'); c.body = s; c.size = tam; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = ext; c.font = bpy.data.fonts.load('C:/Windows/Fonts/segoeuib.ttf'); c.materials.append(m); o = bpy.data.objects.new('x', c); o.location = (x, y, z); o.rotation_euler = (0 if acostado else pi / 2, 0, g); S.collection.objects.link(o)
def cielo(modo):
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; n = w.node_tree.nodes; l = w.node_tree.links; b = n['Background']; tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); l.new(tc.outputs['Generated'], sp.inputs[0]); l.new(sp.outputs[2], r.inputs[0]); l.new(r.outputs[0], b.inputs[0]); e = r.color_ramp.elements
    T = {'noche': [(0, '1b2148'), (.12, '0d1230'), (.6, '03040c')], 'atardecer': [(0, 'ffb27a'), (.1, 'f58f86'), (.28, '8d84c9'), (.7, '35559c')], 'dia': [(0, 'e6f1fb'), (.15, 'a9d0f5'), (.7, '3f86dd')], 'interior': [(0, '0b0c12'), (.5, '0b0c12'), (1, '0b0c12')]}[modo]
    e[0].position, e[0].color = T[0][0], lin(T[0][1]); e[1].position, e[1].color = T[-1][0], lin(T[-1][1])
    for p, c in T[1:-1]: k = e.new(p); k.color = lin(c)
    b.inputs[1].default_value = {'noche': .7, 'atardecer': .75, 'dia': .85, 'interior': .4}[modo]
    if modo in ('atardecer', 'dia'):
        s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.2 if modo == 'dia' else 3; s.angle = .02; s.color = lin('fff1dc' if modo == 'dia' else 'ffb877')[:3]; o = bpy.data.objects.new('s', s); az = radians(P.get('sol', 215)); al = radians(48 if modo == 'dia' else 24); o.rotation_euler = Vector((-cos(az) * cos(al), -sin(az) * cos(al), -sin(al))).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
def camara(p, q, mm=35, foco=None, f=4):
    c = bpy.data.cameras.new('c'); c.lens = mm; c.clip_end = 2000; o = bpy.data.objects.new('c', c); o.location = p; o.rotation_euler = (Vector(q) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o); S.camera = o
    if foco: c.dof.use_dof = True; c.dof.focus_distance = foco; c.dof.aperture_fstop = f

COL = [lin(c)[:3] for c in P['colores']]; HEX = P['colores']; ARTE = P.get('arte')
METAL = mat('8d949e', .35, 0, .9); NEGRO = mat('14161b', .5); CONC = ruido(mat('9a9da3', .85), .6, 'a9abb0', '85888f', .15)
# ---------- gradería de anillo ----------
def ruta(A, B, r, d, n=20):  # rectángulo redondeado de medio-tamaño A,B abierto d; puntos y normales
    q = []
    for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(n + 1): g = pi / 2 * (k + i / n); q.append((sx * (A - r) + (r + d) * cos(g), sy * (B - r) + (r + d) * sin(g), g))
    return q
def anillo(A, B, r, d0, z0, filas, prof, alza, paso=.56, zonas=None, lleno=.75, pasillo=9.5, butaca=True, abre=None):
    v = []; f = []; n = None; asientos = []
    for i in range(filas):
        zi = z0 + i * alza
        for d, z in ((d0 + i * prof, zi - alza), (d0 + i * prof, zi), (d0 + (i + 1) * prof, zi)): q = ruta(A, B, r, d); n = len(q); v += [(x, y, z) for x, y, _ in q]
        q = ruta(A, B, r, d0 + (i + .5) * prof); L = 0; sig = paso
        for k in range(n):
            (x1, y1, g1), (x2, y2, g2) = q[k], q[(k + 1) % n]; l = hypot(x2 - x1, y2 - y1); g2 = g2 if k < n - 1 else 2 * pi
            while sig <= L + l:
                t = (sig - L) / l; x, y = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t; g = g1 + (g2 - g1) * t; sig += paso; esq = abs(x) > A - r and abs(y) > B - r
                if esq: cx = (abs(math.atan2(abs(y) - (B - r), abs(x) - (A - r))) / (pi / 2)); u = cx * max(2, round((r + d0 + filas * prof * .5) * pi / 2 / pasillo)); fuera = abs(u - round(u)) * pasillo < .65 or False
                else: s = x if abs(y) > B - r + .01 and abs(x) <= A - r else y; me = (A if s is x else B) - r; k2 = max(1, round(2 * me / pasillo)); u = (s + me) / (2 * me + 1e-6) * k2; fuera = abs(u - round(u)) * (2 * me / k2) < .6
                if fuera or (abre and abre(x, y)): continue
                asientos.append((x, y, zi, g - pi / 2, i))
            L += l
    for j in range(3 * filas - 1):
        for k in range(n): f.append((j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k))
    malla(v, f, CONC); s = np.array(asientos); zonas = zonas or (lambda s: np.zeros(len(s), int)); z = zonas(s); K = np.array(COL)[z % len(COL)]
    if butaca: inst(BUTACA, s[:, :3], s[:, 3], 1, K, matcol(.45))
    o = R.random(len(s)) < lleno; g = s[o]; p = g[:, :3] + np.array([0, 0, .02]); inst(SENTADO, p, g[:, 3] + R.uniform(-.25, .25, len(g)), R.uniform(.93, 1.07, len(g)), gente=True)
    return s
def banda(A, B, r, d, z, h, m):  # cinta LED o baranda
    q = ruta(A, B, r, d); n = len(q); malla([(x, y, z) for x, y, _ in q] + [(x, y, z + h) for x, y, _ in q], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m)
def multitud(xy, z=0, mira=(0, 0), brazos=.3):
    xy = np.asarray(xy); n = len(xy); g = np.arctan2(xy[:, 1] - mira[1], xy[:, 0] - mira[0]) - pi / 2 + R.uniform(-.3, .3, n); p = np.c_[xy, np.full(n, z)]; b = R.random(n) < brazos; e = R.uniform(.9, 1.08, n); inst(PIE, p[~b], g[~b], e[~b], gente=True); inst(BRAZOS, p[b], g[b], e[b], gente=True)
def regados(x0, x1, y0, y1, n, sep=.42):
    c = max(1, int((x1 - x0) / sep)); f = max(1, int((y1 - y0) / sep)); g = np.stack(np.meshgrid(np.arange(c), np.arange(f)), -1).reshape(-1, 2).astype(float); R.shuffle(g); g = g[:n]; return np.c_[x0 + (g[:, 0] + .5) * (x1 - x0) / c, y0 + (g[:, 1] + .5) * (y1 - y0) / f] + R.uniform(-.13, .13, (len(g), 2))
def bocinas(x, y, z, n=9, g=0):
    for i in range(n): t = i / n; caja(x, y - .5 * t * t * 1.2, z - i * .42, 1.25, .75, .38, NEGRO, g, .03)
    tubo((x, y, z + .4), (x, y, z + 2.2), .03, METAL)
def arbol(x, y, e=1):
    tubo((x, y, 0), (x, y, 2.6 * e), .16 * e, mat('5b4331', .9)); V = []; F = []; K = []; n = 0
    for _ in range(1100):
        g, h, q = R.uniform(0, 2 * pi), R.uniform(-1, 1), R.uniform(.55, 1) ** .5; c = np.array([x + 1.7 * e * q * cos(g) * (1 - h * h) ** .5, y + 1.7 * e * q * sin(g) * (1 - h * h) ** .5, 3.9 * e + 1.7 * e * q * h]); u, w = R.normal(size=3), R.normal(size=3); u *= .24 * e / np.linalg.norm(u); w *= .24 * e / np.linalg.norm(w); V += [c - u - w, c + u - w, c + u + w, c - u + w]; F.append((n, n + 1, n + 2, n + 3)); n += 4; t = R.uniform(.55, 1.1) * (.75 + .25 * h); K += [[.16 * t, .36 * t, .07 * t, 1]] * 4
    malla(np.array(V), F, matcol(.8), K)
def arboles(L):
    for x, y, e in L: arbol(x, y, e)
def carpa(x, y, w, d, h, c1, c2, g=0, luzc='ffd9a0', kiosco=True):  # puesto con toldo a rayas
    n = 8; v = []; f = []; k = []
    for i in range(n): x0, x1 = -w / 2 - .25 + (w + .5) * i / n, -w / 2 - .25 + (w + .5) * (i + 1) / n; b = len(v); v += [(x0, -d / 2 - .7, h - .5), (x1, -d / 2 - .7, h - .5), (x1, d / 2, h + .45), (x0, d / 2, h + .45), (x0, -d / 2 - .7, h - .85), (x1, -d / 2 - .7, h - .85)]; f += [(b, b + 1, b + 2, b + 3), (b + 4, b + 5, b + 1, b)]; k += [lin(c1 if i % 2 else c2)] * 6
    o = malla(v, f, matcol(.75), k); o.location = (x, y, 0); o.rotation_euler.z = g
    def pt(a, b): return x + a * cos(g) - b * sin(g), y + a * sin(g) + b * cos(g)
    for sx in (-1, 1):
        for sy in (-1, 1): p = pt(sx * w / 2, sy * d / 2); tubo((*p, 0), (*p, h + (.4 if sy > 0 else -.35)), .045, METAL)
    if kiosco: caja(*pt(0, -d / 2 + .3), 0, w - .1, .6, 1.05, mat(c1, .5), g, .03); caja(*pt(0, d / 2 - .1), 0, w, .08, h + .3, mat('f4efe6', .8), g)
    if luzc: q = pt(0, -d / 2 + .4); luz((*q, h - 1), (*q, 0), P.get('luzpuestos', 60), 1, luzc)

T = P['plantilla']
if T == 'coliseo':
    cielo('interior'); A, B, r = 21, 14.5, 6; med = P['centro']
    disco(0, 0, -.02, 90, mat('23262e', .5))
    if med == 'basquet':
        caja(0, 0, -.01, 34, 21, .05, mat(HEX[0], .35, coat=.5)); n = 60; v = []; f = []; k = []  # duela de tablas
        for i in range(n):
            for j in range(14): x0 = -14 + 28 * (j + (i % 3) / 3) / 14; x1 = min(14, x0 + 2); x0 = max(-14, x0); y0 = -7.5 + 15 * i / n; b = len(v); v += [(x0, y0, .05), (x1, y0, .05), (x1, y0 + 15 / n, .05), (x0, y0 + 15 / n, .05)]; f.append((b, b + 1, b + 2, b + 3)); t = R.uniform(.82, 1.08); k += [[.56 * t, .3 * t, .12 * t, 1]] * 4
        malla(v, f, matcol(.28, 0, .6), k); BL = mat('ffffff', .4); L = [[(-14, -7.5, .06), (14, -7.5, .06), (14, 7.5, .06), (-14, 7.5, .06), (-14, -7.5, .06)], [(0, -7.5, .06), (0, 7.5, .06)], [(1.8 * cos(t), 1.8 * sin(t), .06) for t in np.linspace(0, 2 * pi, 48)]]
        for s in (-1, 1):
            L += [[(s * 14, 6.6, .06), (s * 11, 6.6, .06)] + [(s * (12.4 - 6.75 * cos(t)), 6.75 * sin(t), .06) for t in np.linspace(1.36, -1.36, 40)] + [(s * 11, -6.6, .06), (s * 14, -6.6, .06)], [(s * (8.2 - 1.8 * cos(t)), 1.8 * sin(t), .06) for t in np.linspace(-pi / 2, pi / 2, 24)]]; caja(s * 11.1, 0, .051, 5.8, 4.9, .006, mat(HEX[0], .35, coat=.5))
            tubo((s * 16, 0, 0), (s * 15.4, 0, 3), .14, NEGRO); tubo((s * 15.4, 0, 3), (s * 12.9, 0, 3.4), .09, NEGRO); caja(s * 12.8, 0, 2.9, .06, 1.8, 1.05, mat('dfe9f2', .08, alfa=.45)); lineas([[(s * 12.35 + .23 * cos(t), .23 * sin(t), 3.05) for t in np.linspace(0, 2 * pi, 24)]], .02, mat('ff5a1f', .4)); lineas([[(s * 12.35 + .22 * cos(t), .22 * sin(t), 3.03), (s * 12.35 + .12 * cos(t + .3), .12 * sin(t + .3), 2.6)] for t in np.linspace(0, 2 * pi, 12)], .008, BL)
        lineas(L, .03, BL); disco(0, 0, .056, 1.75, mat(HEX[1], .35, coat=.5)); texto(P.get('letra', 'E'), 0, 0, .06, 2.1, BL, 0, True, .002)
        J = np.array([(-3, 1.4), (-6.5, 3.6), (-9, -1.6), (-5.2, -4), (-10.8, 1.2), (-4.1, .6), (-7.4, 2.8), (-8.1, -1.2), (-6.2, -3.4), (-10.1, .3)])
        for t, c in ((J[:5], ['ffffff']), (J[5:], [HEX[1]])): ROPA0 = ROPA; ROPA = np.array([lin(q)[:3] for q in c]); PT = PANT.copy(); PANT[:] = lin(c[0])[:3]; inst(BRAZOS if c != ['ffffff'] else PIE, np.c_[t, np.full(5, .05)], R.uniform(0, 6, 5), 1.13, gente=True); ROPA = ROPA0; PANT[:] = PT
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.125, location=(-3.4, 1.2, 1.35)); bpy.context.object.data.materials.append(mat('d8672a', .6))
        for y in (-9.3, 9.3): caja(0, y, 0, 14, .5, .72, mat("20242d", .4));
        xy = regados(-10, 10, 10.2, 11, 34, .6); inst(BUTACA, np.c_[xy, np.zeros(len(xy))], 0, 1, lin('20242c'));
    else:  # concierto o box: escenario al centro
        k = 6.2 if med == 'box' else 9; disco(0, 0, .01, 24, mat('1a1c24', .35)); caja(0, 0, 0, k + 1.4, k + 1.4, 1, NEGRO, 0, .05); caja(0, 0, 1, k + 1.2, k + 1.2, .06, mat('e9ebf0' if med == 'box' else '101218', .4))
        if med == 'box':
            for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)): tubo((sx * k / 2, sy * k / 2, 1), (sx * k / 2, sy * k / 2, 2.5), .07, mat(HEX[0] if sx > 0 else HEX[1], .4))
            for z in (1.45, 1.8, 2.15, 2.45): lineas([[(k / 2, k / 2, z), (-k / 2, k / 2, z), (-k / 2, -k / 2, z), (k / 2, -k / 2, z), (k / 2, k / 2, z)]], .025, mat('ffffff' if z < 2.4 else HEX[0], .5))
            multitud([(-.6, .3), (.6, -.2), (0, 1.6)], 1.06)
            for q in range(4):
                g = q * pi / 2; t = regados(-6, 6, 5.6, 9.4, 90, .75); x = t[:, 0] * cos(g) - t[:, 1] * sin(g); y = t[:, 0] * sin(g) + t[:, 1] * cos(g); inst(BUTACA, np.c_[x, y, np.zeros(len(x))], g, 1, COL[0], matcol(.45)); inst(SENTADO, np.c_[x, y, np.zeros(len(x))], g, 1, gente=True)
        for g in np.arange(0, 2 * pi, pi / 6): q = (12 * cos(g), 12 * sin(g), 14.5); haz(q, (2.2 * cos(g + .6), 2.2 * sin(g + .6), 1), 1.6, HEX[int(g * 2) % 2], .5)
    zona = lambda s: np.where(np.abs(s[:, 0]) > 21, 2, 0)
    a1 = anillo(A, B, r, 0, .9, 13, .85, .42, zonas=lambda s: np.where(s[:, 4] < 4, 0, 1), lleno=P['lleno'], abre=lambda x, y: abs(y) < 1.8 and x > 0); banda(A, B, r, -.05, 0, .95, mat(HEX[1], .5))
    banda(A, B, r, 12, 5.95, .9, mat(HEX[0], .4, 1.6));
    corte = (lambda x, y: y < -8) if P['vista'] == 'fuera' else None
    anillo(A, B, r, 12.2, 7.4, 13, .85, .55, zonas=lambda s: np.full(len(s), 2), lleno=P['lleno'] * .85)
    q = ruta(A, B, r, 23.6)
    if P['vista'] != 'fuera': banda(A, B, r, 23.4, 14, 5, mat('1b1e26', .7))
    # marcador
    for g in range(4): cx, cy = 2.75 * sin(g * pi / 2), -2.75 * cos(g * pi / 2); imagen(cx * 1.01, cy * 1.01, 11.4, 5.4, 3, ARTE, g * pi / 2, 1.6)
    caja(0, 0, 9.85, 5.45, 5.45, 3.1, NEGRO); caja(0, 0, 9.35, 4.6, 4.6, .45, mat(HEX[0], .4, 3)); caja(0, 0, 13, 5.9, 5.9, .4, mat(HEX[1], .4, 2.5))
    for x, y in ((-2, -2), (2, -2), (2, 2), (-2, 2)): tubo((x, y, 13.4), (x, y, 19), .04, METAL)
    if P['vista'] != 'fuera':
        for x in range(-36, 37, 9): armadura((x, -36, 18.8), (x, 36, 18.8), METAL, 1.1, .06)
        for y in range(-27, 28, 9): armadura((-42, y, 19.6), (42, y, 19.6), METAL, 1.1, .05)
    lz = mat('ffffff', .5, 25)
    for x in np.arange(-18, 19, 4.5):
        for y in (-12, 12):
            if P['vista'] != 'fuera': caja(x, y, 18, 1.1, .5, .2, lz)
            luz((x, y, 17.8), (x * .5, 0, 0), 420 if med == 'basquet' else 90, 1.2, 'fff6e8' if med == 'basquet' else HEX[0])
    for g in np.arange(0, 2 * pi, pi / 5): luz((27 * cos(g), 21 * sin(g), 19), (34 * cos(g), 28 * sin(g), 6), 700, 5, 'ccd9ff')
    if P['vista'] == 'fuera': camara((44, -58, 44), (0, 3, 3), 38)
    elif P['vista'] == 'asiento':
        s = a1[(a1[:, 4] == 9)]; i = np.argmin(np.hypot(s[:, 0] - 6, s[:, 1] + 23)); x, y, z = s[i, :3]; camara((x, y + .25, z + 1.42), (-3.4, 0, 2.6), 21)
    else: camara((33, -25.5, 13.4), (-4, 2, 3.4), 24)
elif T == 'estadio':
    cielo(P.get('cielo', 'atardecer')); A, B, r = 60, 41, 22
    for i in range(14): caja(-52.5 + 7.5 * (i + .5), 0, 0, 7.5, 74, .03, ruido(mat('3f8f3a', .9), 3, '3d8f38' if i % 2 else '55ab48', '347f31' if i % 2 else '4b9d40', .3))
    disco(0, 0, -.03, 200, mat('4a4d55', .9)); caja(0, 0, -.02, 118, 81, .03, mat('2f7a34', .9)); BL = mat('ffffff', .6); L = [[(-50, -32, .05), (50, -32, .05), (50, 32, .05), (-50, 32, .05), (-50, -32, .05)], [(0, -32, .05), (0, 32, .05)], [(9 * cos(t), 9 * sin(t), .05) for t in np.linspace(0, 2 * pi, 60)]]
    for s in (-1, 1): L += [[(s * 50, 20, .05), (s * 34, 20, .05), (s * 34, -20, .05), (s * 50, -20, .05)], [(s * 50, 9, .05), (s * 44.5, 9, .05), (s * 44.5, -9, .05), (s * 50, -9, .05)]]; lineas([[(s * 50, 3.7, 0), (s * 50, 3.7, 2.44), (s * 50, -3.7, 2.44), (s * 50, -3.7, 0)]], .08, BL); lineas([[(s * 50, y, 2.4), (s * 52, y, 0)] for y in np.arange(-3.7, 3.8, .4)], .012, BL)
    lineas(L, .07, BL); multitud(R.uniform((-40, -26), (40, 26), (22, 2)), .03, brazos=0)
    banda(A, B, r, -1.2, 0, 1, mat(HEX[0], .4, 1.5)); f1 = lambda s: np.where(np.abs(s[:, 0]) > 62, 2, 0)
    anillo(A, B, r, 0, 1.6, 20, .9, .42, .62, f1, P['lleno'], 14); banda(A, B, r, 18.2, 10, 1.1, mat(HEX[1], .4, 2.5)); anillo(A, B, r, 18.4, 12.4, 22, .9, .58, .62, lambda s: np.where(s[:, 4] < 6, 1, 0), P['lleno'], 14)
    banda(A, B, r, 38.6, 0, 27, mat('d9dce2', .6)); q1, q2 = ruta(A, B, r, 18), ruta(A, B, r, 42); n = len(q1); malla([(x, y, 32.5) for x, y, _ in q1] + [(x, y, 29) for x, y, _ in q2], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat('f3f5f8', .5)); lineas([[(q1[i][0], q1[i][1], 32), (q2[i][0], q2[i][1], 28.3)] for i in range(0, n, 2)], .16, METAL); banda(A, B, r, 17.9, 31.6, 1, mat('ffffff', .5, 6))
    for s in (-1, 1): imagen(s * 74, 0, 24, 22, 9, ARTE, s * pi / 2 * -1 if s < 0 else pi / 2 * -1 + pi, 2)
    for g in np.arange(0, 2 * pi, pi / 6): luz((76 * cos(g), 57 * sin(g), 31), (0, 0, 0), 9000, 5, 'f3f7ff')
    camara((92, -96, 62), (-2, 4, 2), 33) if P['vista'] == 'fuera' else camara((58, -46, 24), (-14, 4, 2), 22)
elif T == 'auditorio':
    cielo('interior'); MAD = ruido(mat('8a5a34', .42, coat=.15), 9, '8d5f3a', '80532f'); ALF = mat(P.get('alfombra', '3a1420'), .95)
    AZ = 28; fil = 24; foco = (0, 9); r0 = 7.6; pr_ = .95; al = .3
    caja(0, 0, -.6, 200, 200, .5, mat('0d0e13', .9)); v = []; f = []; n = 40; an = np.linspace(-pi / 2 - .72, -pi / 2 + .72, n)
    pts = [];
    for i in range(fil + 1):
        for z in (max(0, (i - 1)) * al, i * al): v += [(foco[0] + (r0 + i * pr_) * cos(t), foco[1] + (r0 + i * pr_) * sin(t), z) for t in an]
        if i < fil:
            rr = r0 + (i + .55) * pr_; m = int(rr * 1.36 / .58)
            for t in np.linspace(-.68, .68, m):
                if min(abs(t - .24), abs(t + .24)) * rr < .75: continue
                pts.append((foco[0] + rr * sin(t), foco[1] - rr * cos(t), i * al, t, i, t))
    for j in range(2 * fil + 1):
        for k in range(n - 1): f.append((j * n + k, j * n + k + 1, (j + 1) * n + k + 1, (j + 1) * n + k)[::-1])
    malla(v, f, ALF); s = np.array(pts); z = np.where(s[:, 4] < 5, 0, np.where(s[:, 4] < 13, 1, 2)); inst(BUTACA, s[:, :3], s[:, 3], 1, np.array(COL)[z], matcol(.6)); o = R.random(len(s)) < P['lleno']; inst(SENTADO, s[o, :3] + [0, 0, .02], s[o, 3], R.uniform(.8, 1.07, o.sum()), gente=True)
    # balcón
    bz = 7.2; rb = r0 + 13.5; v = []; f = []; pts = []
    for i in range(6):
        for zz in ((bz - .9 if i == 0 else bz + (i - 1) * .5), bz + i * .5): v += [(foco[0] + (rb + i * pr_) * cos(t), foco[1] + (rb + i * pr_) * sin(t), zz) for t in an]
        if i < 5: rr = rb + (i + .55) * pr_; pts += [(rr * sin(t), foco[1] - rr * cos(t), bz + i * .5, t) for t in np.linspace(-.68, .68, int(rr * 1.36 / .58)) if min(abs(t - .24), abs(t + .24)) * rr > .75]
    for j in range(11):
        for k in range(n - 1): f.append((j * n + k, j * n + k + 1, (j + 1) * n + k + 1, (j + 1) * n + k)[::-1])
    if P['vista'] == 'fuera':
        malla(v, f, ALF); b = np.array(pts); inst(BUTACA, b[:, :3], b[:, 3], 1, COL[2], matcol(.6)); o = R.random(len(b)) < P['lleno'] * .7; inst(SENTADO, b[o, :3], b[o, 3], 1, gente=True); c = [(foco[0] + (rb - .05) * cos(t), foco[1] + (rb - .05) * sin(t)) for t in an]; malla([(*p, bz - .9) for p in c] + [(*p, bz + .75) for p in c], [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)], MAD); lineas([[(*p, bz + .8) for p in c]], .04, mat('d9b36a', .3, 0, .9)); lineas([[(*p, bz - .85) for p in c]], .05, mat('ffd9a0', .4, 9))
    # escenario
    caja(0, 14, 0, 24, 14, 1.05, MAD); caja(0, 6.96, .15, 24, .08, .8, mat('241a18', .5)); n = 90; x = np.linspace(-10.5, 10.5, n)
    def tela(x0, x1, y, z0, z1, c, am=.22, k=40): xs = np.linspace(x0, x1, k * 4); malla([(q, y + am * sin(i * pi / 4), h) for h in (z0, z1) for i, q in enumerate(xs)], [(i, i + 1, len(xs) + i + 1, len(xs) + i) for i in range(len(xs) - 1)], mat(c, .75), suave=True)
    TE = P.get('telon', 'a3132a'); tela(-12, -8.3, 8, 1.05, 9.4, TE, .25, 9); tela(8.3, 12, 8, 1.05, 9.4, TE, .25, 9); tela(-12, 12, 7.8, 8, 9.6, TE, .18, 44); lineas([[(q, 7.65, 8 - .0) for q in np.linspace(-12, 12, 60)]], .07, mat('e7bd62', .3, 0, .9))
    imagen(0, 19, 5.1, 14.4, 8.1, ARTE, 0, 1.5); caja(0, 20.6, 0, 60, .4, 13, mat('0c0d12', .9))
    for s_ in (-1, 1): caja(s_ * 14.6, 8.6, 0, 5.6, .6, 13, MAD, s_ * -.32); [caja(s_ * (17.9 + i * 1.62), 5.4 - i * 3.9, 0, .35, 3.7, 12.2 - i * .1, MAD, s_ * .39) for i in range(4 if P['vista'] == 'fuera' else 7)]; [caja(s_ * (17.55 + i * 1.62), 5.2 - i * 3.9, 1.5, .1, .12, 8, mat('ffcf8f', .4, 14), s_ * .39) for i in range(4)]; bocinas(s_ * 12.4, 7.2, 9.6, 6)
    caja(0, 7.6, 9.6, 26, 1.2, 3.4, MAD); disco(0, 4, .01, 16, ALF)
    if P['vista'] != 'fuera':
        for i in range(5): o = caja(0, 4.6 - i * 4.4, 12.6 + i * .5, 24 + i * 2, 3.5, .18, MAD); o.rotation_euler.x = .13; caja(0, 2.5 - i * 4.4, 13 + i * .5, 22, .08, .08, mat('ffcf8f', .4, 10))
    # payasos y globos
    for i, x in enumerate((-3.6, 0, 3.4)): R0 = ROPA; ROPA = np.array([lin(('ffcf33', '32b8ff', 'ff5aa0')[i])[:3]]); PT = PANT.copy(); PANT[:] = lin(('ff4b4b', 'ff9d2e', '5bd16a')[i])[:3]; PE = PELO.copy(); PELO[:] = lin(('ff5a1f', '3ddc6b', 'ff3d8b')[i])[:3]; inst(BRAZOS, [(x, 10.6 + (i % 2), 1.05)], 0, 1.25, gente=True); ROPA = R0; PANT[:] = PT; PELO[:] = PE; bpy.ops.mesh.primitive_uv_sphere_add(radius=.05, location=(x, 10.6 + (i % 2) - .17, 3.07)); bpy.context.object.data.materials.append(mat('ff2020', .3))
    for s_ in (-1, 1):
        for i in range(16): bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=.42, location=(s_ * (7.4 + R.uniform(-.9, .9)), 9.8 + R.uniform(-.5, .5), 2 + i * .26)); q = bpy.context.object; q.scale.z = 1.15; bpy.ops.object.shade_smooth(); q.data.materials.append(mat(('ff4b5c', 'ffc933', '35b8ff', '5bd16a', 'b06bff')[i % 5], .18, coat=1))
    for x in np.linspace(-9, 9, 7): c = ('ffd38a', 'ff7ab8', '6cc8ff')[int(x) % 3]; luz((x, 6, 11.4), (x * .5, 12, 1.5), 900, .3, c, 'SPOT', 34); haz((x, 6.4, 11.2), (x * .5, 12, 1.2), 1.5, c, .22)
    luz((0, 4, 12), (0, 11, 2), 900, 4, 'fff0dc'); luz((0, -4, 14), (0, -8, 0), P.get('sala', 900), 14, 'ffd9b0')
    for x in (-10, 0, 10): luz((x, -16, 15), (x, -14, 0), 500, 5, 'ffd9b0')
    if P['vista'] == 'fuera': camara((19, -37, 25), (0, 1.5, 2.6), 36)
    elif P['vista'] == 'asiento': i = np.argmin(np.hypot(s[:, 0] - 1.2, s[:, 1] + 11.5)); camara((s[i, 0], s[i, 1] + .2, s[i, 2] + 1.36), (0, 14, 4), 23)
    else: camara((6.5, -13.8, 8.2), (-.4, 9, 3.9), 21)
elif T == 'explanada':
    noc = P['cielo'] == 'noche'; cielo(P['cielo']); pasto = P.get('piso') == 'pasto'
    malla([(-300, -300, 0), (300, -300, 0), (300, 300, 0), (-300, 300, 0)], [(0, 1, 2, 3)], ruido(mat('5f8f3f', .95), .35, '6d9c49', '4f7d34', .4) if pasto else ruido(mat('3a3d45', .8), .3, '454851', '30333b', .2))
    st = P['escenario']; w, h = st['ancho'], st['alto']; caja(0, 34, 0, w + 14, 14, 1.8, NEGRO); caja(0, 34, 1.8, w + 14, 14, .06, mat('1c1e25', .35)); caja(0, 26.95, .3, w + 14, .06, 1.1, mat(HEX[0], .4, 1.4 if noc else .5))
    if st.get('pasarela'): caja(0, 20, 0, 3.4, 14, 1.8, NEGRO); disco(0, 13, 1.83, 3.6, mat('1c1e25', .35)); tubo((0, 13, 0), (0, 13, 1.8), 3.6, NEGRO, 48); lineas([[(3.62 * cos(t), 13 + 3.62 * sin(t), 1.6) for t in np.linspace(0, 2 * pi, 60)]], .06, mat(HEX[0], .4, 12))
    imagen(0, 39.4, 1.9 + h / 2, w, h, ARTE, 0, 1.7 if noc else 1.5)
    for s in (-1, 1): imagen(s * (w / 2 + 6.6), 33.8, 1.9 + h * .42, 8.4, h * .8, P.get('arte2', ARTE), 0, 1.4); caja(s * (w / 2 + 6.6), 34.4, 1.8, 8.7, .5, h * .82, NEGRO)
    X = w / 2 + 11.6; Zt = h + 6
    for x in (-X, -X + 9.6, X - 9.6, X): [armadura((x, y, 0), (x, y, Zt), METAL, .9, .05) for y in (27.6, 40.4)]
    for y in (27.6, 34, 40.4): armadura((-X, y, Zt), (X, y, Zt), METAL, .9, .05)
    for x in np.linspace(-X, X, 7): armadura((x, 27.6, Zt), (x, 40.4, Zt), METAL, .9, .05)
    q = 24; an = np.linspace(-X - 1.5, X + 1.5, q); malla([(x, y, Zt + .6 + 3.2 * (1 - (x / (X + 1.5)) ** 2)) for y in (26, 41.6) for x in an], [(i, i + 1, q + i + 1, q + i) for i in range(q - 1)], mat('16181f' if noc else 'f1f2f5', .7), suave=True)
    for s in (-1, 1): bocinas(s * (w / 2 + 1.3), 27, Zt - 1.2, 11); [caja(s * (4 + i * 1.7), 26.2, 0, 1.4, 1, .75, NEGRO, 0, .03) for i in range(int(w / 4))]
    multitud([(0, 29.6), (-4.6, 30.8), (4.6, 30.8), (-8.4, 32)] + ([(0, 13.4)] if st.get('pasarela') else []), 1.86, (0, 60), .4); caja(0, 34.6, 1.86, 3.4, 2.4, .7, NEGRO); [tubo((x, y, 2.56), (x, y, 2.56 + hh), rr, mat('e8e9ee', .3, coat=1), 24) for x, y, rr, hh in ((0, 33.9, .34, .5), (-.8, 34.2, .24, .6), (.8, 34.2, .24, .6), (1.3, 34.9, .3, .4))]
    for s in (-1, 1): [caja(s * (3.4 + i * 1.05), 36.4, 1.86, .95, .55, 1.5, NEGRO, 0, .02) for i in range(3)]
    # zonas: cada una con su color de piso, valla y gente
    V = mat('c9ced6', .3, 0, .9); segs = []
    for i, z in enumerate(P['zonas']):
        x0, x1, y0, y1 = z['caja']; caja((x0 + x1) / 2, (y0 + y1) / 2, 0, x1 - x0, y1 - y0, .025 + i * .004, mat(z['color'], .8, .05 if noc else 0)); per = [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
        for (a1, b1), (a2, b2) in zip(per, per[1:]):
            L = hypot(a2 - a1, b2 - b1); n = int(L / 2.2)
            segs += [[(a1, b1, hh), (a2, b2, hh)] for hh in (.25, 1.1)] + [[(a1 + (a2 - a1) * k / n, b1 + (b2 - b1) * k / n, 0), (a1 + (a2 - a1) * k / n, b1 + (b2 - b1) * k / n, 1.1)] for k in range(n + 1)]
        g = regados(x0 + .6, x1 - .6, y0 + .6, y1 - .6, z['gente'])
        if st.get('pasarela'): g = g[~((np.abs(g[:, 0]) < 2.3) & (g[:, 1] > 12)) & (np.hypot(g[:, 0], g[:, 1] - 13) > 4.4)]
        if z.get('butacas'):
            xs = np.arange(x0 + 1, x1 - .8, .62); ys = np.arange(y0 + 1, y1 - .8, 1); b = np.array([(x, y, 0) for y in ys for x in xs if abs(abs(x) - (x1 - x0) / 6) > .7 and abs(x) > (4.8 if st.get('pasarela') else .7)]); inst(BUTACA, b, 0, 1, lin(z['color']), matcol(.5)); o = R.random(len(b)) < .8; inst(SENTADO, b[o], 0, 1, gente=True)
        else: multitud(g, 0, (0, 34), .35 if noc else .25)
    lineas(segs, .028, V)
    armadura((-3, -13, 0), (-3, -13, 6.5), METAL, .8); armadura((3, -13, 0), (3, -13, 6.5), METAL, .8); caja(0, -14, 0, 7, 4, 1.2, NEGRO); caja(0, -14, 6.4, 8, 5, .25, mat('20232b', .6)); luz((0, -14, 6), (0, -14, 0), 80, 2, 'ffd9a0')
    if noc:
        for i, x in enumerate(np.linspace(-X + 2, X - 2, 13)): c = HEX[i % len(HEX)]; haz((x, 27.4, Zt - .5), (x * 1.5 + R.uniform(-5, 5), -8 + R.uniform(-6, 8), 6), 2.2, c, .3); luz((x, 27.4, Zt - .6), (x * .9, 0, 0), 5200, .4, c, 'SPOT', 50); haz((x, 40, 2.2), (x * 1.35, 30, 32), 1.5, HEX[(i + 1) % len(HEX)], .5)
        luz((0, 25, Zt), (0, 32, 2), 5000, 6, 'fff0e0'); luz((0, 26, 9), (0, 0, 0), 9000, 14, HEX[0]); luz((0, -30, 30), (0, 0, 0), 9000, 30, '8fa4ff')
        g = regados(-24, 24, -22, 12, 260, 1.2); inst(base([(*bloque(0, 0, 1.95, .08, .012, .15, .004), 0)]), np.c_[g, np.zeros(len(g))], 0, 1, lin('ffffff'), mat('eaf2ff', .4, 9))
    if pasto:
        arboles([(s * (31 + R.uniform(0, 12)), y + R.uniform(-2, 2), R.uniform(1.3, 2.2)) for s in (-1, 1) for y in range(-34, 44, 7)] + [(x, 50 + R.uniform(0, 8), R.uniform(1.6, 2.6)) for x in range(-50, 51, 7)])
        for i, y in enumerate(range(-22, 14, 6)): c = HEX[i % len(HEX)]; carpa(-26.5, y, 4.4, 3, 2.9, c, 'fff6ea', pi / 2, None); carpa(26.5, y, 4.4, 3, 2.9, c, 'fff6ea', -pi / 2, None)
        g = np.r_[regados(-23.5, -20.5, -24, 16, 60, .8), regados(20.5, 23.5, -24, 16, 60, .8)]; multitud(g, 0, (0, 0), 0); bs = []
        for y in (-18, -8, 2): bs.append([(x, y, 7.4 - 1.5 * (1 - (x / 25) ** 2)) for x in np.linspace(-25, 25, 40)]); [tubo((s * 25, y, 0), (s * 25, y, 7.5), .07, METAL) for s in (-1, 1)]
        lineas(bs, .02, NEGRO); b = np.array([p for l in bs for p in l]); inst(base([(*elip(0, 0, -.12, .1, .1, .12), 0)]), b, 0, 1, lin('ffdf9a'), mat('ffd98a', .4, 12))
    camara(*P['camara'], P.get('mm', 30))
elif T == 'feria':
    cielo(P['cielo']); malla([(-200, -200, 0), (200, -200, 0), (200, 200, 0), (-200, 200, 0)], [(0, 1, 2, 3)], ruido(mat('c9a98a', .9), .5, 'cdb196', 'b0917a', .25)); disco(0, 0, .02, 13, ruido(mat('d8c2a8', .8), 2, 'e2cfb8', 'c9b095')); caja(0, -20, .01, 9, 40, .012, ruido(mat('d8c2a8', .8), 2, 'e2cfb8', 'c9b095')); caja(0, 0, .008, 64, 8, .012, ruido(mat('d8c2a8', .8), 2, 'e2cfb8', 'c9b095'))
    # rueda
    cx, cy, cz, rr = 11, 25, 17, 14.5; BL = mat('f6f7fa', .35, 0, .2); n = 20
    for d in (-1.3, 1.3):
        lineas([[(cx + q * cos(t), cy + d, cz + q * sin(t)) for t in np.linspace(0, 2 * pi, 81)] for q in (rr, rr - 1.4)], .11, BL); lineas([[(cx, cy + d, cz), (cx + rr * cos(t), cy + d, cz + rr * sin(t))] for t in np.arange(0, 2 * pi, 2 * pi / n)], .05, BL); lineas([[(cx + (rr if i % 2 else rr - 1.4) * cos(t), cy + d, cz + (rr if i % 2 else rr - 1.4) * sin(t)) for i, t in enumerate(np.linspace(0, 2 * pi, 81))]], .04, BL)
        for s in (-1, 1): tubo((cx + s * 7.5, cy + d * 2, 0), (cx, cy + d * 1.4, cz), .3, BL, 16)
        t = np.arange(0, 2 * pi, 2 * pi / 100); inst(base([(*elip(0, 0, 0, .13, .13, .13), 0)]), np.c_[cx + rr * np.cos(t), np.full(100, cy + d * 1.12), cz + rr * np.sin(t)], 0, 1, lin('ffffff'), mat(HEX[0], .4, 14))
        for k in range(n): t = np.linspace(2, rr - 2, 9); g = 2 * pi * k / n; inst(base([(*elip(0, 0, 0, .1, .1, .1), 0)]), np.c_[cx + t * cos(g), np.full(9, cy + d * 1.12), cz + t * sin(g)], 0, 1, lin('ffffff'), mat(HEX[(k % 3)], .4, 10))
    tubo((cx, cy - 2.2, cz), (cx, cy + 2.2, cz), .8, mat(HEX[0], .4), 24)
    for k in range(n): g = 2 * pi * k / n; x, z = cx + rr * cos(g), cz + rr * sin(g) - 1.5; c = mat(HEX[k % len(HEX)], .3, coat=.8); caja(x, cy, z - .9, 1.7, 1.7, 1, c, 0, .15); caja(x, cy, z + 1, 1.9, 1.9, .28, c, 0, .12); [tubo((x + sx * .75, cy + sy * .75, z), (x + sx * .75, cy + sy * .75, z + 1.05), .05, BL) for sx in (-1, 1) for sy in (-1, 1)]
    # carrusel
    x0, y0 = -13.5, 15; tubo((x0, y0, 0), (x0, y0, .5), 5.6, mat('f3e3c8', .5), 48); tubo((x0, y0, .5), (x0, y0, 5), 1, mat('fff3dd', .4, .3), 24); n = 24; v = [(x0, y0, 8.2)] + [(x0 + 6 * cos(2 * pi * i / n), y0 + 6 * sin(2 * pi * i / n), 5) for i in range(n)]
    for i in range(n): malla([v[0], v[1 + i], v[1 + (i + 1) % n], (*v[1 + (i + 1) % n][:2], 4.4), (*v[1 + i][:2], 4.4)], [(0, 1, 2), (1, 4, 3, 2)], mat(HEX[0] if i % 2 else 'fff6ea', .6))
    t = np.arange(0, 2 * pi, 2 * pi / 48); inst(base([(*elip(0, 0, 0, .11, .11, .11), 0)]), np.c_[x0 + 6 * np.cos(t), y0 + 6 * np.sin(t), np.full(48, 4.7)], 0, 1, lin('ffffff'), mat('ffd98a', .4, 14)); luz((x0, y0 - 1, 4.3), (x0, y0, 0), 500, 4, 'ffd9a0')
    CAB = base([(*elip(0, 0, 0, .55, .22, .26), 0), (*elip(.55, 0, .42, .15, .11, .36), 0), (*elip(.78, 0, .68, .24, .1, .12), 0)] + [(*elip(sx * .36, sy * .1, -.4, .06, .06, .32), 0) for sx in (-1, 1) for sy in (-1, 1)]); t = np.arange(0, 2 * pi, pi / 5); z = 1.7 + .3 * np.sin(t * 3); inst(CAB, np.c_[x0 + 4.3 * np.cos(t), y0 + 4.3 * np.sin(t), z], t + pi / 2, 1.15, np.array(COL)[np.arange(10) % len(COL)] * .5 + .5, matcol(.3, 0, .8)); [tubo((x0 + 4.3 * cos(q), y0 + 4.3 * sin(q), .5), (x0 + 4.3 * cos(q), y0 + 4.3 * sin(q), 5), .035, mat('e7bd62', .25, 0, .95)) for q in t]
    # puestos
    k = 0
    for y in range(-32, -6, 5):
        for s in (-1, 1): carpa(s * 9.4, y, 4.3, 3, 2.9, HEX[k % len(HEX)], 'fff6ea', s * -pi / 2); k += 1
    for x in list(range(-31, -15, 5)) + list(range(17, 33, 5)): carpa(x, 6.8, 4.3, 3, 2.9, HEX[k % len(HEX)], 'fff6ea', 0); k += 1
    # carpa grande y torre
    v = []; f = []; x0, y0, n = 34, 26, 24
    for i in range(n): b = len(v); g1, g2 = 2 * pi * i / n, 2 * pi * (i + 1) / n; v += [(x0, y0, 15), (x0 + 5 * cos(g1), y0 + 5 * sin(g1), 9.5), (x0 + 5 * cos(g2), y0 + 5 * sin(g2), 9.5), (x0 + 11 * cos(g1), y0 + 11 * sin(g1), 5.5), (x0 + 11 * cos(g2), y0 + 11 * sin(g2), 5.5), (x0 + 11 * cos(g1), y0 + 11 * sin(g1), 0), (x0 + 11 * cos(g2), y0 + 11 * sin(g2), 0)]; malla(v[b:], [(0, 1, 2), (1, 3, 4, 2), (3, 5, 6, 4)], mat(HEX[1] if i % 2 else 'fff6ea', .7))
    for x, y, zt in ((-34, 24, 1), (-27, 30, .8)): tubo((x, y, 0), (x, y, 20 * zt), .5, mat('f3f4f7', .4), 16); tubo((x, y, 12 * zt), (x, y, 13 * zt), 2.4, mat(HEX[2], .4), 32); inst(base([(*elip(0, 0, 0, .14, .14, .14), 0)]), [(x + 2.45 * cos(q), y + 2.45 * sin(q), 12.5 * zt) for q in np.arange(0, 6.2, .4)], 0, 1, lin('ffffff'), mat('ffd98a', .4, 14))
    # papel picado
    V = []; F = []; K = []; ls = []; n = 0
    for y in range(-34, 2, 3):
        l = [(x, y, 6.2 - 1.3 * (1 - (x / 7.4) ** 2)) for x in np.linspace(-7.4, 7.4, 25)]; ls.append(l); [tubo((s * 7.4, y, 0), (s * 7.4, y, 6.3), .05, METAL) for s in (-1, 1)]
        for i in range(24): p, q = l[i], l[i + 1]; d = R.uniform(-.12, .12); V += [(p[0] + .04, y, p[2] - .02), (q[0] - .04, y, q[2] - .02), (q[0] - .04, y + d, q[2] - .5), ((p[0] + q[0]) / 2, y + d, (p[2] + q[2]) / 2 - .66), (p[0] + .04, y + d, p[2] - .5)]; F.append(tuple(range(n, n + 5))); n += 5; K += [lin(('ff3d8b', 'ffc933', '2fb8e6', '5bd16a', 'ff7a2f', 'a964ff')[(i + y) % 6])] * 5
    malla(V, F, matcol(.8, .12), K); lineas(ls, .012, NEGRO); b = np.array([l[i] for l in ls for i in range(2, 24, 4)]); inst(base([(*elip(0, 0, .02, .09, .09, .1), 0)]), b, 0, 1, lin('ffffff'), mat('ffd98a', .4, 20))
    multitud(np.r_[regados(-4.3, 4.3, -38, -8, 210, .7), regados(-11, 11, -9, 9, 210, .8), regados(-30, -11, -3.6, 3.6, 90, .8), regados(11, 30, -3.6, 3.6, 90, .8)], 0, (R.uniform(-3, 3), 60), .06)
    arboles([(x + R.uniform(-2, 2), 42 + R.uniform(0, 9), R.uniform(1.4, 2.3)) for x in range(-60, 61, 6)] + [(s * R.uniform(16, 40), y, R.uniform(1, 1.7)) for s in (-1, 1) for y in range(-36, -12, 5)])
    texto(P['nombre'], 0, -8.2, 7.6, 1.5, mat('fff3dd', .4, 7), 0, False, .1); armadura((-6.6, -8, 0), (-6.6, -8, 8.6), BL, .6); armadura((6.6, -8, 0), (6.6, -8, 8.6), BL, .6); caja(0, -7.9, 6.7, 13, .25, 1.9, mat(HEX[0], .5, .25), 0, .1)
    camara(*P['camara'], P.get('mm', 30))
elif T == 'salon':
    cielo('interior'); PI = ruido(mat('c9b79c', .25, coat=.4), .8, 'd8c8af', 'bda889'); caja(0, 0, -.2, 34, 26, .2, PI); PA = mat('efe6d8', .7); caja(0, 13.1, 0, 34, .3, 7, PA); caja(-17.1, 0, 0, .3, 26, 7, PA); ORO = mat('d9b36a', .22, 0, .95); n = 0
    for x in np.arange(-14, 15, 5.6): caja(x, 12.9, .5, 3.6, .12, 5.2, mat('b9d4ef', .1, 1.5)); [caja(x + s * 2.15, 12.75, .1, .75, .2, 6.2, mat(HEX[0], .8), 0, .08) for s in (-1, 1)]; lineas([[(x - 1.8, 12.8, z), (x + 1.8, 12.8, z)] for z in (.5, 2.2, 4, 5.7)] + [[(x + q, 12.8, .5), (x + q, 12.8, 5.7)] for q in (-1.8, 0, 1.8)], .04, ORO)
    for y in np.arange(-9, 10, 6): caja(-16.9, y, 1, .1, 4, 3.6, mat('e3d6c1', .6), 0, .03); luz((-16.4, y, 5.2), (-17, y, 1), 25, .3, 'ffd9a0')
    caja(6.5, 9.8, 0, 11, 5.4, .8, mat('3a2a22', .4, coat=.4)); imagen(6.5, 12.4, 3.6, 7.6, 4.2, ARTE, 0, 1.5); multitud([(4.4, 9.4), (6.6, 8.8), (8.8, 9.6)], .8, (6, 60), .3)
    n = 0
    for i in range(12):
        for j in range(10): x, y = 1.9 + i * .8, -.6 + j * .75; caja(x, y, 0, .8, .75, .02, mat('f6f3ee' if (i + j) % 2 else '23222a', .15, coat=.8))
    multitud(regados(2.4, 10.6, 0, 6, 26, .9), .02, (6, 40), .4)
    MA = np.array([(x, y) for x in np.arange(-13.6, -1, 4.1) for y in np.arange(-9.6, 10, 4.1)] + [(x, y) for x in np.arange(2.9, 15, 4.1) for y in (-9.6, -5.5)] + [(14.4, -1.2), (14.4, 3)]); sil = [];
    for k, (x, y) in enumerate(MA):
        n = 48; malla([(x + q * cos(2 * pi * i / n), y + q * sin(2 * pi * i / n), z) for q, z in ((.02, .77), (.92, .77), (.95, .74)) for i in range(n)] + [(x + (1.03 + .05 * sin(i * pi / 2)) * cos(2 * pi * i / n), y + (1.03 + .05 * sin(i * pi / 2)) * sin(2 * pi * i / n), .03) for i in range(n)], [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)], mat('fbf8f2' if k % 3 else HEX[1], .8), suave=True)
        tubo((x, y, .77), (x, y, 1.15), .05, ORO); c = np.c_[x + R.uniform(-.2, .2, 14), y + R.uniform(-.2, .2, 14), 1.2 + R.uniform(-.08, .2, 14)]; inst(base([(*elip(0, 0, 0, .09, .09, .08), 0)]), c, 0, 1, np.array([lin(q)[:3] for q in (HEX[0], 'ffffff', HEX[2])])[R.integers(0, 3, 14)], matcol(.7)); t = np.arange(0, 2 * pi, pi / 4); inst(base([(*elip(0, 0, 0, .15, .15, .012, 16), 0)]), np.c_[x + .68 * np.cos(t), y + .68 * np.sin(t), np.full(8, .785)], 0, 1, lin('ffffff'), mat('ffffff', .1, coat=1)); sil += [(x + 1.42 * cos(q), y + 1.42 * sin(q), 0, q - pi / 2) for q in t]
    s = np.array(sil); inst(BUTACA, s[:, :3], s[:, 3], .95, lin(P.get('silla', 'e9dcc6')), matcol(.4)); o = R.random(len(s)) < P['lleno']; inst(SENTADO, s[o, :3], s[o, 3], 1, gente=True)
    for x in (-9.5, -1.5, 7):
        for y in (-5.5, 3.5):
            tubo((x, y, 6), (x, y, 9), .02, ORO)
            for q, z, n in ((1, 5.6, 16), (.65, 6, 10)): lineas([[(x + q * cos(t), y + q * sin(t), z) for t in np.linspace(0, 2 * pi, 40)]], .03, ORO); t = np.arange(n) * 2 * pi / n; inst(base([(*elip(0, 0, .14, .06, .06, .13), 0)]), np.c_[x + q * np.cos(t), y + q * np.sin(t), np.full(n, z)], 0, 1, lin('ffffff'), mat('ffdca6', .4, 16))
            luz((x, y, 5.4), (x, y, 0), 260, 1.6, 'ffdcb0')
    luz((10, -16, 13), (0, 0, 0), 1500, 10, 'fff1de'); luz((6.5, 5, 6.5), (6.5, 10, 1.5), 500, .5, HEX[0], 'SPOT', 60)
    camara((19.5, -22, 15.5), (-.6, .6, .8), 34)
S.render.filepath = OUT; S.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True); print('LISTO', OUT)
