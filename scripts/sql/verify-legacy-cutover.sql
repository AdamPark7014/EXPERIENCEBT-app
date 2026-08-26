-- =============================================================================
-- verify-legacy-cutover.sql
-- Zero data-loss checklist: Live Flask counts vs Nest registrations.
-- READ-ONLY. Run statements in the container named in each section header.
-- Do NOT run against production with write statements.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A) LIVE Flask Postgres  (container: postgres_registro_db)
--    docker exec -it postgres_registro_db psql -U postgres -d bd_pruebas
-- -----------------------------------------------------------------------------

-- A1. Totals by legacy table
SELECT 'empresarios' AS src, COUNT(*) AS n FROM "Registro_Empresarios"
UNION ALL
SELECT 'alumnos', COUNT(*) FROM "Registro_Alumnos"
UNION ALL
SELECT 'elisa', COUNT(*) FROM "Registro_elisaCarrillo";

-- A2. Sample EMPRESARIO ids for scan tests
SELECT "idEmpresario",
       left("Nombre", 40) AS nombre,
       left("Correo", 40) AS correo,
       confirmado,
       asistencias
FROM "Registro_Empresarios"
ORDER BY "idEmpresario"
LIMIT 10;

-- A3. Sample ALUMNO ids
SELECT "idAlumno", left("Nombre", 40) AS nombre, confirmado, asistencias
FROM "Registro_Alumnos"
ORDER BY "idAlumno"
LIMIT 10;

-- A4. Sample ELISA ids
SELECT "idUsuario", left("Nombre", 40) AS nombre, confirmado, asistencias
FROM "Registro_elisaCarrillo"
ORDER BY "idUsuario"
LIMIT 10;

-- A5. confirmado true/false totals (live baseline for audit 37)
SELECT 'Registro_Empresarios' AS src,
       COUNT(*) FILTER (WHERE confirmado IS TRUE) AS true_n,
       COUNT(*) FILTER (WHERE confirmado IS FALSE) AS false_n,
       COUNT(*) FILTER (WHERE confirmado IS NULL) AS null_n,
       COUNT(*) AS total
FROM "Registro_Empresarios"
UNION ALL
SELECT 'Registro_Alumnos',
       COUNT(*) FILTER (WHERE confirmado IS TRUE),
       COUNT(*) FILTER (WHERE confirmado IS FALSE),
       COUNT(*) FILTER (WHERE confirmado IS NULL),
       COUNT(*)
FROM "Registro_Alumnos"
UNION ALL
SELECT 'Registro_elisaCarrillo',
       COUNT(*) FILTER (WHERE confirmado IS TRUE),
       COUNT(*) FILTER (WHERE confirmado IS FALSE),
       COUNT(*) FILTER (WHERE confirmado IS NULL),
       COUNT(*)
FROM "Registro_elisaCarrillo";

-- -----------------------------------------------------------------------------
-- B) STAGING Nest Postgres  (container: registro_staging_db)
--    After: pg_restore of live dump + prisma migrate + import-legacy
--    docker exec -it registro_staging_db psql -U postgres -d bd_pruebas
-- -----------------------------------------------------------------------------

-- B1. registrations by kind (+ legacy coverage)
SELECT kind,
       COUNT(*) AS n,
       COUNT("legacyNumericId") AS with_legacy,
       COUNT(*) FILTER (WHERE "legacyNumericId" IS NULL) AS missing_legacy
FROM registrations
GROUP BY kind
ORDER BY kind;

-- B2. Orphans: legacy PK with no registrations row (MUST be 0 after import)
SELECT 'empresa' AS kind, COUNT(*) AS orphans
FROM "Registro_Empresarios" l
LEFT JOIN registrations r
  ON r.kind = 'empresa' AND r."legacyNumericId" = l."idEmpresario"
WHERE r.id IS NULL
UNION ALL
SELECT 'estudiante', COUNT(*)
FROM "Registro_Alumnos" l
LEFT JOIN registrations r
  ON r.kind = 'estudiante' AND r."legacyNumericId" = l."idAlumno"
WHERE r.id IS NULL
UNION ALL
SELECT 'elisa', COUNT(*)
FROM "Registro_elisaCarrillo" l
LEFT JOIN registrations r
  ON r.kind = 'elisa' AND r."legacyNumericId" = l."idUsuario"
