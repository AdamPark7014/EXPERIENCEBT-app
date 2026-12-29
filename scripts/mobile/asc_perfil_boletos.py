#!/usr/bin/env python3
"""Perfil de App Store de la app pública (mx.experiencebt.boletos) con la llave de App Store Connect.

Por qué existe: con `CODE_SIGN_STYLE=Automatic`, `xcodebuild archive` pide un perfil de
DESARROLLO y Apple lo niega si el equipo no tiene dispositivos registrados («Your team has no
devices from which to generate a provisioning profile»). Para TestFlight basta un perfil
IOS_APP_STORE, que no necesita dispositivos. Este script, en el runner y sin portal a mano:

  1. registra el bundle id si no existe,
  2. activa Associated Domains (enlace del correo de compra),
  3. busca en el equipo el certificado de distribución que llegó por secreto,
  4. rehace el perfil IOS_APP_STORE «ExperienceBT Boletos App Store» y lo instala.

Entrada (entorno): ASC_KEY_PATH, ASC_KEY_ID, ASC_ISSUER_ID, CERT_DER_BASE64, BUNDLE_ID.
ASC_SALIDA=OTRO_NOMBRE: para una extensión (el widget), que no tiene registro propio en la tienda.
Salida: PROFILE_NAME (o el nombre de ASC_SALIDA) y PROFILE_UUID en $GITHUB_ENV. Solo biblioteca estándar y openssl.
Adaptado de ARTA-app/scripts/asc_signing.py (mismo dueño).
"""

from __future__ import annotations

import base64
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://api.appstoreconnect.apple.com/v1"
# La app del equipo (mobile-ios-testflight.yml) usa este mismo script con sus propios valores.
NOMBRE_PORTAL = os.environ.get("ASC_NOMBRE_PORTAL") or "ExperienceBT Boletos"
NOMBRE_PERFIL = f"{NOMBRE_PORTAL} App Store"
CAPACIDADES = os.environ.get("ASC_CAPACIDADES", "ASSOCIATED_DOMAINS PUSH_NOTIFICATIONS").split()


class AscError(Exception):
    def __init__(self, code: int, message: str) -> None:
        super().__init__(message)
        self.code = code


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def der_ecdsa_a_crudo(der: bytes) -> bytes:
    """Firma ECDSA en DER (openssl) → R||S de 32+32 bytes (JWT ES256)."""
    if len(der) < 8 or der[0] != 0x30:
        raise SystemExit("la firma de openssl no es un SEQUENCE DER")
    i = 2 + (der[1] & 0x7F) if der[1] & 0x80 else 2

    def entero(buf: bytes, pos: int) -> tuple[bytes, int]:
        if pos >= len(buf) or buf[pos] != 0x02:
            raise SystemExit("firma DER sin INTEGER")
        ln = buf[pos + 1]
        raw = buf[pos + 2 : pos + 2 + ln][-32:]
        return raw.rjust(32, b"\x00"), pos + 2 + ln

    r, i = entero(der, i)
    s, _ = entero(der, i)
    return r + s


def jwt(key_path: str, key_id: str, issuer: str) -> str:
    ahora = int(time.time())
    cab = b64url(json.dumps({"alg": "ES256", "kid": key_id, "typ": "JWT"}, separators=(",", ":")).encode())
    cuerpo = b64url(
        json.dumps({"iss": issuer, "iat": ahora, "exp": ahora + 1100, "aud": "appstoreconnect-v1"}, separators=(",", ":")).encode()
    )
    der = subprocess.check_output(["openssl", "dgst", "-sha256", "-sign", key_path], input=f"{cab}.{cuerpo}".encode())
    return f"{cab}.{cuerpo}.{b64url(der_ecdsa_a_crudo(der))}"


class Asc:
    def __init__(self, token: str) -> None:
        self.token = token

    def call(self, method: str, path: str, body: dict | None = None, query: dict | None = None) -> dict:
        url = API + path + ("?" + urllib.parse.urlencode(query) if query else "")
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header("Authorization", f"Bearer {self.token}")
        if data is not None:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                raw = resp.read().decode()
        except urllib.error.HTTPError as exc:
            raise AscError(exc.code, f"{method} {path} → HTTP {exc.code}: {exc.read().decode(errors='replace')}") from exc
        return json.loads(raw) if raw.strip() else {}


def asegurar_bundle(asc: Asc, identifier: str) -> str:
    for item in asc.call("GET", "/bundleIds", query={"filter[identifier]": identifier, "limit": "50"}).get("data") or []:
        if (item.get("attributes") or {}).get("identifier") == identifier:
            print(f"bundle id {identifier} ya existe ({item['id']})")
            return item["id"]
    creado = asc.call(
        "POST",
        "/bundleIds",
        {"data": {"type": "bundleIds", "attributes": {"identifier": identifier, "name": NOMBRE_PORTAL, "platform": "IOS"}}},
    )
    print(f"bundle id {identifier} registrado ({creado['data']['id']})")
    return creado["data"]["id"]


