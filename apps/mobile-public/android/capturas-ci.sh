#!/usr/bin/env bash
# Capturas de la app pública para el capataz (CI): teléfono normal (Pixel 6) y chico (360×720 dp), claro y oscuro.
set -euo pipefail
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
serie() {
  tomar inicio -e apariencia claro
  tomar comprar -e apariencia claro -e pestana comprar
  tomar cartera -e apariencia claro -e pestana cartera
  tomar boleto -e apariencia claro --ez boleto true
  tomar info -e apariencia claro -e pestana info
  tomar inicio-oscuro -e apariencia oscuro
  tomar comprar-oscuro -e apariencia oscuro -e pestana comprar
  tomar cartera-oscuro -e apariencia oscuro -e pestana cartera
  tomar info-oscuro -e apariencia oscuro -e pestana info
}
pre=""; serie
adb shell wm size 720x1440; adb shell wm density 320
pre="chico-"; serie
adb shell wm size reset; adb shell wm density reset
