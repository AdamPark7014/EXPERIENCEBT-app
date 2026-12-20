#!/usr/bin/env bash
# Capturas de la app pública para el capataz (CI), matriz de CAPATAZ-DISENO §2g-bis:
# teléfono normal (Pixel 6) y chico (360×720 dp), claro y oscuro, tableta, letra 1.3 y 2.0, vacío y sin señal.
# Horizontal: la app va en vertical en teléfonos (como Ticketmaster y AXS); se toma una para comprobarlo.
set -uo pipefail
DIR="$1"; PKG=mx.experiencebt.boletos.debug; ACT="$PKG/mx.experiencebt.boletos.MainActivity"
mkdir -p "$DIR/capturas"
adb install -r "$DIR"/app/build/outputs/apk/debug/*.apk
adb shell settings put global hide_error_dialogs 1 || true
adb shell cmd statusbar collapse || true
tomar() {
  nombre=$1; shift
  adb shell am force-stop "$PKG"
  adb shell am start -W -n "$ACT" "$@" > /dev/null
  sleep 8
  adb exec-out screencap -p > "$DIR/capturas/$pre$nombre.png"
}
cinco() {
  tomar inicio -e apariencia claro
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
  for p in fila-espera fila-turno detalle-compra recuperar aviso-activo orden-fallida orden-reembolsada; do
    tomar "$p$suf" -e apariencia "$ap" -e pantalla "$p"
  done
  tomar "comprar-desglose$suf" -e apariencia "$ap" -e pestana comprar -e pantalla comprar-desglose
}
serie() {
  cinco
  tomar inicio-oscuro -e apariencia oscuro
  tomar comprar-oscuro -e apariencia oscuro -e pestana comprar
  tomar cartera-oscuro -e apariencia oscuro -e pestana cartera
  tomar info-oscuro -e apariencia oscuro -e pestana info
}
pre=""; serie
nuevas; nuevas oscuro
# Letra grande (1.3 y 2.0) en el teléfono normal.
adb shell settings put system font_scale 1.3; pre="letra13-"; cinco
adb shell settings put system font_scale 2.0; pre="letra20-"; cinco; nuevas
adb shell settings put system font_scale 1.0
# Teléfono chico.
adb shell wm size 720x1440; adb shell wm density 320
pre="chico-"; serie; nuevas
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
adb shell settings put system user_rotation 0
# Tableta al final (en CI, 1600×2560 tiraba el emulador): 1200×1920 a 240 dpi = 800×1280 dp, misma clase de ancho.
adb shell wm size 1200x1920; adb shell wm density 240
pre="tableta-"; cinco
adb shell wm size reset; adb shell wm density reset