def asegurar_capacidades(asc: Asc, bundle_pk: str) -> None:
    # Esta relación no acepta `limit` (HTTP 400): trae todas.
    actuales = asc.call("GET", f"/bundleIds/{bundle_pk}/bundleIdCapabilities")
    hay = {(c.get("attributes") or {}).get("capabilityType") for c in actuales.get("data") or []}
    for cap in CAPACIDADES:
        if cap in hay:
            print(f"  capacidad {cap}: ya activa")
            continue
        asc.call(
            "POST",
            "/bundleIdCapabilities",
            {
                "data": {
                    "type": "bundleIdCapabilities",
                    "attributes": {"capabilityType": cap},
                    "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bundle_pk}}},
                }
            },
        )
        print(f"  capacidad {cap}: activada")


def buscar_certificado(asc: Asc, cert_b64: str) -> str:
    buscado = "".join(cert_b64.split())
    for tipo in ("DISTRIBUTION", "IOS_DISTRIBUTION"):
        for item in asc.call("GET", "/certificates", query={"filter[certificateType]": tipo, "limit": "200"}).get("data") or []:
            attrs = item.get("attributes") or {}
            if "".join((attrs.get("certificateContent") or "").split()) == buscado:
                print(f"certificado de distribución: {attrs.get('name')} · vence {attrs.get('expirationDate')} ({item['id']})")
                return item["id"]
    raise SystemExit("El certificado de IOS_DIST_CERT_P12 no aparece entre los de distribución del equipo.")


def rehacer_perfil(asc: Asc, bundle_pk: str, cert_pk: str) -> tuple[str, bytes]:
    for item in asc.call("GET", "/profiles", query={"filter[name]": NOMBRE_PERFIL, "limit": "50"}).get("data") or []:
        if (item.get("attributes") or {}).get("name") == NOMBRE_PERFIL:
            asc.call("DELETE", f"/profiles/{item['id']}")
            print(f"  perfil viejo borrado ({item['id']})")
    creado = asc.call(
        "POST",
        "/profiles",
        {
            "data": {
                "type": "profiles",
                "attributes": {"name": NOMBRE_PERFIL, "profileType": "IOS_APP_STORE"},
                "relationships": {
                    "bundleId": {"data": {"type": "bundleIds", "id": bundle_pk}},
                    "certificates": {"data": [{"type": "certificates", "id": cert_pk}]},
                },
            }
        },
    )
    attrs = creado["data"]["attributes"]
    print(f"  perfil «{NOMBRE_PERFIL}» creado · UUID {attrs['uuid']}")
    return attrs["uuid"], base64.b64decode(attrs["profileContent"])


def comprobar_registro(asc: Asc, identifier: str) -> None:
    """La API de Apple no deja crear el registro de la app: se avisa aqui y no tras compilar."""
    for item in asc.call("GET", "/apps", query={"filter[bundleId]": identifier, "limit": "50"}).get("data") or []:
        attrs = item.get("attributes") or {}
        if attrs.get("bundleId") == identifier:
            print(f"registro en App Store Connect: {attrs.get('name')} ({item['id']})")
            return
    print(f"::warning::Falta crear la app {identifier} en App Store Connect (Apps > +). Sin ella no se puede subir.")


def instalar(uuid: str, contenido: bytes) -> None:
    for carpeta in (
        Path.home() / "Library/MobileDevice/Provisioning Profiles",
        Path.home() / "Library/Developer/Xcode/UserData/Provisioning Profiles",
    ):
        carpeta.mkdir(parents=True, exist_ok=True)
        (carpeta / f"{uuid}.mobileprovision").write_bytes(contenido)


def main() -> None:
    env = {k: os.environ.get(k, "") for k in ("ASC_KEY_PATH", "ASC_KEY_ID", "ASC_ISSUER_ID", "CERT_DER_BASE64", "BUNDLE_ID")}
    faltan = [k for k, v in env.items() if not v]
    if faltan:
        raise SystemExit("faltan variables: " + ", ".join(faltan))
    asc = Asc(jwt(env["ASC_KEY_PATH"], env["ASC_KEY_ID"], env["ASC_ISSUER_ID"]))
    cert_pk = buscar_certificado(asc, env["CERT_DER_BASE64"])
    bundle_pk = asegurar_bundle(asc, env["BUNDLE_ID"])
    asegurar_capacidades(asc, bundle_pk)
    salida = os.environ.get("ASC_SALIDA", "")
    if not salida:
        comprobar_registro(asc, env["BUNDLE_ID"])
    uuid, contenido = rehacer_perfil(asc, bundle_pk, cert_pk)
    instalar(uuid, contenido)
    gh_env = os.environ.get("GITHUB_ENV")
    if gh_env:
        with open(gh_env, "a", encoding="utf-8") as fh:
            fh.write(f"{salida}={NOMBRE_PERFIL}\n" if salida else f"PROFILE_NAME={NOMBRE_PERFIL}\nPROFILE_UUID={uuid}\n")
    print(f"PROFILE_NAME={NOMBRE_PERFIL}\nPROFILE_UUID={uuid}")


if __name__ == "__main__":
    try:
        main()
    except AscError as exc:
        print(f"App Store Connect: {exc}", file=sys.stderr)
        sys.exit(1)