WHERE r.id IS NULL;

-- B3. Sample EMPRESARIO-{id} payloads (printed QR simulation)
SELECT "legacyNumericId",
       "qrPayload",
       email,
       confirmado,
       asistencias
FROM registrations
WHERE kind = 'empresa'
  AND "legacyNumericId" IS NOT NULL
ORDER BY "legacyNumericId"
LIMIT 10;
-- Expect qrPayload = 'EMPRESARIO-' || legacyNumericId

-- B4. Exact lookup used by ScanService for EMPRESARIO-1 (change id as needed)
SELECT id, uuid, kind, "legacyNumericId", "qrPayload", email, asistencias
FROM registrations
WHERE kind = 'empresa' AND "legacyNumericId" = 1;

-- B5. ALUMNO / ELISA payload samples
SELECT "legacyNumericId", "qrPayload", email
FROM registrations
WHERE kind = 'estudiante' AND "legacyNumericId" IS NOT NULL
ORDER BY 1 LIMIT 5;

SELECT "legacyNumericId", "qrPayload", email
FROM registrations
WHERE kind = 'elisa' AND "legacyNumericId" IS NOT NULL
ORDER BY 1 LIMIT 5;

-- B6. asistencias / confirmado parity spot-check (empresa)
SELECT l."idEmpresario",
       l.asistencias AS live_asistencias,
       r.asistencias AS nest_asistencias,
       l.confirmado AS live_confirmado,
       r.confirmado AS nest_confirmado
FROM "Registro_Empresarios" l
JOIN registrations r
  ON r.kind = 'empresa' AND r."legacyNumericId" = l."idEmpresario"
WHERE l.asistencias IS DISTINCT FROM r.asistencias
   OR COALESCE(l.confirmado, false) IS DISTINCT FROM r.confirmado
LIMIT 20;
-- Empty result = OK (after import --sync)

-- B7. confirmado mismatch counts (all kinds) — must be 0 after --sync
SELECT 'empresa' AS kind, COUNT(*) AS mismatch
FROM "Registro_Empresarios" l
JOIN registrations r
  ON r.kind = 'empresa' AND r."legacyNumericId" = l."idEmpresario"
WHERE COALESCE(l.confirmado, false) IS DISTINCT FROM r.confirmado
UNION ALL
SELECT 'estudiante', COUNT(*)
FROM "Registro_Alumnos" l
JOIN registrations r
  ON r.kind = 'estudiante' AND r."legacyNumericId" = l."idAlumno"
WHERE COALESCE(l.confirmado, false) IS DISTINCT FROM r.confirmado
UNION ALL
SELECT 'elisa', COUNT(*)
FROM "Registro_elisaCarrillo" l
JOIN registrations r
  ON r.kind = 'elisa' AND r."legacyNumericId" = l."idUsuario"
WHERE COALESCE(l.confirmado, false) IS DISTINCT FROM r.confirmado;

-- B8. imported registrations confirmado totals (exclude Nest-only rows)
SELECT kind::text AS kind,
       COUNT(*) FILTER (WHERE confirmado IS TRUE) AS true_n,
       COUNT(*) FILTER (WHERE confirmado IS FALSE) AS false_n,
       COUNT(*) AS total
FROM registrations
WHERE "legacyNumericId" IS NOT NULL
GROUP BY kind
ORDER BY kind;

-- -----------------------------------------------------------------------------
-- C) PASS / FAIL (operator checklist)
-- -----------------------------------------------------------------------------
-- [ ] A1 empresarios/alumnos/elisa counts recorded
-- [ ] B1 with_legacy >= A1 for each kind
-- [ ] B2 orphans = 0 for all three kinds
-- [ ] B3 qrPayload matches EMPRESARIO-{id}
-- [ ] B4 returns exactly 1 row for a known printed badge id
-- [ ] HTTP POST /api/scan {"code":"EMPRESARIO-N"} on :8080 succeeds
-- [ ] sistema-registro-eventos_postgres_data still listed (docker volume ls)
-- [ ] Flask still on 80/443; Nest still on 8080
