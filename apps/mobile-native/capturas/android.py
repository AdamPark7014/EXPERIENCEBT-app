"""Abre cada pantalla de la app del equipo en el emulador y toma su captura (CI).

    python3 android.py <apk> <carpeta de salida> <normal|oscuro|chico|letra|tableta|tableta-oscuro>

Entra por la pantalla de acceso, como cualquiera, contra `api-falsa.mjs`: las capturas son del código de siempre, sin
ningún modo de demostración dentro de la app.
"""
import os
import re
import subprocess
import sys
import time

APK, SALIDA, PARTE = sys.argv[1:4]
PKG = 'mx.experiencebt.mobile.debug'
ACT = PKG + '/mx.experiencebt.mobile.MainActivity'
PREFIJO = {'normal': '', 'chico': 'chico-', 'letra': 'letra13-', 'tableta': 'tableta-h-', 'oscuro': 'oscuro-', 'tableta-oscuro': 'tableta-oscuro-h-'}[PARTE]
TABLETA = PARTE.startswith('tableta')
OSCURO = PARTE.endswith('oscuro')
fallos = []
graves = []


def adb(*args, binario=False):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=60)
    return r.stdout if binario else r.stdout.decode('utf-8', 'ignore')


def sh(orden):
    return adb('shell', orden)


