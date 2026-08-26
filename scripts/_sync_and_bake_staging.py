#!/usr/bin/env python3
"""Sync Nest monorepo subset to droplet and rebuild staging. Never touches Flask 80/443."""
from __future__ import annotations

import io
import os
import tarfile
import time

import paramiko

HOST = "147.182.128.128"
USER = "root"
PASSWORD = os.environ.get("REGISTRO_SSH_PASSWORD", "")

# Prefer C:/dev; fall back to OneDrive twin
ROOTS = [
    r"C:\dev\Registro-eventos-app",
    r"C:\Users\adpoz\OneDrive\Documentos\SOFTWARE\Registro-eventos-app",
]
ROOT = next(r for r in ROOTS if os.path.isdir(r))

INCLUDE_TOP = [
    "apps",
    "packages",
    "infra",
    "scripts",
    "package.json",
    "package-lock.json",
    ".dockerignore",
    ".gitignore",
    ".npmrc",
    "docker-compose.yml",
    "docker-compose.staging.yml",
    "docker-compose.dev.yml",
    ".env.example",
    "README.md",
]

SKIP_DIR_NAMES = {
    "node_modules",
    ".next",
    "dist",
    ".git",
    "__pycache__",
    ".turbo",
    "coverage",
}
SKIP_FILE_SUFFIX = {".tsbuildinfo", ".pyc", ".log"}
SKIP_FILE_NAMES = {"_closeout_ssh.py"}  # keep password helper local-only


def should_skip(path: str) -> bool:
    parts = path.replace("\\", "/").split("/")
    if any(p in SKIP_DIR_NAMES for p in parts):
        return True
    base = os.path.basename(path)
    if base in SKIP_FILE_NAMES:
        return True
    if any(base.endswith(s) for s in SKIP_FILE_SUFFIX):
        return True
    return False


def build_tar_bytes() -> bytes:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for name in INCLUDE_TOP:
            full = os.path.join(ROOT, name)
            if not os.path.exists(full):
                print(f"SKIP missing {full}")
                continue
            if os.path.isfile(full):
                if should_skip(name):
                    continue
                tar.add(full, arcname=name)
                print(f"+ file {name}")
            else:
                for dirpath, dirnames, filenames in os.walk(full):
                    # prune
                    dirnames[:] = [d for d in dirnames if d not in SKIP_DIR_NAMES]
                    for fn in filenames:
                        fp = os.path.join(dirpath, fn)
                        rel = os.path.relpath(fp, ROOT).replace("\\", "/")
                        if should_skip(rel):
                            continue
                        tar.add(fp, arcname=rel)
                print(f"+ tree {name}")
    return buf.getvalue()


def run(client: paramiko.SSHClient, cmd: str, timeout: int = 600) -> tuple[int, str]:
    print(f"\n===== {cmd[:200]} =====", flush=True)
    _stdin, stdout, stderr = client.exec_command(cmd, timeout=timeout, get_pty=True)
    out_chunks: list[str] = []
    while True:
        if stdout.channel.recv_ready():
            chunk = stdout.channel.recv(8192).decode("utf-8", "replace")
            out_chunks.append(chunk)
            sys_write(chunk)
        if stdout.channel.recv_stderr_ready():
            chunk = stderr.channel.recv(8192).decode("utf-8", "replace")
            out_chunks.append(chunk)
            sys_write(chunk)
        if stdout.channel.exit_status_ready() and not stdout.channel.recv_ready() and not stdout.channel.recv_stderr_ready():
            break
        time.sleep(0.05)
    code = stdout.channel.recv_exit_status()
    # drain
    rest = stdout.read().decode("utf-8", "replace")
    err = stderr.read().decode("utf-8", "replace")
    if rest:
        sys_write(rest)
        out_chunks.append(rest)
    if err:
        sys_write(err)
        out_chunks.append(err)
    print(f"EXIT: {code}", flush=True)
    return code, "".join(out_chunks)


