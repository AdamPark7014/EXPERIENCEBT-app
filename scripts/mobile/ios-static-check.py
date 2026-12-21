#!/usr/bin/env python3
"""Verificacion estatica del codigo Swift de ExperienceBT, sin Mac.

Por que existe: la app de iOS se escribe desde Windows y `xcodebuild` solo corre
en el runner de macOS. Entre que se escribe una pantalla y que CI la compila
puede pasar un dia entero, y errores triviales --un tipo declarado dos veces,
una llave sobrante, un `extension` sobre algo que no existe-- tumban la
compilacion entera del objetivo.

En NEXARA, que es de donde viene esta idea, el arbol de Swift llego a 45.000
lineas sin pasar por `xcodebuild` ni una vez. El primer intento saco cinco
redeclaraciones a nivel de fichero y una llave sobrante que dejaba dos
modificadores fuera de su `struct`. Este guion caza esa clase de fallo en
segundos y desde Windows.

NO sustituye a `xcodebuild`: no comprueba tipos, ni firmas de funcion, ni
disponibilidad de APIs. Cubre lo que mas se rompe cuando varios agentes
escriben en paralelo sobre el mismo arbol.

Que detecta:

  1. Delimitadores desbalanceados por fichero, ignorando cadenas y comentarios.
  2. Tipos declarados a nivel de fichero en dos sitios (colision de nombres).
  3. `extension X` donde X no se declara en el proyecto ni es un tipo del sistema.
  4. Claves del catalogo de modulos que el router no resuelve: compilan, pero
     al tocarlas el usuario cae en el caso por omision y ve una pantalla vacia.

Uso:
    python scripts/mobile/ios-static-check.py
    python scripts/mobile/ios-static-check.py --json

Devuelve 1 si encuentra algo, 0 si esta limpio.
"""

import collections
import json
import os
import re
import sys

# El guion vive en scripts/mobile: tres niveles hasta la raiz del repositorio.
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ROOT = os.path.join(REPO, 'apps', 'mobile-native', 'ios')

# Rutas canonicas del catalogo y del router. Si el arbol las mueve, el guion las
# busca por nombre de fichero antes de rendirse.
CATALOGO_REL = os.path.join('ExperienceBTApp', 'Catalog', 'ModuleCatalog.swift')
ROUTER_REL = os.path.join('ExperienceBTApp', 'UI', 'Modules', 'ModuleRouter.swift')

# Carpetas generadas: ni se leen ni cuentan.
IGNORAR = ('DerivedData', '.build', '.spm-cache', '.swiftpm', 'Pods')

# Declaraciones a nivel de fichero, ancladas en la columna 0. Las anidadas
# dentro de un tipo o de una funcion van indentadas y NO colisionan entre si:
# ese ancla es lo que separa un fallo real de decenas de falsos positivos
# (`Body`, `Empty`, `Fila` aparecen muchas veces, todas anidadas).
#
# El modificador se captura a proposito: a nivel de fichero `private` y
# `fileprivate` significan "visible solo aqui", asi que dos ficheros pueden
# declarar `private struct Cabecera` sin chocar. Sin esa distincion el guion
# denuncia codigo perfectamente valido.
TOP_DECL = re.compile(
    r'^((?:@\w+(?:\([^)\n]*\))?\s+|public\s+|internal\s+|private\s+|fileprivate\s+'
    r'|open\s+|final\s+|indirect\s+)*)'
    r'(struct|class|enum|protocol|actor)\s+([A-Z]\w*)', re.M)

# Un typealias tambien ocupa el nombre, y ademas es un destino legitimo de
# `extension`. Sin esto, extender un alias se denunciaba como huerfano.
TYPEALIAS = re.compile(
    r'^((?:public\s+|internal\s+|private\s+|fileprivate\s+)*)typealias\s+([A-Z]\w*)', re.M)

# `extension X` sobre un tipo que no existe tampoco compila.
EXT = re.compile(r'^extension\s+([A-Z]\w*)', re.M)