def pantalla():
    """Nodos visibles: (texto, x, y)."""
    for _ in range(4):
        sh('uiautomator dump /sdcard/v.xml')
        xml = adb('exec-out', 'cat', '/sdcard/v.xml')
        nodos = []
        for n in re.findall(r'<node [^>]*>', xml):
            t = re.search(r' text="([^"]*)"', n).group(1) or re.search(r' content-desc="([^"]*)"', n).group(1)
            x1, y1, x2, y2 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups())
            if t and x2 > x1 and y2 > y1:
                nodos.append((t, (x1 + x2) // 2, (y1 + y2) // 2))
        if nodos:
            return nodos
        time.sleep(1)
    return []


def esperar(*textos, segundos=25):
    fin = time.time() + segundos
    while time.time() < fin:
        vistos = pantalla()
        for t in textos:
            for n in vistos:
                if n[0].strip().lower() == t.lower():
                    return n
        time.sleep(0.5)
    return None


def tocar(*textos, segundos=12, bajar=0):
    """Toca el último nodo con ese texto (la barra de abajo va al final; en tableta el menú lateral va primero); con
    `bajar`, recorre la lista hasta hallarlo."""
    for intento in range(bajar + 1):
        fin = time.time() + (segundos if intento == 0 else 1)
        while True:
            hallados = [n for t in textos for n in pantalla() if n[0].strip().lower() == t.lower()]
            if hallados:
                _, x, y = hallados[0 if TABLETA else -1]
                sh(f'input tap {x} {y}')
                time.sleep(1.5)
                return True
            if time.time() > fin:
                break
        if intento < bajar:
            deslizar()
    fallos.append('no encontré ' + ' / '.join(textos))
    print('  !!', fallos[-1])
    return False


def deslizar():
    sh(f'input swipe {ANCHO // 2} {int(ALTO * .72)} {ANCHO // 2} {int(ALTO * .30)} 350')
    time.sleep(1.2)


def foto(nombre, espera=2.0):
    time.sleep(espera)
    if 'isn\'t responding' in sh('dumpsys window | grep -i "not responding\\|isn.t responding"'):
        sh('am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS')
        time.sleep(1)
    with open(os.path.join(SALIDA, f'{PREFIJO}{nombre}.png'), 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p', binario=True))
    print(nombre)


def tocar_que_empiece(prefijo):
    nodo = next((n for n in reversed(pantalla()) if n[0].startswith(prefijo) or prefijo == 'EBT-' and prefijo in n[0]), None)
    if nodo:
        sh(f'input tap {nodo[1]} {nodo[2]}')
        time.sleep(1.5)
    return bool(nodo)


def medir():
    return map(int, re.findall(r'(\d+)x(\d+)', sh('wm size'))[-1])


def liga(ruta):
    sh(f"am start -W -a android.intent.action.VIEW -d 'experiencebt://{ruta}' {PKG}")
    time.sleep(2.5)


def atras():
    sh('input keyevent 4')
    time.sleep(1.2)


os.makedirs(SALIDA, exist_ok=True)
sh('settings put global hide_error_dialogs 1')
if PARTE == 'chico':
    sh('wm size 720x1440')
    sh('wm density 320')
if PARTE == 'letra':
    sh('settings put system font_scale 1.3')
if TABLETA:  # 11 pulgadas acostada: 1280×800 dp
    sh('wm size 1920x1200')
    sh('wm density 240')
sh(f"cmd uimode night {'yes' if OSCURO else 'no'}")
time.sleep(2)
ANCHO, ALTO = medir()
print(adb('install', '-r', APK))
for p in ('CAMERA', 'BLUETOOTH_CONNECT', 'BLUETOOTH_SCAN'):
    sh(f'pm grant {PKG} android.permission.{p}')

# Acceso
sh(f'am start -W -n {ACT}')
esperar('Entrar', segundos=40)
foto('acceso')
tocar('Correo')
sh('input text equipo@ejemplo.test')
tocar('Contraseña')
sh('input text prueba-ci')
sh('input keyevent 66')
if not esperar('Clientes', 'Módulos', 'Tu cuenta', segundos=40):
    foto('acceso-atorado')
    sys.exit('no entró a la consola')

# Consola de plataforma
foto('plataforma-inicio')
deslizar(); foto('plataforma-inicio-abajo', 1)


def ir_a(modulo):
    """Abre un módulo: de la barra o del menú lateral si está a la vista; si no, desde «Módulos». Dice si hay que volver."""
    if TABLETA or any(n[0] == modulo and n[2] > ALTO * .85 for n in pantalla()):
        return tocar(modulo) and 'directo'
    tocar('Módulos')
    return tocar(modulo, bajar=2) and 'desde módulos'


def salir(como):
    if como == 'desde módulos':
        atras()


ir_a('Eventos'); foto('plataforma-eventos')
ir_a('Clientes'); foto('plataforma-clientes')
if tocar('Feria de Puebla'):
    foto('plataforma-cliente'); atras()


def adjuntar():
    """El cartel de muestra, por el selector de archivos del sistema."""
    if not tocar('Archivos o PDF'):
        return
    tocar('cartel-muestra.jpg')
    if not esperar('Deshacer', segundos=20):
        fallos.append('la IA no llenó el formulario')


adb('push', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cartel.jpg'), '/sdcard/Download/cartel-muestra.jpg')
sh('content call --uri content://media --method scan_volume --arg external_primary')
if tocar('Nuevo cliente'):
    foto('plataforma-cliente-nuevo'); adjuntar(); foto('plataforma-cliente-nuevo-ia')
    deslizar(); foto('plataforma-cliente-nuevo-ia-abajo', 1)
    if tocar('Dar de alta', bajar=4):
        foto('plataforma-cliente-nuevo-listo')
        if tocar('Dar de alta su evento'):
            foto('plataforma-evento-nuevo-ia', 3)
            for n in (2, 3, 4):
                deslizar(); foto(f'plataforma-evento-nuevo-ia-{n}', 1)
    atras()
# Recintos: la lista y uno en 3D (en un emulador sin tarjeta gráfica tarda)
como = ir_a('Recintos')
if como:
    foto('plataforma-recintos')
    if tocar('Arena de muestra', bajar=2):
        foto('plataforma-recinto-3d', 45); atras()
    salir(como)
if not TABLETA:
    tocar('Módulos'); foto('plataforma-modulos')
    if tocar('Editar'):
        foto('plataforma-favoritos'); tocar('Cerrar')
    if tocar('Módulo, evento, cliente o folio'):
        sh('input text noche'); atras(); foto('plataforma-buscar'); tocar('Limpiar búsqueda')
    deslizar(); foto('plataforma-modulos-abajo', 1)
como = ir_a('Ventas'); foto('plataforma-ordenes')
if tocar_que_empiece('EBT-'):
    foto('plataforma-orden')
    for boton, forma in (('Reenviar boletos', 'reenviar'), ('Corregir correo', 'correo')):
        if tocar(boton, bajar=2):
            foto(f'plataforma-orden-{forma}'); tocar('Cerrar')
    if tocar('Solicitar reembolso', bajar=5):
        foto('plataforma-reembolso'); tocar('Cerrar')
    atras()
if tocar('Buscar por comprador, evento o folio'):
    sh('input text zavala'); atras()
    if not esperar('Rocío Zavala'):
        fallos.append('no buscó en todas las compras')
    foto('plataforma-ordenes-buscar')
salir(como)
# Contabilidad: todos los clientes, uno, y uno de sus eventos
como = ir_a('Contabilidad')
if como:
    foto('plataforma-cuentas')
    if tocar('Producciones Ágora', bajar=3):
        foto('plataforma-cuentas-cliente')
        if tocar('Noche de Rock en la Explanada', bajar=3):
            foto('plataforma-cuentas-evento'); atras()
        atras()
    deslizar(); foto('plataforma-cuentas-abajo', 1)
    salir(como)
for modulo, nombre in (('Liquidaciones', 'liquidaciones'), ('Reportes', 'reportes'), ('Auditoría', 'auditoria'), ('Equipo', 'operadores')):
    como = ir_a(modulo)
    if como:
        foto(f'plataforma-{nombre}'); salir(como)
if not TABLETA:
    tocar('Inicio')
tocar('Tu cuenta'); foto('plataforma-cuenta')
if tocar('Cambiar contraseña', bajar=1):
    foto('plataforma-contrasena'); tocar('Cerrar')
atras()

# Consola de un evento: cada módulo por su liga
liga('eventos'); foto('mis-eventos')
for m in ('overview', 'schedule', 'orders', 'channels', 'boxoffices', 'reports', 'zones', 'mensajes', 'cortesias', 'espera', 'team', 'roles', 'audit', 'public', 'domains', 'settings'):
    liga(f'evento/ev-feria/{m}'); foto(f'evento-{m}')
    # Lo que se cambia de la venta sin salir de la app.
    for boton, forma in {'schedule': [('Cambiar', 'fechas-venta')], 'channels': [('Repartir boletos', 'reparto')],
                         'mensajes': [('Taquilla 1', 'conversacion')], 'espera': [('Avisar que hay lugares', 'espera-aviso')],
                         'settings': [('Entrada general', 'precio'), ('Cambiar', 'reglas'), ('Encender', 'fila')]}.get(m, []):
        if tocar(boton, bajar=2):
            foto(f'evento-{forma}')
            atras() if m == 'mensajes' else tocar('Cerrar')
    if m == 'schedule' and tocar('Cancelar evento', bajar=5):
        foto('evento-cancelar')
        if tocar('Motivo'):
            sh("input text 'El%sartista%scancelo%ssu%sgira'"); time.sleep(1)
            if tocar('Sí, cancelar evento'):
                foto('evento-cancelado')
    if m == 'reports' and tocar('Crear enlace', bajar=5):
        if tocar('Instagram'):
            foto('evento-enlace')
        tocar('Cerrar')
    if m in ('overview', 'schedule', 'reports', 'settings'):
        deslizar(); foto(f'evento-{m}-abajo', 1)
    atras()
liga('evento/ev-feria'); foto('evento-menu')

# Accesos
liga('evento/ev-feria/acceso'); foto('accesos-puerta', 4)
tocar('Puerta norte', segundos=6); foto('accesos-escanear')
for codigo, nombre in (('BOL-410', 'adelante'), ('BOL-USADO', 'rechazo')):
    if tocar('Teclear código'):
        if not any(n[0] == 'Validar' for n in pantalla()):
            fallos.append('no abrió el teclado de la puerta')
            continue
        tocar('Código del boleto', segundos=3)
        sh(f"input text '{codigo}'")
        time.sleep(1)
        nodo = next((n for n in pantalla() if n[0] == 'Validar'), None)
        if nodo:
            sh(f'input tap {nodo[1]} {nodo[2]}')
        # El veredicto dura poco: la foto va enseguida.
        foto(f'accesos-{nombre}', .05)
        time.sleep(3)
for t, n in (('Actividad', 'actividad'), ('Aforo', 'aforo'), ('Ajustes', 'ajustes')):
    tocar(t); foto(f'accesos-{n}')
if not TABLETA and tocar('Inicio'):
    foto('accesos-inicio')

# Taquilla: abrir turno y las pestañas
liga('evento/ev-feria/taquilla'); foto('taquilla-abrir')
print('Taquilla muestra:', [n[0] for n in pantalla()][:40])
if tocar('Ubicación', segundos=6):
    sh("input text 'Entrada%snorte'")
    atras()  # cierra el teclado
    tocar('Dar de alta y continuar', bajar=1); foto('taquilla-fondo')
    deslizar()
    if tocar_que_empiece('Abrir turno con'):
        esperar('Caja', segundos=12)
if any(n[0] == 'Caja' for n in pantalla()):
    tocar('Vender'); foto('taquilla-venta')
    # Dos tipos en la misma compra.
    tocar('Agregar Entrada general · General', 'Agregar Entrada general'); tocar('Agregar VIP · Frente al escenario', 'Agregar VIP'); foto('taquilla-mezcla')
    if tocar_que_empiece('Cobrar $'):
        foto('taquilla-cobro'); tocar('Nueva venta')
    for t, n in (('Boletos', 'boletos'), ('Caja', 'caja'), ('Ajustes', 'ajustes')):
        tocar(t); foto(f'taquilla-{n}')
        if t == 'Boletos':
            # Una de las últimas ventas se abre y se anula con PIN de gerente.
            if tocar_que_empiece('$1,227'):
                foto('taquilla-venta-abierta')
                if tocar('Anular venta', bajar=1) and tocar('PIN de gerente', segundos=4):
                    sh('input text 4821'); foto('taquilla-anular')
                    atras()  # cierra el teclado
                    if tocar_que_empiece('Anular $'):
                        foto('taquilla-anulada')
                tocar('Limpiar búsqueda', segundos=4)
            if tocar('Nombre, correo, folio o código', segundos=4):
                sh('input text Hern'); sh('input keyevent 66'); foto('taquilla-entregar')
                if tocar('Ya revisé su identificación y el nombre coincide', segundos=4) and tocar_que_empiece('Entregar sin imprimir'):
                    foto('taquilla-entregado')
        if t == 'Caja' and tocar('Importe a retirar', bajar=2):
            sh('input text 500'); atras()
            if tocar('Registrar retiro', bajar=1):
                foto('taquilla-retiro')
    if tocar('Escribir la dirección de la impresora', bajar=1):
        foto('taquilla-impresora'); atras()
    # Una venta sin respuesta: se guarda, el sistema la rechaza y, al insistir, entra.
    tocar('Vender'); tocar('Agregar VIP · Frente al escenario', 'Agregar VIP')
    resuelta = False
    if tocar_que_empiece('Cobrar $'):
        esperar('Nueva venta', segundos=15); foto('taquilla-guardada'); tocar('Nueva venta')
        esperar('Una venta cobrada no quedó registrada · toca para resolverla', segundos=30)
        if tocar_que_empiece('Una venta cobrada'):
            foto('taquilla-rechazada'); tocar('Quitar de la lista'); foto('taquilla-quitar'); tocar('Conservar')
            if tocar('Enviar ahora'):
                resuelta = esperar('Imprimir boletos', segundos=8) is not None; foto('taquilla-registrada'); tocar('Listo')
    if not resuelta:
        graves.append('la venta guardada no llegó al sistema')
    if not TABLETA and tocar('Inicio'):
        foto('taquilla-inicio')
        if tocar('Mensajes', bajar=1):
            foto('taquilla-mensajes'); atras()
else:
    fallos.append('la taquilla no abrió turno')

# La misma tableta, de pie
if TABLETA:
    PREFIJO = PREFIJO.replace('-h-', '-v-')
    sh('wm size 1200x1920')
    time.sleep(3)
    ANCHO, ALTO = medir()
    for ruta, nombre in (('evento/ev-feria/overview', 'evento-overview'), ('evento/ev-feria/orders', 'evento-orders'),
                         ('evento/ev-feria/acceso', 'accesos-escanear'), ('evento/ev-feria/taquilla', 'taquilla-venta'), ('eventos', 'mis-eventos')):
        liga(ruta); foto(nombre, 3)

registro = adb('logcat', '-d', '-s', 'AndroidRuntime:E')
print(registro[-6000:])
print('PENDIENTES DEL RECORRIDO:', fallos or 'ninguno')
# Una pantalla que cierra la app no puede pasar en verde.
if f'Process: {PKG}' in registro:
    sys.exit('La app se cerró durante el recorrido')
if graves:
    sys.exit('No funcionó: ' + '; '.join(graves))
