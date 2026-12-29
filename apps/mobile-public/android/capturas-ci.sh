#!/usr/bin/env bash
# Capturas de la app pública para el capataz (CI), matriz de CAPATAZ-DISENO §2g-bis:
# teléfono normal (Pixel 6) y chico (360×720 dp), claro y oscuro, tableta, letra 1.3 y 2.0, vacío y sin señal.
# Horizontal: la app va en vertical en teléfonos (como Ticketmaster y AXS); se toma una para comprobarlo.
set -uo pipefail
DIR="$1"; PARTE="${2:-claro}"; PKG=mx.experiencebt.boletos.debug; ACT="$PKG/mx.experiencebt.boletos.MainActivity"
mkdir -p "$DIR/capturas"
# `experiencebt` es la app de las tiendas (todos los clientes); `feria`, su marca blanca de un solo cliente.
adb install -r "$DIR"/app/build/outputs/apk/experiencebt/debug/*.apk
FERIA=$(ls "$DIR"/app/build/outputs/apk/feria/debug/*.apk 2>/dev/null | head -n1)
[ -n "$FERIA" ] && adb install -r "$FERIA"
adb shell settings put global hide_error_dialogs 1 || true
adb shell cmd statusbar collapse || true
# El lanzador del emulador de CI se cuelga y su aviso «isn't responding» tapaba todas las capturas: se le mata y se cierra.
sin_avisos() {
  if adb shell dumpsys window 2>/dev/null | grep -q "Application Not Responding\|isn't responding"; then
    adb shell am force-stop com.google.android.apps.nexuslauncher || true
    adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1 || true
    sleep 1
  fi
}
# Con pantalla de tableta el emulador de CI a veces se cae: se vuelve a encender y se sigue donde iba.
MEDIDA=""
medida() { MEDIDA=$1; adb shell wm size "$1"; adb shell wm density "$2"; DENSIDAD=$2; }
CAIDAS=0
revivir() {
  [ "$(adb get-state 2>/dev/null)" = device ] && return 0
  CAIDAS=$((CAIDAS + 1)); [ "$CAIDAS" -gt 12 ] && { echo "Demasiadas caídas del emulador"; exit 0; }
  echo "El emulador se cayó: se enciende otra vez"
  "$ANDROID_HOME/emulator/emulator" -avd test -port 5554 -no-window -gpu "${GPU:-swiftshader_indirect}" -noaudio -no-boot-anim -camera-back none -memory 4096 > /dev/null 2>&1 &
  timeout 240 adb wait-for-device || return 1
  for _ in $(seq 60); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done
  sleep 5
  adb shell settings put global hide_error_dialogs 1 || true
  [ -n "$MEDIDA" ] && medida "$MEDIDA" "$DENSIDAD"
  sleep 3
}
tomar() {
  nombre=$1; shift
  revivir
  adb shell am force-stop "$PKG"
  adb shell am start -W -n "$ACT" "$@" > /dev/null
  sleep "${ESPERA:-8}"
  sin_avisos
  adb exec-out screencap -p > "$DIR/capturas/$pre$nombre.png"
  if [ ! -s "$DIR/capturas/$pre$nombre.png" ]; then
    revivir
    adb shell am start -W -n "$ACT" "$@" > /dev/null; sleep "${ESPERA:-8}"
    adb exec-out screencap -p > "$DIR/capturas/$pre$nombre.png"
  fi
  [ -s "$DIR/capturas/$pre$nombre.png" ] || { echo "sin captura: $pre$nombre"; rm -f "$DIR/capturas/$pre$nombre.png"; }
}
# Las cuatro pestañas, el evento con el color de su cliente y el boleto.
principales() {
  tomar inicio -e apariencia claro
  adb shell input swipe 300 1500 300 300 600; sleep 2; adb exec-out screencap -p > "$DIR/capturas/${pre}inicio-abajo.png"
  tomar inicio-comprador -e apariencia claro -e pantalla inicio-comprador
  adb shell input swipe 300 1500 300 700 600; sleep 2; adb exec-out screencap -p > "$DIR/capturas/${pre}inicio-comprador-abajo.png"
  tomar guardados -e apariencia claro -e pantalla guardados
  tomar buscar -e apariencia claro -e pantalla buscar
  tomar cartera -e apariencia claro -e pestana cartera
  tomar cuenta -e apariencia claro -e pantalla cuenta
  tomar evento -e apariencia claro -e pantalla evento
  tomar boleto -e apariencia claro --ez boleto true
  # Atajo del ícono, con la app cerrada.
  tomar atajo-buscar -e abrir buscar
  tomar widget -e apariencia claro -e pantalla widget
  adb shell dumpsys shortcut 2>/dev/null | grep -A60 "$PKG" | grep -E "shortLabel|rank" | head -12 || true
}
# Cada tipo de cuenta con lo suyo.
puestos() {
  ap=${1:-claro}; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  for p in comprador artista acceso taquilla recinto organizador administrador plataforma; do
    tomar "cuenta-$p$suf" -e apariencia "$ap" -e pantalla "cuenta-$p"
  done
}
# Lo que abre cada cuenta del equipo: sus módulos, contra la API de prueba (apps/mobile-native/capturas/api-falsa.mjs).
trabajos() {
  ap=${1:-claro}; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  for p in CAMERA BLUETOOTH_CONNECT BLUETOOTH_SCAN; do adb shell pm grant "$PKG" "android.permission.$p" || true; done
  ESPERA=12
  for p in acceso taquilla recinto organizador administrador plataforma; do tomar "trabajo-$p$suf" -e apariencia "$ap" -e pantalla "trabajo-$p"; done
  ESPERA=8
}
# DEMO `-e pantalla <nombre>`: evento, su día, asistente, compra, fila, recibo, recuperar y órdenes sin accesos.
nuevas() {
  ap=${1:-claro}; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  for p in evento-feria tu-dia aviso-activo asistente comprar-varias datos-asistentes fila-espera fila-turno detalle-compra recuperar \
    orden-fallida orden-reembolsada orden-cancelada orden-movida entrar cuenta-correo cuenta-codigo; do
    tomar "$p$suf" -e apariencia "$ap" -e pantalla "$p"
  done
}
# Ronda 9 (DEMO `-e cliente <cartelera|marca>`, clientes ficticios): Inicio de un cliente con varios eventos, detalle
# genérico, compra de varias ofertas con datos por boleto, y un cliente de un evento con su marca y ficha IA.
ronda9() {
  ap=${1:-claro}; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  tomar "cartelera$suf" -e apariencia "$ap" -e cliente cartelera
  tomar "transferir$suf" -e apariencia "$ap" --ez boleto true -e pantalla transferir-sesion
  tomar "cartelera-evento$suf" -e apariencia "$ap" -e cliente cartelera -e pantalla evento
  tomar "marca-inicio$suf" -e apariencia "$ap" -e cliente marca
  tomar "marca-comprar$suf" -e apariencia "$ap" -e cliente marca -e pestana comprar
  tomar "marca-cartera$suf" -e apariencia "$ap" -e cliente marca -e pestana cartera
  tomar "marca-info$suf" -e apariencia "$ap" -e cliente marca -e pestana info
}
# La marca blanca de la Feria: un solo cliente, con su rosa.
feria() {
  [ -n "$FERIA" ] || return 0
  local pkg0=$PKG act0=$ACT
  PKG=mx.experiencebt.boletos.feria.debug; ACT="$PKG/mx.experiencebt.boletos.MainActivity"
  tomar feria-inicio -e apariencia claro
  tomar feria-comprar -e apariencia claro -e pestana comprar
  tomar feria-boleto -e apariencia claro --ez boleto true
  PKG=$pkg0; ACT=$act0
}
# Recinto 3D: la escena tarda más en un emulador sin tarjeta gráfica.
mapas() {
  ap=${1:-claro}; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  ESPERA=30
  for p in comprar-mapa comprar-zona comprar-lugares comprar-pagar; do tomar "$p$suf" -e apariencia "$ap" -e pantalla "$p"; done
  ESPERA=8
}
# Las pantallas que cambian de forma en tableta: menú lateral, cuadrícula y dos columnas.
tableta() {
  ap=$1; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  tomar "inicio$suf" -e apariencia "$ap"
  adb shell input swipe 700 820 700 200 600; sleep 2
  adb exec-out screencap -p > "$DIR/capturas/${pre}inicio-abajo$suf.png"; [ -s "$DIR/capturas/${pre}inicio-abajo$suf.png" ] || rm -f "$DIR/capturas/${pre}inicio-abajo$suf.png"
  tomar "inicio-comprador$suf" -e apariencia "$ap" -e pantalla inicio-comprador
  tomar "cartera$suf" -e apariencia "$ap" -e pestana cartera
  tomar "boleto$suf" -e apariencia "$ap" --ez boleto true
  for p in buscar cuenta evento evento-feria cuenta-comprador cuenta-administrador cuenta-plataforma \
    tu-dia asistente comprar-varias detalle-compra entrar; do
    tomar "$p$suf" -e apariencia "$ap" -e pantalla "$p"
  done
  trabajos "$ap"
  mapas "$ap"
}
pre=""
case "$PARTE" in
  claro)
    principales; puestos; trabajos; nuevas; mapas; ronda9; feria
    # Sin señal (modo avión) y vacío (sin boletos guardados).
    adb shell cmd connectivity airplane-mode enable || adb shell settings put global airplane_mode_on 1
    sleep 3
    pre="sinred-"; tomar inicio -e apariencia claro; tomar evento -e apariencia claro -e pantalla evento; tomar boleto -e apariencia claro --ez boleto true
    adb shell cmd connectivity airplane-mode disable || adb shell settings put global airplane_mode_on 0
    sleep 3
    adb shell pm clear "$PKG" > /dev/null
    pre="vacio-"; tomar cartera -e apariencia claro -e pestana cartera --ez vacio true
    # Horizontal (al final: girar el emulador de CI a veces lo tira): debe quedarse en vertical.
    adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 1
    pre="horizontal-"; tomar inicio -e apariencia claro
    ;;
  oscuro)
    tomar inicio-oscuro -e apariencia oscuro
    tomar cartera-oscuro -e apariencia oscuro -e pestana cartera
    for p in inicio-comprador buscar cuenta evento; do tomar "$p-oscuro" -e apariencia oscuro -e pantalla "$p"; done
    puestos oscuro; trabajos oscuro; nuevas oscuro; mapas oscuro; ronda9 oscuro
    ;;
  tableta|tableta-b)
    # 1280×800 dp. Con el equipo «pixel_tablet» la pantalla ya es así; con un teléfono se le cambia la medida. Horizontal
    # primero: es como se usa.
    [ "${PERFIL:-}" = pixel_tablet ] || medida 1600x1000 200
    pre="tableta-h-"
    if [ "$PARTE" = tableta-b ]; then
      # Solo comprobar que llena la pantalla de una tableta de verdad, acostada y de pie.
      tomar inicio -e apariencia claro; tomar evento -e apariencia claro -e pantalla evento
      adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 1; sleep 3
      pre="tableta-v-"; tomar inicio -e apariencia claro; tomar evento -e apariencia claro -e pantalla evento
      exit 0
    fi
    tableta claro; tableta oscuro
    medida 1000x1600 200
    pre="tableta-v-"; tableta claro
    ;;
  letra)
    adb shell settings put system font_scale 1.3; pre="letra13-"; principales; trabajos; mapas
    ;;
  letra-grande)
    adb shell settings put system font_scale 2.0; pre="letra20-"; principales; puestos; nuevas; mapas
    ;;
  chico)
    adb shell wm size 720x1440; adb shell wm density 320
    pre="chico-"; principales; puestos; trabajos; nuevas; mapas
    ;;
esac
adb logcat -d | grep -E "Recinto|FATAL|AndroidRuntime: java" | tail -40 || true
exit 0
