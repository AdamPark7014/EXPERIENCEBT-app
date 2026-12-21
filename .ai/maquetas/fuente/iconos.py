# blender -b -P iconos.py -- <salida> [claro,oscuro] [nombres]
# Juego de íconos 3D: cada uno se arma con las mismas piezas, luz, cámara y material.
import bpy, sys, math, os
from math import sin, cos, pi, radians
a = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(a[0]); MODOS = (a[1] if len(a) > 1 else 'claro').split(','); SOLO = a[2].split(',') if len(a) > 2 else None
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX', 'CUDA'):
    try:
        pr.compute_device_type = t; pr.get_devices()
        for d in pr.devices: d.use = True
        S.cycles.device = 'GPU'; break
    except Exception as e: print(e)
S.cycles.samples = 96; S.cycles.use_denoising = True; S.render.film_transparent = True
S.render.resolution_x = S.render.resolution_y = 512; S.view_settings.view_transform = 'Standard'
try: S.view_settings.look = 'None'
except Exception: pass
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'

def lin(h): return [((c / 255) / 12.92 if c / 255 <= .04045 else ((c / 255 + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) for i in (0, 2, 4))] + [1]
def mat(h, rug=.28, coat=.6, emi=0, metal=0, trans=0):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = rug; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08; b.inputs['Transmission Weight'].default_value = trans
    if emi: b.inputs['Emission Color'].default_value = lin(h); b.inputs['Emission Strength'].default_value = emi
    return m
def grad(h1, h2):
    m = mat(h1, .32, .5); n = m.node_tree.nodes; l = m.node_tree.links; tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); mr = n.new('ShaderNodeMapRange')
    mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1; r.color_ramp.elements[0].color = lin(h2); r.color_ramp.elements[1].color = lin(h1)
    l.new(tc.outputs['Object'], sp.inputs[0]); l.new(sp.outputs[1], mr.inputs[0]); l.new(mr.outputs[0], r.inputs[0]); l.new(r.outputs[0], n['Principled BSDF'].inputs['Base Color']); return m