# Tipos del sistema sobre los que si es legitimo extender.
TIPOS_DEL_SISTEMA = {
    'String', 'Substring', 'Character', 'Int', 'Int64', 'Double', 'Float', 'Bool',
    'Date', 'DateComponents', 'DateFormatter', 'DateInterval', 'ISO8601DateFormatter',
    'Data', 'URL', 'URLComponents', 'URLQueryItem', 'URLSession', 'URLRequest',
    'HTTPURLResponse', 'URLError', 'Array', 'Set', 'Dictionary', 'Optional',
    'Result', 'Sequence', 'Collection', 'RandomAccessCollection', 'StringProtocol',
    'Comparable', 'Equatable', 'Hashable', 'Identifiable', 'Codable', 'Decodable',
    'Encodable', 'CodingKey', 'KeyedDecodingContainer', 'JSONDecoder', 'JSONEncoder',
    'NumberFormatter', 'Calendar', 'Locale', 'TimeZone', 'Measurement', 'Decimal',
    'Notification', 'NotificationCenter', 'UserDefaults', 'FileManager', 'Bundle',
    'ProcessInfo', 'NSAttributedString', 'NSError', 'Error', 'UUID', 'Timer',
    'TimeInterval', 'DispatchQueue', 'Task', 'Numeric', 'BinaryInteger',
    'BinaryFloatingPoint', 'AsyncStream', 'Duration', 'Logger', 'OSLog',
    # SwiftUI y UIKit
    'View', 'AnyView', 'EmptyView', 'Text', 'Image', 'Color', 'Font', 'Button',
    'List', 'Form', 'Section', 'ScrollView', 'LazyVStack', 'LazyHStack', 'Grid',
    'VStack', 'HStack', 'ZStack', 'Spacer', 'Divider', 'NavigationStack',
    'NavigationView', 'NavigationPath', 'NavigationLink', 'TabView', 'Toggle',
    'Picker', 'Slider', 'Stepper', 'TextField', 'SecureField', 'TextEditor',
    'ProgressView', 'Label', 'Menu', 'Sheet', 'Alert', 'ToolbarItem',
    'ContentUnavailableView', 'Binding', 'State', 'StateObject', 'ObservedObject',
    'EnvironmentObject', 'Environment', 'EnvironmentValues', 'EnvironmentKey',
    'PreferenceKey', 'Namespace', 'ScenePhase', 'Scene', 'WindowGroup', 'App',
    'ViewModifier', 'ButtonStyle', 'LabelStyle', 'ToggleStyle', 'Shape',
    'RoundedRectangle', 'Circle', 'Capsule', 'Path', 'Gradient', 'LinearGradient',
    'Animation', 'Alignment', 'EdgeInsets', 'Angle', 'Transaction',
    'ObservableObject', 'Published', 'PreviewProvider',
    'UIApplication', 'UIImage', 'UIColor', 'UIView', 'UIViewController',
    'UIViewRepresentable', 'UIImpactFeedbackGenerator', 'UINotificationFeedbackGenerator',
    'UIDevice', 'UIScreen', 'UIPasteboard',
    'CGFloat', 'CGPoint', 'CGSize', 'CGRect', 'CGColor',
    # Camara, red y bluetooth: lo que usa la puerta y la taquilla.
    'AVCaptureSession', 'AVCaptureDevice', 'AVCaptureMetadataOutput',
    'AVCaptureVideoPreviewLayer', 'AVMetadataObject', 'AVAudioSession',
    'NWPathMonitor', 'NWPath', 'CBCentralManager', 'CBPeripheral',
    'CBCharacteristic', 'EAAccessory', 'EASession',
}

# Tipos que vienen de un paquete de Swift declarado en `project.yml`. Vacio a
# proposito: hoy no hay ninguno. Si se anade uno (y solo entonces), sus tipos
# publicos van aqui para que extenderlos no salga como huerfano.
TIPOS_EXTERNOS = set()

# Cada lista del catalogo se enruta bajo un portal del router. Los nombres
# espejean `android/app/src/main/java/mx/experiencebt/mobile/catalog/ModuleCatalog.kt`,
# que declara exactamente dos: `eventGroups` y `platformGroups`. Se aceptan los
# alias en castellano porque el router puede nombrar el enum en cualquiera de
# los dos idiomas y no vamos a atarle las manos a quien escriba Swift.
PORTAL_DE_LISTA = {
    'eventGroups': {'event', 'events', 'evento', 'eventConsole', 'consola', 'console'},
    'eventModules': {'event', 'events', 'evento', 'eventConsole', 'consola', 'console'},
    'event': {'event', 'events', 'evento', 'eventConsole', 'consola', 'console'},
    'platformGroups': {'platform', 'plataforma'},
    'platformModules': {'platform', 'plataforma'},
    'platform': {'platform', 'plataforma'},
}

