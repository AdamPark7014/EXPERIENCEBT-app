#!/bin/bash
set -eu
LIVE=/tmp/live_legacy_ids.txt
STG=/tmp/stg_legacy_ids.txt

echo '=== live counts ==='
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -tAc "
SELECT 'Registro_Empresarios='||count(*) FROM \"Registro_Empresarios\";
SELECT 'Registro_Alumnos='||count(*) FROM \"Registro_Alumnos\";
SELECT 'Registro_elisaCarrillo='||count(*) FROM \"Registro_elisaCarrillo\";
"

docker exec postgres_registro_db psql -U postgres -d bd_pruebas -tAc "
SELECT 'EMPRESARIO:'||\"idEmpresario\" FROM \"Registro_Empresarios\"
UNION ALL SELECT 'ESTUDIANTE:'||\"idAlumno\" FROM \"Registro_Alumnos\"
UNION ALL SELECT 'ELISA:'||\"idUsuario\" FROM \"Registro_elisaCarrillo\"
" | tr -d ' ' | sort > "$LIVE"
echo LIVE_IDS=$(wc -l < "$LIVE")

echo '=== staging legacy counts ==='
docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "
SELECT kind::text||'='||count(*) FROM registrations WHERE \"legacyNumericId\" IS NOT NULL GROUP BY kind ORDER BY 1;
SELECT 'null_legacy_total='||count(*) FROM registrations WHERE \"legacyNumericId\" IS NULL;
SELECT 'total_regs='||count(*) FROM registrations;
"

docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "
SELECT CASE kind::text
  WHEN 'empresa' THEN 'EMPRESARIO'
  WHEN 'estudiante' THEN 'ESTUDIANTE'
  WHEN 'elisa' THEN 'ELISA'
  ELSE kind::text END
|| ':' || \"legacyNumericId\"
FROM registrations
WHERE \"legacyNumericId\" IS NOT NULL
" | tr -d ' ' | sort > "$STG"
echo STG_IDS=$(wc -l < "$STG")

echo '=== missing in staging (live - stg) ==='
MISSING=$(comm -23 "$LIVE" "$STG" | tee /tmp/missing_in_stg.txt | wc -l)
echo MISSING=$MISSING
cat /tmp/missing_in_stg.txt || true
echo '=== extra in staging (stg - live) ==='
EXTRA=$(comm -13 "$LIVE" "$STG" | tee /tmp/extra_in_stg.txt | wc -l)
echo EXTRA=$EXTRA
cat /tmp/extra_in_stg.txt || true

echo '=== confirmado live ==='
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -c "
SELECT 'emp' AS k, confirmado, count(*) FROM \"Registro_Empresarios\" GROUP BY 2
UNION ALL SELECT 'alu', confirmado, count(*) FROM \"Registro_Alumnos\" GROUP BY 2
UNION ALL SELECT 'eli', confirmado, count(*) FROM \"Registro_elisaCarrillo\" GROUP BY 2
ORDER BY 1,2;"

echo '=== confirmado staging legacy ==='
docker exec registro_staging_db psql -U postgres -d bd_pruebas -c "
SELECT kind::text, confirmado, count(*) FROM registrations
WHERE \"legacyNumericId\" IS NOT NULL GROUP BY 1,2 ORDER BY 1,2;"

docker exec postgres_registro_db psql -U postgres -d bd_pruebas -tAc "
SELECT 'EMPRESARIO:'||\"idEmpresario\"||':'||COALESCE(confirmado::text,'null') FROM \"Registro_Empresarios\"
UNION ALL SELECT 'ESTUDIANTE:'||\"idAlumno\"||':'||COALESCE(confirmado::text,'null') FROM \"Registro_Alumnos\"
UNION ALL SELECT 'ELISA:'||\"idUsuario\"||':'||COALESCE(confirmado::text,'null') FROM \"Registro_elisaCarrillo\"
" | tr -d ' ' | sort > /tmp/live_conf.txt

docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "
SELECT CASE kind::text WHEN 'empresa' THEN 'EMPRESARIO' WHEN 'estudiante' THEN 'ESTUDIANTE' WHEN 'elisa' THEN 'ELISA' ELSE kind::text END
|| ':' || \"legacyNumericId\" || ':' || confirmado::text
FROM registrations WHERE \"legacyNumericId\" IS NOT NULL
" | tr -d ' ' | sort > /tmp/stg_conf.txt

echo '=== confirmado diffs (only legacy ids present on both) ==='
# compare only keys that exist on both sides
python3 - <<'PY'
live={}
for line in open('/tmp/live_conf.txt'):
    line=line.strip()
    if not line: continue
    k,_,v=line.rpartition(':')
    live[k]=v
stg={}
for line in open('/tmp/stg_conf.txt'):
    line=line.strip()
    if not line: continue
    k,_,v=line.rpartition(':')
    stg[k]=v
mismatch=0
for k in sorted(set(live)&set(stg)):
    if live[k]!=stg[k]:
        print(f'MISMATCH {k} live={live[k]} stg={stg[k]}')
        mismatch+=1
print(f'CONFIRMADO_MISMATCH={mismatch}')
print(f'LIVE_ONLY_CONF={len(set(live)-set(stg))}')
print(f'STG_ONLY_CONF={len(set(stg)-set(live))}')
PY

echo PARITY_DONE missing=$MISSING extra=$EXTRA
