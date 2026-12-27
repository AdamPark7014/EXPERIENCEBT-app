#!/usr/bin/env python3
"""Qué versiones ve TestFlight de cada app y quién puede instalarlas. Solo lee.

Entrada (entorno): ASC_KEY_PATH, ASC_KEY_ID, ASC_ISSUER_ID. No imprime correos: el repo es público.
"""

import os

from asc_perfil_boletos import Asc, jwt

APPS = {"Equipo": "mx.experiencebt.mobile.ExperienceBTApp", "Público": "mx.experiencebt.boletos"}


def main() -> None:
    asc = Asc(jwt(os.environ["ASC_KEY_PATH"], os.environ["ASC_KEY_ID"], os.environ["ASC_ISSUER_ID"]))
    for nombre, bundle in APPS.items():
        # El filtro de Apple también devuelve los que empiezan igual.
        apps = asc.call("GET", "/apps", query={"filter[bundleId]": bundle})["data"]
        app = next(a for a in apps if a["attributes"]["bundleId"] == bundle)["id"]
        print(f"== {nombre}")
        builds = asc.call(
            "GET", "/builds",
            query={"filter[app]": app, "sort": "-uploadedDate", "limit": "4", "include": "preReleaseVersion,buildBetaDetail"},
        )
        extra = {(i["type"], i["id"]): i["attributes"] for i in builds.get("included", [])}
        for b in builds["data"]:
            rel = {k: extra.get((v["data"]["type"], v["data"]["id"]), {}) for k, v in b["relationships"].items() if v.get("data") and isinstance(v["data"], dict)}
            a = b["attributes"]
            print(
                f"  {rel.get('preReleaseVersion', {}).get('version')} ({a['version']}): {a['processingState']}, "
                f"pruebas internas {rel.get('buildBetaDetail', {}).get('internalBuildState')}, subida {a['uploadedDate']}, vence {a['expirationDate']}"
            )
        for g in asc.call("GET", "/betaGroups", query={"filter[app]": app})["data"]:
            personas = asc.call("GET", f"/betaGroups/{g['id']}/betaTesters", query={"limit": "50"})["data"]
            at = g["attributes"]
            estados = ", ".join(sorted(str(p["attributes"].get("state")) for p in personas)) or "nadie"
            print(f"  grupo «{at['name']}» interno={at['isInternalGroup']} todas las versiones={at.get('hasAccessToAllBuilds')}: {estados}")


if __name__ == "__main__":
    main()
