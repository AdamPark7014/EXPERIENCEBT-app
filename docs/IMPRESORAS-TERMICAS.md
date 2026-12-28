# Impresoras térmicas de red

Los teléfonos de taquilla imprimen boletos por Wi-Fi sin pasar por la computadora de la caja.

1. El teléfono pide el boleto a la API (`POST /taquilla/printing/render/tickets`) y recibe los bytes ya en el lenguaje
   de la impresora.
2. El teléfono los entrega a la impresora por TCP (puerto 9100). La API nunca se conecta a ella.
3. El teléfono confirma (`POST /taquilla/printing/confirm`). Si el mismo boleto se vuelve a imprimir sale como reimpresión.

Si la API no responde, el teléfono arma un comprobante propio, solo en impresoras ESC/POS.

## Agregar una impresora

- **Habla un lenguaje que ya está** (ESC/POS, Star, ZPL, TSPL): agrega su perfil en
  `apps/api/src/modules/printing/printer-profiles.ts`. No hace falta publicar una app nueva.
- **Sale con columnas, acentos, QR o corte mal**: ajusta esa impresora en su campo `settings`, sin tocar código.
- **Habla otro lenguaje**: crea un archivo en `drivers/` y regístralo en `drivers/index.ts`. El contenido del boleto
  (`ticket-document.ts`) no cambia.

## Qué falta comprobar

Nada de esto se ha probado en papel: solo contra una impresora simulada. Star, ZPL y TSPL siguen la documentación de
cada fabricante. Antes de usar un modelo en una feria, imprime la prueba desde Más > Impresora y lee el QR con el lector.