# Constructor de una entrada del catalogo. `ModuleGroup(...)` queda fuera a
# proposito: su primer literal es el identificador del grupo, no una clave de
# modulo, y contarlo llenaria el informe de huerfanos que no existen.
ENTRADA_MODULO = re.compile(r'\bModule(?:Def|Entry|Item)\s*\(\s*(?:key:\s*)?"([^"]+)"')

# `case (.evento, "overview")`, con o sin espacios.
CASO_TUPLA = re.compile(r'\(\s*\.(\w+)\s*,\s*"([^"]+)"\s*\)')
# `case (.evento, let clave)`: ese portal entero se delega a otro grafo.
CASO_DELEGADO = re.compile(r'case\s*\(\s*\.(\w+)\s*,\s*let\s+\w+\s*\)')
# `case (.events, _): EventWorkspaceView(`: el portal entero lo resuelve esa
# pantalla. No se da por bueno: se busca cada clave dentro de su fichero.
CASO_PANTALLA = re.compile(r'\(\s*\.(\w+)\s*,\s*_\s*\)\s*:\s*([A-Z]\w*)\s*\(')
# Formas en que una pantalla atiende una clave: `key == "x"` o una pestana.
CLAVE_ATENDIDA = re.compile(r'(?:\bkey\s*==\s*|\broute:\s*)"([^"]+)"')
# `case "overview":` o `case "a", "b":` en un switch que solo mira la clave.
CASO_CLAVE = re.compile(r'^\s*case\s+((?:"[^"]+"\s*,?\s*)+):', re.M)


def sin_texto(src):
    """Devuelve el fuente con cadenas y comentarios sustituidos por espacios.

    Contar llaves sobre el fuente crudo no sirve: una `}` dentro de una cadena,
    o una llave en un comentario, desbalancean la cuenta y llenan el informe de
    ruido. Se respeta la interpolacion de Swift --\\(algo)--, donde SI vuelve a
    haber codigo dentro de la cadena.

    La longitud se conserva caracter a caracter para que las posiciones sigan
    valiendo al calcular numeros de linea sobre el fuente original.
    """
    salida = []
    i = 0
    n = len(src)
    salto = chr(10)
    barra = chr(92)
    while i < n:
        c = src[i]
        # comentario de linea
        if c == '/' and i + 1 < n and src[i + 1] == '/':
            while i < n and src[i] != salto:
                salida.append(' ')
                i += 1
            continue
        # comentario de bloque, anidable en Swift
        if c == '/' and i + 1 < n and src[i + 1] == '*':
            nivel = 0
            while i < n:
                if src[i] == '/' and i + 1 < n and src[i + 1] == '*':
                    nivel += 1
                    salida.append('  ')
                    i += 2
                    continue
                if src[i] == '*' and i + 1 < n and src[i + 1] == '/':
                    nivel -= 1
                    salida.append('  ')
                    i += 2
                    if nivel == 0:
                        break
                    continue
                salida.append(salto if src[i] == salto else ' ')
                i += 1
            continue
        # cadena multilinea
        if src.startswith('"""', i):
            salida.append('   ')
            i += 3
            while i < n and not src.startswith('"""', i):
                salida.append(salto if src[i] == salto else ' ')
                i += 1
            salida.append('   ')
            i += 3
            continue
        # cadena normal, con interpolacion
        if c == '"':
            salida.append(' ')
            i += 1
            while i < n and src[i] != '"':
                if src[i] == barra and i + 1 < n:
                    if src[i + 1] == '(':
                        salida.append('  ')
                        i += 2
                        profundidad = 1
                        while i < n and profundidad > 0:
                            if src[i] == '(':
                                profundidad += 1
                            elif src[i] == ')':
                                profundidad -= 1
                                if profundidad == 0:
                                    salida.append(' ')
                                    i += 1
                                    break
                            salida.append(src[i])
                            i += 1
                        continue
                    salida.append('  ')
                    i += 2
                    continue
                salida.append(salto if src[i] == salto else ' ')
                i += 1
            if i < n:
                salida.append(' ')
                i += 1
            continue
        salida.append(c)
        i += 1
    return ''.join(salida)


