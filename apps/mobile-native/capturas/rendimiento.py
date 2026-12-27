"""Mide la versión que se publica (R8, sin depuración) en el emulador de CI.

    python3 rendimiento.py <publico|equipo> <salida.json> <version=apk>...

El emulador dibuja sin tarjeta gráfica y cada máquina de CI corre a su paso: los tiempos solo sirven para comparar una
versión contra otra en la misma máquina, por turnos (antes, ahora, antes, ahora), no para decir cuánto tarda un teléfono. La app del público lee la cartelera real (solo consultas); la del equipo, `api-falsa.mjs`.
"""
import json
import os
import re
import statistics
import subprocess
import sys
import time

APP, SALIDA = sys.argv[1:3]
VERSIONES = [v.split('=', 1) for v in sys.argv[3:]]
PKG, CLASE = {'publico': ('mx.experiencebt.boletos.medicion', 'mx.experiencebt.boletos.MainActivity'),
              'equipo': ('mx.experiencebt.mobile.medicion', 'mx.experiencebt.mobile.MainActivity')}[APP]
CAPTURAS = os.path.splitext(SALIDA)[0]
os.makedirs(CAPTURAS, exist_ok=True)


def adb(*args, binario=False):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=120)
    return r.stdout if binario else r.stdout.decode('utf-8', 'ignore')


def sh(orden):
    return adb('shell', orden)


