#!/usr/bin/env bash
# Capturas de la app pública para el capataz (CI), matriz de CAPATAZ-DISENO §2g-bis:
# teléfono normal (Pixel 6) y chico (360×720 dp), claro y oscuro, tableta, letra 1.3 y 2.0, vacío y sin señal.
# Horizontal: la app va en vertical en teléfonos (como Ticketmaster y AXS); se toma una para comprobarlo.
set -uo pipefail
DIR="$1"; PARTE="${2:-claro}"; PKG=mx.experiencebt.boletos.debug; ACT="$PKG/mx.experiencebt.boletos.MainActivity"
mkdir -p "$DIR/capturas"
# Ronda 9: flavors por cliente. `feria` es la app de siempre; `experiencebt` (casco neutro) se instala aparte.
adb install -r "$DIR"/app/build/outputs/apk/feria/debug/*.apk
NEUTRO=$(ls "$DIR"/app/build/outputs/apk/experiencebt/debug/*.apk 2>/dev/null | head -n1)
[ -n "$NEUTRO" ] && adb install -r "$NEUTRO"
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
tomar() {
  nombre=$1; shift
  adb shell am force-stop "$PKG"
  adb shell am start -W -n "$ACT" "$@" > /dev/null
  sleep "${ESPERA:-8}"
  sin_avisos
  adb exec-out screencap -p > "$DIR/capturas/$pre$nombre.png"
}
cinco() {
  tomar inicio -e apariencia claro
  # Lo que queda abajo del Inicio (mosaico y «Lo que sigue»).
  adb shell input swipe 300 1100 300 300 600; sleep 2; adb exec-out screencap -p > "$DIR/capturas/${pre}inicio-abajo.png"
  tomar comprar -e apariencia claro -e pestana comprar
  tomar cartera -e apariencia claro -e pestana cartera
  tomar boleto -e apariencia claro --ez boleto true
  tomar info -e apariencia claro -e pestana info
}
# Pantallas nuevas de la ronda 8 (DEMO `-e pantalla <nombre>`, datos de muestra): fila virtual, detalle de la compra,
# recuperar boletos, aviso de apertura activo, órdenes fallida y reembolsada, y Comprar con cargos e IVA.
# `nuevas oscuro` toma las mismas en negro de sala con el sufijo -oscuro.
nuevas() {
  ap=${1:-claro}; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  for p in fila-espera fila-turno detalle-compra recuperar aviso-activo orden-fallida orden-reembolsada asistente cuenta cuenta-correo; do
    tomar "$p$suf" -e apariencia "$ap" -e pantalla "$p"
  done
  tomar "comprar-desglose$suf" -e apariencia "$ap" -e pestana comprar -e pantalla comprar-desglose
}
# Ronda 9 (DEMO `-e cliente <cartelera|marca>`, clientes ficticios): Inicio de un cliente con varios eventos, detalle
# genérico, compra de varias ofertas con datos por boleto, y un cliente de un evento con su marca y ficha IA.
ronda9() {
  ap=${1:-claro}; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  tomar "cartelera$suf" -e apariencia "$ap" -e cliente cartelera
  tomar "transferir$suf" -e apariencia "$ap" --ez boleto true -e pantalla transferir-sesion
  tomar "cuenta-sesion$suf" -e apariencia "$ap" -e pantalla cuenta-sesion
  tomar "buscar$suf" -e apariencia "$ap" -e cliente cartelera -e busca foro
  tomar "evento$suf" -e apariencia "$ap" -e cliente cartelera -e pantalla evento
  tomar "comprar-varias$suf" -e apariencia "$ap" -e cliente cartelera -e pantalla comprar-varias
  tomar "datos-asistentes$suf" -e apariencia "$ap" -e cliente cartelera -e pantalla datos-asistentes
  tomar "marca-inicio$suf" -e apariencia "$ap" -e cliente marca
  tomar "marca-comprar$suf" -e apariencia "$ap" -e cliente marca -e pestana comprar
  tomar "marca-cartera$suf" -e apariencia "$ap" -e cliente marca -e pestana cartera
  tomar "marca-info$suf" -e apariencia "$ap" -e cliente marca -e pestana info
}
# App ExperienceBT (flavor experiencebt, casco neutro con la marca del cliente en tiempo de ejecución).
neutro() {
  [ -n "$NEUTRO" ] || return 0
  local pkg0=$PKG act0=$ACT
  PKG=mx.experiencebt.app.debug; ACT="$PKG/mx.experiencebt.boletos.MainActivity"
  tomar neutro-inicio -e apariencia claro
  tomar neutro-comprar -e apariencia claro -e pestana comprar
  tomar neutro-boleto -e apariencia claro --ez boleto true
  tomar neutro-inicio-oscuro -e apariencia oscuro
  PKG=$pkg0; ACT=$act0
}
# Recinto 3D: la escena tarda más en un emulador sin tarjeta gráfica.
mapas() {
  ap=${1:-claro}; suf=""; [ "$ap" = oscuro ] && suf="-oscuro"
  ESPERA=30
  for p in comprar-mapa comprar-zona comprar-lugares comprar-pagar; do tomar "$p$suf" -e apariencia "$ap" -e cliente cartelera -e pantalla "$p"; done
  ESPERA=8
}
pre=""
case "$PARTE" in
  claro)
    cinco; mapas; nuevas; ronda9; neutro
    # Sin señal (modo avión) y vacío (sin boletos guardados).
    adb shell cmd connectivity airplane-mode enable || adb shell settings put global airplane_mode_on 1
    sleep 3
    pre="sinred-"; tomar inicio -e apariencia claro; tomar comprar -e apariencia claro -e pestana comprar; tomar boleto -e apariencia claro --ez boleto true
    adb shell cmd connectivity airplane-mode disable || adb shell settings put global airplane_mode_on 0
    sleep 3
    adb shell pm clear "$PKG" > /dev/null
    pre="vacio-"; tomar cartera -e apariencia claro -e pestana cartera --ez vacio true
    # Horizontal (al final: girar el emulador de CI a veces lo tira): debe quedarse en vertical.
    adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 1
    pre="horizontal-"; tomar inicio -e apariencia claro
    ;;
  oscuro)
    for t in comprar cartera info; do tomar "$t-oscuro" -e apariencia oscuro -e pestana "$t"; done
    tomar inicio-oscuro -e apariencia oscuro
    mapas oscuro; nuevas oscuro; ronda9 oscuro
    # Tableta: 1200×1920 a 240 dpi = 800×1280 dp (con 1600×2560 el emulador de CI se caía).
    adb shell wm size 1200x1920; adb shell wm density 240
    pre="tableta-"; cinco
    ;;
  letra)
    adb shell settings put system font_scale 1.3; pre="letra13-"; cinco; mapas
    adb shell settings put system font_scale 2.0; pre="letra20-"; cinco; mapas; nuevas; ronda9
    ;;
  chico)
    adb shell wm size 720x1440; adb shell wm density 320
    pre="chico-"; cinco; mapas; nuevas; ronda9
    ;;
esac
adb logcat -d | grep -E "Recinto|FATAL|AndroidRuntime: java" | tail -40 || true
exit 0
