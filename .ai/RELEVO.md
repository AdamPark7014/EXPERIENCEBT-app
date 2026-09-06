# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-06
- **Rama:** main

## 3 líneas
Sprint P0 multi-agente cerrado: accesos direction/aforo, holds+MP-only, order capability tokens, admin IA unificada, Traefik/CORS.
Rebuild Hetzner admin+api+web pendiente/en curso tras sync src.

## Hecho
- A `a87562c`: TicketScan.direction aforo/metrics/export; capacidad atómica; Idempotency-Key; offline no = admitido
- B `48fca5d`: holds expiresAt API + release; cart tenant/host; checkout MP-only
- C `85beb37`: publicId UUID; capability token QR/PDF; Banorte return gated; scan throttle 60/min
- D `bd8986e`: ACCESS_OPS_ROLES único; 301 legacy access; static en acceso.*; PlatformHome ES
- E `1b69206`: CORS limpio; subtítulos admin vs manager; compose sync VPS

## A medias
- Nada de código P0. Deploy/smoke en este cierre.

## No tocar
- `demo.` / `panel.` en DO (FICTI)
- No reintroducir manager.demo / corporate. en SAN ACME sin A DNS