def desbalance(src):
    """(cierres que sobran, aperturas sin cerrar) por posicion."""
    pares = {'}': '{', ')': '(', ']': '['}
    pila = []
    sobra = []
    for pos, ch in enumerate(src):
        if ch in '{([':
            pila.append((ch, pos))
        elif ch in pares:
            if pila and pila[-1][0] == pares[ch]:
                pila.pop()
            else:
                sobra.append((ch, pos))
    return sobra, pila


def linea_de(src, pos):
    return src.count(chr(10), 0, pos) + 1


def ficheros_swift():
    for carpeta, subcarpetas, ficheros in os.walk(ROOT):
        subcarpetas[:] = [d for d in subcarpetas
                          if d not in IGNORAR and not d.endswith('.xcodeproj')]
        for nombre in sorted(ficheros):
            if nombre.endswith('.swift'):
                yield os.path.join(carpeta, nombre)


def rel(ruta):
    return os.path.relpath(ruta, ROOT).replace(os.sep, '/')


def buscar(ruta_relativa, nombre_fichero):
    """Ruta canonica si existe; si no, el primer fichero con ese nombre."""
    canonica = os.path.join(ROOT, ruta_relativa)
    if os.path.exists(canonica):
        return canonica
    for carpeta, subcarpetas, ficheros in os.walk(ROOT):
        subcarpetas[:] = [d for d in subcarpetas
                          if d not in IGNORAR and not d.endswith('.xcodeproj')]
        if nombre_fichero in ficheros:
            return os.path.join(carpeta, nombre_fichero)
    return None


def bloque_corchetes(texto, inicio):
    """Contenido del `[...]` que empieza en `inicio`, con corchetes anidados."""
    profundidad = 0
    for pos in range(inicio, len(texto)):
        ch = texto[pos]
        if ch == '[':
            profundidad += 1
        elif ch == ']':
            profundidad -= 1
            if profundidad == 0:
                return texto[inicio + 1:pos]
    return ''


def listas_del_catalogo(texto):
    """{nombre de la lista: [claves de modulo]} para cada `static let ... = [`."""
    listas = {}
    for coincidencia in re.finditer(r'static\s+let\s+(\w+)\s*(?::[^=\n]+)?=\s*\[', texto):
        nombre = coincidencia.group(1)
        apertura = texto.index('[', coincidencia.end() - 1)
        cuerpo = bloque_corchetes(texto, apertura)
        claves = ENTRADA_MODULO.findall(cuerpo)
        if claves:
            listas[nombre] = claves
    return listas


def buscar_fichero(nombre):
    """Ruta de un fichero Swift por su nombre, o None."""
    for carpeta, subcarpetas, ficheros in os.walk(ROOT):
        subcarpetas[:] = [d for d in subcarpetas if d not in IGNORAR]
        if nombre in ficheros:
            return os.path.join(carpeta, nombre)
    return None


