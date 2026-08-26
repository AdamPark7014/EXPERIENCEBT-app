#!/bin/bash
set -eu
echo '=== schema probe live ==='
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -c '\d "Registro_Empresarios"' | head -40
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -c '\d "Registro_Alumnos"' | head -40
docker exec postgres_registro_db psql -U postgres -d bd_pruebas -c '\d "Registro_elisaCarrillo"' | head -40
echo '=== schema probe staging registrations ==='
docker exec registro_staging_db psql -U postgres -d bd_pruebas -c '\d registrations' | head -60
docker exec registro_staging_db psql -U postgres -d bd_pruebas -tAc "SELECT count(*) FROM registrations;"
docker exec registro_staging_db psql -U postgres -d bd_pruebas -c "SELECT kind, count(*) FROM registrations GROUP BY kind;"
docker exec registro_staging_db psql -U postgres -d bd_pruebas -c "SELECT column_name FROM information_schema.columns WHERE table_name='registrations' ORDER BY ordinal_position;"