objs = []
def red(pts, r):
    out = []; n = len(pts); rs = r if isinstance(r, (list, tuple)) else [r] * n
    for i in range(n):
        p, q, s = pts[i - 1], pts[i], pts[(i + 1) % n]; v1 = (p[0] - q[0], p[1] - q[1]); v2 = (s[0] - q[0], s[1] - q[1]); l1 = math.hypot(*v1); l2 = math.hypot(*v2); d = min(rs[i], l1 * .49, l2 * .49)
        if d < 1e-4: out.append(q); continue
        A = (q[0] + v1[0] / l1 * d, q[1] + v1[1] / l1 * d); B = (q[0] + v2[0] / l2 * d, q[1] + v2[1] / l2 * d)
        for k in range(9): t = k / 8; out.append(((1 - t) ** 2 * A[0] + 2 * t * (1 - t) * q[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * q[1] + t * t * B[1]))
    return out
def circ(x, y, r, n=48, ry=None): return [(x + r * cos(2 * pi * i / n), y + (ry or r) * sin(2 * pi * i / n)) for i in range(n)]
def rect(x, y, w, h, r=.08): return red([(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)], r)
def gira(p, g, cx=0, cy=0): g = radians(g); return [((x - cx) * cos(g) - (y - cy) * sin(g) + cx, (x - cx) * sin(g) + (y - cy) * cos(g) + cy) for x, y in p]
def forma(m, z, t, *spl, b=.035, off=True):
    c = bpy.data.curves.new('f', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = max(.001, t / 2 - b); c.bevel_depth = b; c.bevel_resolution = 5; c.offset = -b if off else 0
    for pts in spl:
        s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for p, (x, y) in zip(s.points, pts): p.co = (x, y, 0, 1)
    o = bpy.data.objects.new('f', c); o.location.z = z + t / 2; c.materials.append(m); S.collection.objects.link(o); objs.append(o); return o
def tubo(m, z, r, pts, cerrado=False):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 8; s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = cerrado
    for p, (x, y) in zip(s.points, pts): p.co = (x, y, 0, 1)
    o = bpy.data.objects.new('t', c); o.location.z = z + r; c.materials.append(m); S.collection.objects.link(o); objs.append(o)
    if not cerrado:
        for x, y in (pts[0], pts[-1]): bola(m, x, y, z + r, r)
def bola(m, x, y, z, r, sz=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=(x, y, z)); o = bpy.context.object; o.scale.z = sz; bpy.ops.object.shade_smooth(); o.data.materials.append(m); objs.append(o)
def arco(x, y, r, g1, g2, n=40): return [(x + r * cos(radians(g1 + (g2 - g1) * i / n)), y + r * sin(radians(g1 + (g2 - g1) * i / n))) for i in range(n + 1)]
def texto(m, s, x, y, tam, z, t=.12):
    c = bpy.data.curves.new('x', 'FONT'); c.body = s; c.size = tam; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = t / 2; c.bevel_depth = .015; c.bevel_resolution = 4
    c.font = bpy.data.fonts.load('C:/Windows/Fonts/segoeuib.ttf'); o = bpy.data.objects.new('x', c); o.location = (x, y, z + t / 2); c.materials.append(m); S.collection.objects.link(o); objs.append(o)
def chispa(x, y, r, k=.16):
    p = []
    for i in range(4):
        g = pi / 2 * i; h = g + pi / 4; g2 = g + pi / 2
        A = (r * cos(g), r * sin(g)); C = (r * k * cos(h) * .9, r * k * sin(h) * .9); B = (r * cos(g2), r * sin(g2))
        p += [(x + (1 - t) ** 2 * A[0] + 2 * t * (1 - t) * C[0] + t * t * B[0], y + (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * C[1] + t * t * B[1]) for t in [q / 14 for q in range(14)]]
    return p
def boleto(w, h, g=0, cx=0, cy=0, r=.1, mu=.11):
    p = red([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], r); q = []
    izq = arco(-w / 2, 0, mu, 90, -90); der = arco(w / 2, 0, mu, -90, -270)
    q = [t for t in p[0:9]] + [t for t in p[9:18]] + der + [t for t in p[18:27]] + [t for t in p[27:36]] + izq
    return [(x + cx, y + cy) for x, y in gira(q, g)]

Z = .1
# Cada ícono recibe W (pieza principal), A (acento) y T (tono del mosaico, para grabados).
def comprar(W, A, T):
    forma(A, Z, .12, boleto(1.12, .6, 14, .06, .15)); forma(W, Z + .14, .16, boleto(1.2, .64, -10, -.03, -.1));
    for k in range(4): forma(T, Z + .29, .03, circ(*gira([(.22, -.2 + k * .135)], -10)[0], .03), b=.006)
    e = [(-.22 + (.17 if i % 2 == 0 else .075) * sin(pi * i / 5), (.17 if i % 2 == 0 else .075) * cos(pi * i / 5)) for i in range(10)]; forma(A, Z + .29, .07, [(x - .03, y - .1) for x, y in gira(red(e, .02), -10)], b=.02)
def boletos(W, A, T):
    for x, y in ((-.31, .31), (.31, .31), (-.31, -.31)): forma(W, Z, .17, rect(x, y, .5, .5, .13), rect(x, y, .27, .27, .06)[::-1]); forma(A, Z, .2, rect(x, y, .17, .17, .05))
    for x, y, m in ((.17, -.17, W), (.45, -.17, A), (.31, -.31, W), (.17, -.45, A), (.45, -.45, W)): forma(m, Z, .17, rect(x, y, .145, .145, .045))
def llegar(W, A, T):
    forma(A, Z, .05, circ(0, -.5, .42, ry=.13), b=.02); c = arco(0, .17, .4, -28, 208); forma(W, Z + .07, .24, red(c + [(0, -.52)], [0] * len(c) + [.06]), circ(0, .17, .165)[::-1], b=.07); bola(A, 0, .17, Z + .17, .13)
def calendario(W, A, T):
    forma(W, Z, .16, rect(0, -.03, 1.02, .96, .19)); forma(A, Z + .13, .08, rect(0, .29, 1.02, .32, .15), b=.03)
    for x in (-.27, .27): tubo(W, Z + .12, .055, [(x, .34), (x, .58)])
    for i in range(3):
        for j in range(2): forma(A if (i, j) == (1, 1) else T, Z + .15, .05, rect(-.28 + i * .28, -.08 - j * .24, .16, .16, .05), b=.015)
def asistente(W, A, T): forma(W, Z, .24, chispa(-.1, -.06, .45, .36), b=.075, off=False); forma(A, Z + .06, .18, chispa(.4, .42, .2, .34), b=.045, off=False); forma(A, Z + .04, .14, chispa(.47, -.42, .1, .34), b=.032, off=False)
def recuperar(W, A, T):
    tubo(W, Z, .085, arco(0, 0, .47, 160, -130)); forma(W, Z, .17, red([(-.72, .1), (-.2, .1), (-.47, .42)][::-1], .05), b=.04) if 0 else forma(W, Z - .01, .19, red([(-.72, .3), (-.44, -.08), (-.2, .32)], .06), b=.05)
    tubo(A, Z + .02, .065, [(0, .24), (0, -.02), (.19, -.13)])
def compartir(W, A, T): tubo(W, Z + .06, .055, [(-.36, 0), (.33, .37)]); tubo(W, Z + .06, .055, [(-.36, 0), (.33, -.37)]); bola(W, -.36, 0, Z + .16, .22); bola(A, .35, .38, Z + .14, .19); bola(A, .35, -.38, Z + .14, .19)
def preguntas(W, A, T):
    forma(A, Z, .13, red([(-.02, -.5), (.44, -.5), (.6, -.64), (.58, -.4), (.6, .02), (-.02, .02)], .09)); b = rect(-.09, .13, .98, .78, .24); forma(W, Z + .13, .17, b); forma(W, Z + .13, .17, red([(-.42, -.16), (-.1, -.2), (-.46, -.5)], .05)); texto(T, '?', -.09, .13, .86, Z + .28, .06)
def mapa3d(W, A, T):
    # Recinto visto desde arriba: escenario, pista y tres gradas en herradura que suben hacia afuera
    forma(A, Z, .2, rect(0, .47, .52, .2, .06), b=.03)
    for i, (r1, r2) in enumerate(((.24, .37), (.43, .57), (.63, .78))):
        h = .1 + i * .11
        for g1, g2 in ((-161 + i * 4, -115), (-109, -71), (-65, -19 - i * 4)):
            forma(W if (i, g1) != (1, -109) else A, Z, h, arco(0, .28, r2, g1, g2, 24) + arco(0, .28, r1, g2, g1, 24), b=.022)
def cuenta(W, A, T): bola(W, 0, .27, Z + .2, .27); c = arco(0, -.5, .54, 0, 180); forma(A, Z, .26, red(c + [(-.54, -.55), (.54, -.55)], [0] * len(c) + [.08, .08]), b=.09)
def pago(W, A, T):
    g = -9; forma(A, Z, .1, gira(rect(.08, .17, 1.06, .68, .13), 10)); forma(W, Z + .13, .12, gira(rect(-.03, -.06, 1.12, .72, .13), g)); forma(T, Z + .23, .035, gira(rect(-.03, .1, 1.12, .13, .001), g), b=.004); forma(A, Z + .23, .06, gira(rect(-.38, -.2, .2, .15, .04), g), b=.02)
def avisos(W, A, T):
    d = [(-.52, -.3), (-.36, -.1), (-.34, .16), (-.25, .4), (0, .52), (.25, .4), (.34, .16), (.36, -.1), (.52, -.3)][::-1]; forma(W, Z, .24, red(d, [.06, .12, .15, .16, .2, .16, .15, .12, .06]), b=.08); bola(W, 0, .52, Z + .12, .085); c = arco(0, -.36, .15, 180, 360); forma(W, Z + .03, .17, c, b=.04); bola(A, .33, .37, Z + .26, .19)
def recibo(W, A, T):
    z = [(-.4, .58), (-.4, -.5)] + [(-.4 + .8 * (i + .5) / 5 if i % 1 else -.4 + .16 * i, -.5 if i % 2 == 0 else -.62) for i in range(1, 5)] + [(.4, -.5), (.4, .58)]; forma(W, Z, .13, red(z, .03));
    for y, w, m in ((.36, .46, T), (.14, .46, T), (-.08, .3, T), (-.3, .46, A)): forma(m, Z + .11, .06, rect((w - .46) / 2, y, w, .09, .045), b=.02)
def enviar(W, A, T): forma(W, Z, .12, red([(-.6, .08), (.62, .58), (-.08, -.12)], .05)); forma(A, Z + .04, .14, red([(.62, .58), (.12, -.62), (-.08, -.12)], .05));
def ventas(W, A, T):
    for i, h in enumerate((.36, .58, .82)): forma(W if i < 2 else A, Z, .2, rect(-.38 + i * .37, -.52 + h / 2, .26, h, .08), b=.05)
    tubo(W, Z + .24, .05, [(-.45, .1), (-.12, .3), (.1, .22), (.45, .56)])
def eventos(W, A, T):
    g = -38; forma(W, Z, .22, gira(red([(-.12, -.62), (.12, -.62), (.2, .08), (-.2, .08)], .06), g), b=.08); p = gira([(0, .3)], g)[0]; bola(A, *p, Z + .2, .29); q = gira([(-.21, .1), (.21, .1)], g); tubo(W, Z + .1, .07, q); forma(T, Z + .2, .05, gira(rect(0, -.16, .09, .16, .04), g), b=.015)
def taquilla(W, A, T):
    forma(W, Z, .14, rect(0, -.14, .96, .8, .1)); forma(T, Z + .12, .04, rect(0, -.02, .62, .3, .06), b=.012); forma(A, Z + .13, .12, rect(0, -.25, .8, .11, .05), b=.03)
    for i in range(4): x = -.42 + i * .28; forma(A if i % 2 == 0 else W, Z + .15, .14, red([(x - .14, .56), (x + .14, .56), (x + .14, .26)] + arco(x, .27, .14, 0, -180)[1:-1] + [(x - .14, .26)], 0), b=.025)
def accesos(W, A, T):
    for sx in (-1, 1):
        for sy in (-1, 1): tubo(W, Z, .065, [(sx * .54, sy * .24)] + [(sx * (.54 - .2 + .2 * cos(t)), sy * (.54 - .2 + .2 * sin(t))) for t in [pi / 2 * k / 10 for k in range(11)]] + [(sx * .24, sy * .54)])
    tubo(A, Z + .03, .095, [(-.27, .0), (-.07, -.2), (.29, .2)])
def equipo(W, A, T):
    bola(A, .3, .24, Z + .1, .2); c = arco(.3, -.42, .38, 0, 180); forma(A, Z, .16, c + [(-.08, -.46), (.68, -.46)], b=.03); bola(W, -.16, .27, Z + .28, .25); c = arco(-.16, -.5, .48, 0, 180); forma(W, Z + .14, .22, red(c + [(-.64, -.55), (.32, -.55)], [0] * len(c) + [.07, .07]), b=.08)
def clientes(W, A, T): forma(A, Z, .13, rect(0, .3, .5, .42, .12), rect(0, .3, .27, .3, .06)[::-1]); forma(W, Z + .05, .2, rect(0, -.1, 1.12, .8, .18), b=.06); forma(T, Z + .23, .035, rect(0, -.06, 1.1, .05, .001), b=.004); forma(A, Z + .2, .13, rect(0, -.07, .24, .2, .06), b=.03)
def arte(W, A, T):
    forma(W, Z, .13, rect(-.03, -.05, 1.08, .92, .18)); forma(T, Z + .11, .04, rect(-.03, -.05, .84, .68, .08), b=.012); forma(W, Z + .13, .07, red([(-.43, -.37), (.36, -.37), (.1, .02), (-.04, -.14), (-.2, .1)], .04), b=.02); forma(A, Z + .17, .16, chispa(.44, .42, .24, .34), b=.05, off=False); bola(A, -.27, .16, Z + .17, .075)
def cortes(W, A, T):
    for i in range(3): forma(A if i == 1 else W, Z + i * .02, .13, circ(-.2, -.4 + i * .15, .36, ry=.17), b=.04)
    forma(W, Z + .16, .15, circ(.2, .16, .43)); forma(A, Z + .29, .03, circ(.2, .16, .35), circ(.2, .16, .3)[::-1], b=.008); texto(A, '$', .2, .16, .62, Z + .28, .07)
def ajustes(W, A, T):
    p = []
    for i in range(8):
        for d, r in ((-13, .44), (-8, .6), (8, .6), (13, .44)): g = radians(i * 45 + d); p.append((r * cos(g), r * sin(g)))
    forma(W, Z, .22, red(p, .05), circ(0, 0, .2)[::-1], b=.05); bola(A, 0, 0, Z + .1, .14)
def reportes(W, A, T):
    def d(g1, g2, r1, r2, ox=0, oy=0): return [(x + ox, y + oy) for x, y in arco(0, 0, r2, g1, g2) + arco(0, 0, r1, g2, g1)]
    forma(W, Z, .16, d(98, 352, .3, .5), b=.05, off=False); forma(A, Z + .04, .2, d(9, 81, .3, .52, .06, .06), b=.05, off=False)

L = {  # nombre: (función, color arriba, color abajo, acento)
 'comprar': (comprar, '8b5cff', '5b2bd9', 'ffc24b'), 'boletos': (boletos, 'ff5c93', 'd11d5e', 'ffd3e2'), 'llegar': (llegar, '2fcf8b', '078a55', 'ff5a5a'), 'calendario': (calendario, 'ff7a5c', 'db3322', 'ff4d4d'),
 'asistente': (asistente, 'd05cff', '8420d6', 'ffd166'), 'mapa3d': (mapa3d, '27b8d6', '0a6f95', 'ffc24b'), 'enviar': (enviar, '4c9dff', '1457d9', 'bcd9ff'), 'compartir': (compartir, '38c5f0', '0b7cc4', 'ffe08a'),
 'recuperar': (recuperar, 'ffa53d', 'e0620d', 'fff0c9'), 'preguntas': (preguntas, '8291a8', '465268', 'ffc24b'), 'avisos': (avisos, 'ffc62e', 'ef8b00', 'f03e3e'), 'cuenta': (cuenta, '5b8cff', '2447c9', 'bcd0ff'),
 'pago': (pago, '34c3a5', '0b7f70', 'ffcf5c'), 'recibo': (recibo, '9a8cff', '5746d6', '7c5cff'), 'eventos': (eventos, 'ff5f7e', 'c71f4b', 'ffc24b'), 'ventas': (ventas, '3ecf8e', '0a8a5a', 'ffe066'),
 'taquilla': (taquilla, 'ff9b52', 'dd5312', 'ff5a3c'), 'accesos': (accesos, '2ec4d6', '0b7285', '7dffb0'), 'equipo': (equipo, '6c8cff', '3148c9', 'a9baff'), 'clientes': (clientes, 'b98a62', '7a4d2b', 'ffc24b'),
 'arte': (arte, 'f062d0', 'a821a8', 'ffd84d'), 'cortes': (cortes, '58c76a', '23833a', 'f2b01e'), 'reportes': (reportes, '4db5ff', '1770c9', 'ffb52e'), 'ajustes': (ajustes, '8d97a8', '4d5666', 'c9d2e0'),
}
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.36; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); co.location = (0, -2.2, 8); co.rotation_euler = (math.atan2(2.2, 8), 0, 0); S.camera = co
def luz(x, y, z, e, tam, col=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = tam; l.color = col; o = bpy.data.objects.new('l', l); o.location = (x, y, z); S.collection.objects.link(o)
    from mathutils import Vector
    o.rotation_euler = (-Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
luz(-2.6, 3.2, 4.5, 260, 2.6); luz(3.5, -1.5, 4, 70, 3, (1, .95, .9)); luz(0, -4, 3, 40, 3)
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42
def squircle(r=1, n=96, e=5): return [(r * abs(cos(t)) ** (2 / e) * (1 if cos(t) >= 0 else -1), r * abs(sin(t)) ** (2 / e) * (1 if sin(t) >= 0 else -1)) for t in [2 * pi * i / n for i in range(n)]]
for modo in MODOS:
    for n, (f, c1, c2, ac) in L.items():
        if SOLO and n not in SOLO: continue
        for o in objs: bpy.data.objects.remove(o, do_unlink=True)
        objs.clear()
        if modo == 'claro': base = grad(c1, c2); W = mat('ffffff', .3, .7); A = mat(ac, .3, .7); T = mat(c2, .5, .2)
        else: base = grad('343843', '15171d'); W = mat(c1, .25, .9, .35); A = mat(ac, .25, .9, .3); T = mat('15171d', .5, .2)
        forma(base, -.16, .26, squircle(), b=.07); f(W, A, T)
        S.render.filepath = f'{OUT}/{n}-{modo}.png'; bpy.ops.render.render(write_still=True)