def modulos_huerfanos():
    """Claves del catalogo que el router no resuelve, y avisos informativos.

    Es el fallo mas caro que ha tenido el hermano Android de esta app: llego a
    haber miles de lineas de pantallas que nadie podia abrir porque su clave no
    estaba en el NavHost. El catalogo las anunciaba, el menu las pintaba, y al
    tocarlas salia una pantalla vacia. La comprobacion es barata; el sintoma,
    invisible hasta que lo ve un cliente.
    """
    problemas = []
    notas = []

    catalogo = buscar(CATALOGO_REL, 'ModuleCatalog.swift')
    router = buscar(ROUTER_REL, 'ModuleRouter.swift')

    if catalogo is None or router is None:
        faltan = []
        if catalogo is None:
            faltan.append(CATALOGO_REL.replace(os.sep, '/'))
        if router is None:
            faltan.append(ROUTER_REL.replace(os.sep, '/'))
        notas.append('Sin comprobar modulos huerfanos: no se encontro %s.'
                     % ' ni '.join(faltan))
        return problemas, notas

    with open(catalogo, encoding='utf-8', errors='ignore') as fh:
        cat = sin_texto_conservando_literales(fh.read())
    with open(router, encoding='utf-8', errors='ignore') as fh:
        rt = fh.read()

    listas = listas_del_catalogo(cat)
    if not listas:
        notas.append('%s no declara ninguna lista `static let ... = [ModuleDef("clave", ...)]` '
                     'reconocible; no se pudo comprobar el enrutado.' % rel(catalogo))
        return problemas, notas

    casos = set(CASO_TUPLA.findall(rt))
    delegados = set(CASO_DELEGADO.findall(rt))
    claves_sueltas = set()
    for grupo in CASO_CLAVE.findall(rt):
        claves_sueltas.update(re.findall(r'"([^"]+)"', grupo))

    # Lo que cada pantalla delegada atiende de verdad, leido de su fichero.
    for portal, pantalla in CASO_PANTALLA.findall(rt):
        ruta = buscar_fichero(pantalla + '.swift')
        if ruta is None:
            continue
        with open(ruta, encoding='utf-8', errors='ignore') as fh:
            fuente = fh.read()
        atendidas = set(CLAVE_ATENDIDA.findall(fuente))
        for grupo in CASO_CLAVE.findall(fuente):
            atendidas.update(re.findall(r'"([^"]+)"', grupo))
        casos.update((portal, clave) for clave in atendidas)

    if not casos and not delegados and not claves_sueltas:
        notas.append('%s no usa `case (.portal, "clave")` ni `case "clave"`: el guion no '
                     'reconoce su forma y no denuncia huerfanos para no mentir.' % rel(router))
        return problemas, notas

    huerfanas = []
    sin_portal = []
    for nombre, claves in sorted(listas.items()):
        portales = PORTAL_DE_LISTA.get(nombre)
        if not portales:
            sin_portal.append(nombre)
            continue
        if portales & delegados:
            continue
        for clave in claves:
            resuelta = clave in claves_sueltas or any((p, clave) in casos for p in portales)
            if not resuelta:
                huerfanas.append('%s/%s' % (nombre, clave))

    if sin_portal:
        notas.append('Listas del catalogo sin portal conocido, no comprobadas: %s. '
                     'Anadelas a PORTAL_DE_LISTA en este guion.' % ', '.join(sorted(sin_portal)))

    if huerfanas:
        problemas.append({
            'kind': 'modulo-huerfano',
            'symbol': ', '.join(huerfanas),
            'files': [rel(catalogo), rel(router)],
            'msg': '%d clave(s) del catalogo sin caso en ModuleRouter; el usuario las ve '
                   'en el menu y al tocarlas no se abre nada: %s'
                   % (len(huerfanas), ', '.join(huerfanas)),
        })

    return problemas, notas


def sin_texto_conservando_literales(src):
    """Como `sin_texto`, pero deja intactas las cadenas.

    El catalogo se lee para sacar las claves, que SON cadenas: borrarlas seria
    borrar justo el dato. Aqui solo estorban los comentarios, que es donde
    aparecen ejemplos de `ModuleDef("...")` que no existen en el codigo.
    """
    salida = []
    i = 0
    n = len(src)
    salto = chr(10)
    while i < n:
        c = src[i]
        if c == '/' and i + 1 < n and src[i + 1] == '/':
            while i < n and src[i] != salto:
                salida.append(' ')
                i += 1
            continue
        if c == '/' and i + 1 < n and src[i + 1] == '*':
            nivel = 0
            while i < n:
                if src[i] == '/' and i + 1 < n and src[i + 1] == '*':
                    nivel += 1
                    salida.append('  ')
                    i += 2
                    continue
                if src[i] == '*' and i + 1 < n and src[i + 1] == '/':
                    nivel -= 1
                    salida.append('  ')
                    i += 2
                    if nivel == 0:
                        break
                    continue
                salida.append(salto if src[i] == salto else ' ')
                i += 1
            continue
        salida.append(c)
        i += 1
    return ''.join(salida)


