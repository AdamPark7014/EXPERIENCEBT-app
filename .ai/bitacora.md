# Bitácora ExperienceBT

Registro continuo para pasar entre sesiones (Claude Code, proyecto Experience-bt en claude.ai, Cursor) sin perder
contexto. **Regla:** léela al empezar cada tarea; al terminar agrega una entrada fechada (qué se hizo, decisiones de
Adam, archivos/PR/despliegues, pendientes), actualiza «Pendientes vivos» y haz commit a `main`.
**Nunca escribas secretos:** solo rutas a archivos, jamás contraseñas, tokens ni PINs.

Complementa a `.ai/RELEVO.md` (detalle técnico por turno). Reglas de trabajo: `AGENTS.md`, `docs/DEPLOY-ITERATE.md`,
protocolo de relevo (`C:\dev\scripts\relevo\relevo.ps1 estado | salvar | cerrar`). Solo rama `main`.

---

## Contexto fijo

- **Repo:** GitHub `AdamPark7014/EXPERIENCEBT-app` (local `C:\dev\apps\EXPERIENCEBT-app`).
- **Arquitectura:** cada evento es un tenant por subdominio `{slug}.experiencebt.com.mx`, con superficies
  `taquilla.`, `manager.`, `admin.`, `acceso.{slug}`; consola central en `admin.experiencebt.com.mx`.
- **Tenant nuevo:** brand en `packages/shared` (`surface-brand.ts`, `brand-presets.ts`), tokens en
  `packages/ui` `brands.scss`, copy en `apps/web/lib/event-config.ts`, seed en `packages/database/scripts/seed-*.ts`,
  labels de Traefik y CORS en `deploy/experiencebt-platform.yml`.
- **Producción:** VPS Hetzner 5.78.215.109 (SSH puerto 2222, `/opt/experiencebt`). Builds y push con scripts
  PowerShell desde la PC de Adam.
- **Cuidado DNS/ACME:** un host sin registro DNS en Traefik quema intentos ACME. Activar rutas solo cuando exista el DNS.
- **Evento activo único:** Feria de Puebla 2027 (tenant `feriapuebla`, evento `feria-puebla-2027`) en
  https://feriapuebla.experiencebt.com.mx.

---

## 2026-12-11 · Bitácora creada

- **Qué se hizo:** se creó este archivo a petición de Adam con el resumen del 7 al 11 de diciembre como primera
  entrada. El mismo resumen se pasó al proyecto Experience-bt de claude.ai para que ambas sesiones lleven la bitácora.
- **Decisión de Adam:** la bitácora vive en el repo (`.ai/bitacora.md`), no en la memoria de una sesión.
- **Archivos:** `.ai/bitacora.md` (nuevo). Sin despliegues.

## 2026-12-09 · Correcciones de diseño en celular, 2K y ultrawide

- **Qué se hizo:** se redesplegó solo la web con correcciones en celular, 2K y ultrawide.
- **Boleto térmico 80 mm** de la feria: blanco y negro, estilo del de Pumpkin, unos 25 cm de largo (plantilla de
  taquilla en `PUMPKIN-app/apps/taquilla/lib/ticket-print.ts`). Entregado en PNG, PDF, PNG 203 dpi y SVG, con QR y
  folio de ejemplo. Falta aprobación de Adam (ver pendiente i).

## 2026-12-08 · Diseño de la feria a 10/10 y web redesplegada

- **Qué se hizo:** diseño claro inspirado en feria.puebla.gob.mx (menú morado, hero amarillo con cuenta regresiva,
  Teatro del Pueblo por noche, Palenque), a nivel profesional tipo Arta Producciones. Capataz 10/10 en 11 pantallas.
- **Botones honestos:** sin token de Mercado Pago el botón dice «Ver boletos · $50»; al abrir la venta vuelve a
  «Comprar…». Lógica en `apps/web/lib/sales.ts`.
- **Commits:** `6ad3f2e` (diseño), `c194453` (relevo).
- **Despliegue:** solo web (`rebuild-and-push.ps1 -Preset web` → `push-images-to-hetzner.ps1` →
  `remote-recreate.sh web`). Detalle en `.ai/RELEVO.md`.

## 2026-12-07 · Feria de Puebla en producción; terror y Pumpkin retirados

- **Qué se hizo:** Feria de Puebla 2027 en vivo con HTTPS. `/boletos` vende Entrada General $50, 20,000 boletos de
  preventa, 3 taquillas, QR por boleto.
- **Migración** `event_scoped_access` aplicada en producción con `pg_dump` previo
  (`/opt/experiencebt/backups/ebt-db-20261207-premigracion.dump`). Imágenes de rollback con etiqueta
  `rollback-20261207`.
- **Decisión de Adam:** eliminar terror y Pumpkin (rutas y datos de producción); la feria es el único evento activo.
  Copia de Pumpkin en `C:\dev\apps\PUMPKIN-app\.respaldos-prod\experiencebt-2026-12-07\`.
- **Seed:** `seed-feria.ts` en producción. Credenciales en `C:\dev\secrets\seeders\feriapuebla.txt` (nunca
  imprimirlas; conviene cambiarlas).
- **Commits:** `104a56b` (página de compra clara), `6d00ecd` (deploy feria, terror y pumpkin fuera de rutas y CORS).
- **Archivos:** `deploy/experiencebt-platform.yml` (respaldo del anterior en el servidor:
  `/opt/experiencebt/backups/experiencebt-platform.yml.20261207`).

---

## Pendientes vivos

Actualizado: 2026-12-11.

- **(a) Cartelera:** hoy 18 tarjetas «Por anunciar». Recomendado: un solo aviso «Cartelera 2027 próximamente».
  Espera decisión de Adam.
- **(b) `/boletos`:** ¿agregar logo y menú arriba? Espera decisión de Adam.
- **(c) Pie de página:** contacto/WhatsApp oficial y política de reembolsos. Espera datos de Adam.
- **(d) DNS:** registros A de `taquilla.`, `manager.`, `admin.` y `acceso.feriapuebla` a 5.78.215.109. Después,
  descomentar los routers en Traefik (no antes, por ACME).
- **(e) Datos oficiales 2027:** hoy 22 abr al 9 may, $50, venta abre 15 ene 2027. Confirmar fechas y precio, y cerrar
  acuerdo con el organizador antes de cobrar.
- **(f) Mercado Pago:** falta el token para abrir la venta en línea.
- **(g) Org demo FICTI:** ¿borrarla de producción?
- **(h) Boleto señuelo:** ¿cómo funciona? No aparece en ningún repo.
- **(i) Boleto térmico:** aprobarlo tal cual (~25 cm) o recortarlo a 14.8 cm.
- **Seguridad:** cambiar las credenciales seed de feriapuebla el primer día.
