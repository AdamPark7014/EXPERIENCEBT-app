"""Pasa los íconos renderizados por iconos.py a cada producto.  python exportar.py <carpeta de renders>
Android e iPhone llevan los que usa la app; panel, taquilla y tienda leen /iconos/<nombre>-claro.webp."""
import sys, os, json, glob
from PIL import Image
S = sys.argv[1]; R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
todos = sorted({os.path.basename(f).rsplit('-', 1)[0] for f in glob.glob(S + '/*-claro.png')})
panel = {'inicio', 'eventos', 'ventas', 'taquilla', 'accesos', 'equipo', 'clientes', 'arte', 'cortes', 'reportes', 'ajustes', 'buscar', 'chat', 'pagina', 'imprimir', 'entrega', 'pago', 'calendario', 'llegar', 'mapa3d', 'avisos', 'cuenta', 'recibo', 'regalo', 'escudo', 'info', 'preguntas', 'comprar', 'compartir', 'asistente', 'reloj', 'estrella', 'boletos', 'enviar', 'recuperar'}
fuera_app = {'ventas', 'clientes', 'arte', 'cortes', 'reportes', 'ajustes', 'pagina', 'imprimir', 'entrega', 'accesos'}
web = {'eventos', 'musica', 'comprar', 'asiento', 'boletos', 'reloj', 'calendario', 'llegar', 'camion', 'carro', 'estaciona', 'escudo', 'estrella', 'comida', 'bebida', 'equipo', 'ninos', 'rueda', 'fuego', 'camara', 'regalo', 'corazon', 'asistente', 'trofeo', 'mascara', 'accesible', 'info', 'mascota', 'hoja', 'taquilla'}
A = R + '/apps/mobile-public/android/app/src/main/res/drawable-nodpi/'; I = R + '/apps/mobile-public/ios/Resources/Assets.xcassets/'
def recorta(n, m):  # sin el aire del render: la losa llena el cuadro
    i = Image.open(f'{S}/{n}-{m}.png').convert('RGBA'); w = i.width; k = round(w * .07); return i.crop((k, k, w - k, w - k))
for n in todos:
    for m in ('claro', 'oscuro'):
        i = recorta(n, m)
        if n not in fuera_app:
            i.resize((192, 192), Image.LANCZOS).save(f'{A}mod_{n}_{m}.webp', quality=88)
            d = f'{I}mod-{n}.imageset'; os.makedirs(d, exist_ok=True); i.resize((168, 168), Image.LANCZOS).save(f'{d}/{n}-{m}.png', optimize=True)
            json.dump({'images': [{'idiom': 'universal', 'scale': '3x', 'filename': f'{n}-claro.png'}, {'idiom': 'universal', 'scale': '3x', 'filename': f'{n}-oscuro.png', 'appearances': [{'appearance': 'luminosity', 'value': 'dark'}]}], 'info': {'author': 'xcode', 'version': 1}}, open(d + '/Contents.json', 'w'), indent=2)
        for app, ok in (('admin', n in panel), ('taquilla', n in panel), ('web', n in web)):
            if ok and m == 'claro': d = f'{R}/apps/{app}/public/iconos'; os.makedirs(d, exist_ok=True); i.resize((144, 144), Image.LANCZOS).save(f'{d}/{n}-{m}.webp', quality=86)
print(len(todos), 'íconos')