def analizar():
    declarados = collections.defaultdict(list)   # nombre -> [(fichero, linea, privado)]
    extensiones = collections.defaultdict(list)  # nombre -> [fichero]
    ficheros = list(ficheros_swift())
    problemas = []

    for ruta in ficheros:
        with open(ruta, encoding='utf-8', errors='ignore') as fh:
            src = fh.read()

        # Todo se analiza sobre el fuente limpio: un `struct` de ejemplo dentro
        # de un comentario de documentacion no es una declaracion.
        limpio = sin_texto(src)

        sobra, faltan = desbalance(limpio)
        if sobra or faltan:
            detalle = []
            for ch, pos in sobra[:3]:
                detalle.append("sobra '%s' en la linea %d" % (ch, linea_de(src, pos)))
            for ch, pos in faltan[:3]:
                detalle.append("falta cerrar '%s' abierto en la linea %d"
                               % (ch, linea_de(src, pos)))
            problemas.append({
                'kind': 'delimitadores',
                'symbol': rel(ruta),
                'files': [rel(ruta)],
                'msg': '%s: %s' % (rel(ruta), '; '.join(detalle)),
            })

        for coincidencia in TOP_DECL.finditer(limpio):
            modificadores = coincidencia.group(1)
            nombre = coincidencia.group(3)
            privado = 'private' in modificadores or 'fileprivate' in modificadores
            declarados[nombre].append((rel(ruta), linea_de(src, coincidencia.start()), privado))

        for coincidencia in TYPEALIAS.finditer(limpio):
            modificadores = coincidencia.group(1)
            nombre = coincidencia.group(2)
            privado = 'private' in modificadores or 'fileprivate' in modificadores
            declarados[nombre].append((rel(ruta), linea_de(src, coincidencia.start()), privado))

        for nombre in EXT.findall(limpio):
            extensiones[nombre].append(rel(ruta))

    for nombre, sitios in sorted(declarados.items()):
        visibles = [(fichero, linea) for fichero, linea, privado in sitios if not privado]
        if len(visibles) > 1:
            problemas.append({
                'kind': 'redeclaracion',
                'symbol': nombre,
                'files': ['%s:%d' % (fichero, linea) for fichero, linea in visibles],
                'msg': "'%s' se declara a nivel de fichero en %d sitios; en un mismo "
                       "objetivo eso es 'invalid redeclaration'" % (nombre, len(visibles)),
            })

    for nombre, sitios in sorted(extensiones.items()):
        if nombre in declarados or nombre in TIPOS_DEL_SISTEMA or nombre in TIPOS_EXTERNOS:
            continue
        problemas.append({
            'kind': 'extension-huerfana',
            'symbol': nombre,
            'files': sorted(set(sitios)),
            'msg': "`extension %s` pero '%s' no se declara en el proyecto. Si viene de un "
                   "paquete de Swift, anadelo a TIPOS_EXTERNOS en este guion." % (nombre, nombre),
        })

    huerfanos, notas = modulos_huerfanos()
    problemas.extend(huerfanos)

    return ficheros, declarados, problemas, notas


def main():
    if not os.path.isdir(ROOT):
        # Que el guion exista antes que el arbol de Swift es lo normal: el flujo
        # `mobile-ios.yml` tambien se dispara cuando cambia este fichero. Decirlo
        # y salir en verde es honesto; fallar aqui seria ruido permanente.
        print('No existe %s: todavia no hay codigo Swift que comprobar.'
              % os.path.relpath(ROOT, REPO).replace(os.sep, '/'))
        return 0

    ficheros, declarados, problemas, notas = analizar()

    if '--json' in sys.argv:
        print(json.dumps({'problemas': problemas, 'notas': notas},
                         ensure_ascii=False, indent=2))
        return 1 if problemas else 0

    print('Ficheros Swift analizados: %d' % len(ficheros))
    print('Tipos a nivel de fichero : %d' % len(declarados))

    for nota in notas:
        print('')
        print('  aviso: %s' % nota)

    if not problemas:
        print('')
        print('Sin problemas estructurales.')
        return 0

    rompen = [p for p in problemas if p['kind'] != 'modulo-huerfano']
    huerfanos = [p for p in problemas if p['kind'] == 'modulo-huerfano']

    print('')
    if rompen:
        print('%d problema(s) que rompen la compilacion:' % len(rompen))
    if huerfanos:
        # No rompen la construccion: rompen la pantalla. Presentarlos como un
        # error de compilacion mentiria sobre la gravedad, en los dos sentidos.
        print('%d aviso(s) de modulo inalcanzable (compila, pero no se abre):'
              % len(huerfanos))
    print('')
    for problema in problemas:
        print('  [%s] %s' % (problema['kind'], problema['msg']))
        for ruta in problema['files']:
            print('      %s' % ruta)
    return 1


if __name__ == '__main__':
    sys.exit(main())
