# Control de acceso — SOP operador

Guía corta para puerta / escáner en manager y taquilla. Detalle técnico en el código (`apps/api` access + `apps/admin` escáner / auditoría).

## Entrada (ENTRY)

1. Escáner en modo **ENTRADA**.
2. Elegir zona si el venue tiene zonas (recomendado cuando hay cupo).
3. Escanear QR / código.
4. **OK** → boleto pasa a “dentro” (`USED`). El correo de boletos queda bloqueado tras la primera entrada (ver abajo).
5. **Denegado — ya dentro** → registrar **SALIDA** antes de volver a entrar.
6. **Denegado — zona llena** → `AccessZone.capacity` alcanzada; esperar salidas o usar otra zona. Sin `capacity` (= null) no se aplica cupo.

## Salida (EXIT)

1. Escáner en modo **SALIDA**.
2. Escanear el mismo QR.
3. **OK** → boleto vuelve a admitible (`SOLD`); puede reentrar.
4. **Denegado — no está dentro** → no hay salida que registrar.

## Reentrada

Tras un **EXIT** exitoso, el mismo QR puede hacer **ENTRY** de nuevo. No hace falta reimprimir ni reenviar correo.

## Bloqueo de correo post-entrada

- Tras la **primera ENTRY** exitosa, reenvío de boletos / descarga por enlace de correo queda **inhabilitado** (el control físico es la puerta).
- El bloqueo **permanece** aunque haya EXIT/reentrada.
- **Override** (manager): “forzar reenvío” con motivo; queda en auditoría como `ORDER_EMAIL_RESEND_OVERRIDE` (o `ORDER_EMAIL_RESENT` + `metadata.override=true`).

## Auditoría

En **Auditoría** del manager, chips *Accesos / Escaneos / Reenvíos / Zonas*:

| Qué mirar | Acciones |
|-----------|----------|
| Quién escaneó | `ticket.scan`, `ticket.scan.denied` (actor + dirección + estación/zona) |
| Overrides de correo | `ORDER_EMAIL_RESEND_OVERRIDE` / resend con override |
| Cambios de zona | `access_zone.create` / `update` / `delete` |

## Checklist puerta

- [ ] Modo ENTRY/EXIT correcto antes de cada oleada
- [ ] Zona seleccionada si hay cupo
- [ ] Cola de salida antes de forzar reentradas
- [ ] Sin reenviar boletos “porque no abre el mail” si ya entró — usar override solo con autorización