def sys_write(s: str) -> None:
    import sys

    sys.stdout.write(s)
    sys.stdout.flush()


def main() -> int:
    print(f"ROOT={ROOT}")
    print("Building tar...")
    data = build_tar_bytes()
    print(f"tar size={len(data)} bytes")

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        HOST,
        username=USER,
        password=PASSWORD,
        timeout=45,
        allow_agent=False,
        look_for_keys=False,
        banner_timeout=60,
    )
    try:
        remote_tar = f"/tmp/nest_sync_{int(time.time())}.tar.gz"
        sftp = client.open_sftp()
        with sftp.file(remote_tar, "wb") as rf:
            rf.write(data)
        sftp.close()
        print(f"uploaded {remote_tar}")

        # Extract into /opt/registro-eventos-app WITHOUT deleting Flask leftovers
        # or .env.staging / gafetes_output / media
        code, _ = run(
            client,
            f"""
set -e
cd /opt/registro-eventos-app
# preserve secrets and rescued media
test -f .env.staging && cp -a .env.staging /tmp/.env.staging.bak
tar -xzf {remote_tar} -C /opt/registro-eventos-app
test -f /tmp/.env.staging.bak && cp -a /tmp/.env.staging.bak .env.staging
# ensure brand cartel present
test -f apps/api/assets/badges/gala-de-estrellas.png && echo BRAND_API_OK || echo BRAND_API_MISSING
test -f apps/web/public/brand/gala-de-estrellas.png && echo BRAND_WEB_OK || echo BRAND_WEB_MISSING
test -f apps/web/public/brand/gabor-logo.svg && echo LOGO_OK || echo LOGO_MISSING
# if cartel missing, copy from Flask backend (name has spaces)
if [ ! -f apps/api/assets/badges/gala-de-estrellas.png ]; then
  mkdir -p apps/api/assets/badges
  cp -a "/opt/sistema-registro-eventos/backend/GALA DE ESTELLAS.png" apps/api/assets/badges/gala-de-estrellas.png || true
fi
ls -la apps/api/assets/badges/ || true
ls -la apps/web/public/brand/ || true
echo SYNC_EXTRACT_DONE
""",
            timeout=180,
        )
        if code != 0:
            return code

        # Rebuild staging api+web (and worker uses api image)
        code, out = run(
            client,
            """
set -e
cd /opt/registro-eventos-app
# HARD RULE: never compose down -v; never touch sistema-registro-eventos
docker compose -f docker-compose.staging.yml --env-file .env.staging build api web 2>&1
echo BUILD_DONE
""",
            timeout=1200,
        )
        if code != 0:
            return code

        code, _ = run(
            client,
            """
set -e
cd /opt/registro-eventos-app
docker compose -f docker-compose.staging.yml --env-file .env.staging up -d api web worker nginx 2>&1
sleep 8
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
echo '--- smoke ---'
curl -sS -o /dev/null -w 'staging_root=%{http_code}\\n' http://127.0.0.1:8080/
curl -sS -o /dev/null -w 'staging_escanear=%{http_code}\\n' http://127.0.0.1:8080/escanear
curl -sS -o /dev/null -w 'staging_health=%{http_code}\\n' http://127.0.0.1:8080/api/health || curl -sS -o /dev/null -w 'staging_health=%{http_code}\\n' http://127.0.0.1:8080/health || true
curl -sS http://127.0.0.1:8080/api/health 2>/dev/null | head -c 400; echo
curl -sS http://127.0.0.1:8080/health 2>/dev/null | head -c 400; echo
# prove Flask still owns 80/443
ss -tlnp | egrep ':80 |:443 |:8080' || true
curl -sS -o /dev/null -w 'prod_http=%{http_code}\\n' http://127.0.0.1/
docker ps --filter name=flask_registro_app --format '{{.Names}} {{.Status}}'
docker ps --filter name=nginx_registro_proxy --format '{{.Names}} {{.Status}}'
echo SMOKE_DONE
""",
            timeout=180,
        )
        return code
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
