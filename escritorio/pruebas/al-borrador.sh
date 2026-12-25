#!/usr/bin/env bash
# Deja las capturas y el instalador en el borrador de release «escritorio-borrador». Mismo patrón que «capturas-app».
set -euo pipefail
R="repos/$GITHUB_REPOSITORY/releases"
tar -cf "capturas-$EBT_PRODUCTO.tar" -C capturas .
buscar() { gh api "$R?per_page=30" --jq '[.[] | select(.draft and .name=="escritorio-borrador")][0].id // empty'; }
# Los dos trabajos corren a la vez: uno espera para no crear dos borradores.
[ "$EBT_PRODUCTO" = taquilla ] || sleep 15
ID=$(buscar)
[ -n "$ID" ] || ID=$(gh api "$R" -f tag_name=escritorio-borrador -f name=escritorio-borrador -F draft=true --jq .id)
for f in "capturas-$EBT_PRODUCTO.tar" salida/"$EBT_PRODUCTO"/*Instalador*.exe; do
  [ -f "$f" ] || continue
  n=$(basename "$f")
  gh api "$R/$ID/assets?per_page=100" --jq ".[] | select(.name==\"$n\") | .id" | xargs -r -I{} gh api -X DELETE "$R/assets/{}"
  gh release upload escritorio-borrador "$f"
done