def nodos():
    sh('uiautomator dump /sdcard/v.xml')
    hallados = []
    for n in re.findall(r'<node [^>]*>', adb('exec-out', 'cat', '/sdcard/v.xml')):
        t = re.search(r' text="([^"]*)"', n).group(1) or re.search(r' content-desc="([^"]*)"', n).group(1)
        x1, y1, x2, y2 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups())
        if t and x2 > x1 and y2 > y1:
            hallados.append((t, (x1 + x2) // 2, (y1 + y2) // 2))
    return hallados


def buscar(texto, segundos=20):
    fin = time.time() + segundos
    while time.time() < fin:
        for n in nodos():
            if texto.lower() in n[0].lower():
                return n
        time.sleep(.5)
    return None


def foto(nombre):
    with open(f'{CAPTURAS}/{TURNO}-{nombre}.png', 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p', binario=True))


def arranque(veces=8):
    """Milisegundos hasta el primer cuadro, con la app cerrada del todo."""
    tiempos = []
    for _ in range(veces):
        sh(f'am force-stop {PKG}')
        time.sleep(1.5)
        m = re.search(r'TotalTime: (\d+)', sh(f'am start -W -n {PKG}/{CLASE}'))
        if m:
            tiempos.append(int(m.group(1)))
        time.sleep(2)
    return {'mediana': statistics.median(tiempos), 'todos': tiempos} if tiempos else None


def cuadros(nombre, accion):
    """Cuadros atorados mientras corre `accion`, según el sistema."""
    sh(f'dumpsys gfxinfo {PKG} reset')
    accion()
    time.sleep(1)
    t = sh(f'dumpsys gfxinfo {PKG}')
    dato = lambda p: (re.search(p, t) or [None, None])[1]
    r = {'cuadros': dato(r'Total frames rendered: (\d+)'), 'atorados': dato(r'Janky frames: \d+ \(([\d.]+)%\)'),
         'p50': dato(r'50th percentile: (\d+)ms'), 'p90': dato(r'90th percentile: (\d+)ms'), 'p99': dato(r'99th percentile: (\d+)ms')}
    foto(nombre)
    return {k: float(v) if v else None for k, v in r.items()}


def deslizar(veces=6):
    for i in range(veces):
        a, b = (1700, 600) if i < veces // 2 else (600, 1700)
        sh(f'input swipe 540 {a} 540 {b} 250')
        time.sleep(.5)


def memoria():
    m = re.search(r'TOTAL PSS:\s+(\d+)', sh(f'dumpsys meminfo {PKG}'))
    return round(int(m.group(1)) / 1024) if m else None


def tocar(texto, segundos=20):
    n = buscar(texto, segundos)
    if n:
        sh(f'input tap {n[1]} {n[2]}')
        return True
    r['faltas'].append(f'no encontré {texto}')
    return False


def medir(version, apk):
    adb('logcat', '-c')
    print(version, adb('install', '-r', apk))
    for p in ('CAMERA', 'POST_NOTIFICATIONS', 'BLUETOOTH_CONNECT', 'BLUETOOTH_SCAN'):
        sh(f'pm grant {PKG} android.permission.{p}')
    # Primera apertura: deja el perfil de arranque instalado. Luego se compila como lo hace Google Play.
    sh(f'am start -W -n {PKG}/{CLASE}')
    time.sleep(12)
    foto('primera')
    if APP == 'equipo' and not buscar('Mis eventos', 6) and not buscar('Clientes', 2):
        tocar('Correo'); time.sleep(1); sh('input text equipo@ejemplo.test')
        tocar('Contraseña'); time.sleep(1); sh('input text prueba-ci'); sh('input keyevent 66')
        if not buscar('Clientes', 40):
            r['faltas'].append('no entró a la consola')
        foto('entrada')
    sh(f'am force-stop {PKG}')
    r['compilado'] = sh(f'cmd package compile -m speed-profile -f {PKG}').strip()
    r['arranque_ms'] = arranque()
    time.sleep(5)
    if APP == 'publico':
        r['inicio_deslizar'] = cuadros('inicio', deslizar)
        r['mb_inicio'] = memoria()
        if tocar('Buscar'):
            time.sleep(4)
            r['buscar_deslizar'] = cuadros('buscar', deslizar)
            visto = next((n for n in nodos() if 'desde $' in n[0].lower() or 'gratis' in n[0].lower()), None)
            if visto:
                r['evento_abrir'] = cuadros('evento', lambda: (sh(f'input tap {visto[1]} {visto[2] - 150}'), time.sleep(4)))
                r['evento_deslizar'] = cuadros('evento-abajo', deslizar)
                r['mb_evento'] = memoria()
            else:
                r['faltas'].append('no hay tarjeta de evento en Buscar')
    if APP == 'equipo':
        liga = lambda ruta: (sh(f"am start -W -a android.intent.action.VIEW -d 'experiencebt://{ruta}' {PKG}"), time.sleep(4))
        r['plataforma_deslizar'] = cuadros('plataforma', deslizar)
        r['evento_abrir'] = cuadros('evento', lambda: liga('evento/ev-feria/overview'))
        r['evento_deslizar'] = cuadros('evento-abajo', deslizar)
        r['taquilla_abrir'] = cuadros('taquilla', lambda: liga('evento/ev-feria/taquilla'))
        r['escaner_abrir'] = cuadros('escaner', lambda: liga('evento/ev-feria/acceso'))
        if tocar('Puerta norte', 8):
            r['escaner_en_vivo'] = cuadros('escaner-en-vivo', lambda: time.sleep(8))
        r['mb_escaner'] = memoria()
    r['fallas'] = [l for l in adb('logcat', '-d').splitlines() if 'FATAL EXCEPTION' in l or ('AndroidRuntime' in l and PKG in l)][-10:]


sh('settings put global hide_error_dialogs 1')
todo = {'app': APP, 'versiones': {}}
for ronda in (1, 2):
    for version, apk in VERSIONES:
        TURNO = f'{version}-{ronda}'
        r = {'mb_apk': round(os.path.getsize(apk) / 1e6, 1), 'faltas': []}
        medir(version, apk)
        todo['versiones'].setdefault(version, []).append(r)
        with open(SALIDA, 'w') as f:
            json.dump(todo, f, ensure_ascii=False, indent=1)
print(json.dumps(todo, ensure_ascii=False, indent=1))
