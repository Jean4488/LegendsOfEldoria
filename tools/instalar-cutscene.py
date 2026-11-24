#!/data/data/com.termux/files/usr/bin/python
"""Instala a abertura do PR #2 sem usar o repositório Git da pasta do Acode."""
import fcntl
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

REMOTE = "https://github.com/Jean4488/LegendsOfEldoria.git"
BRANCH = "feat/noite-estilhacada"
FILES = [
    "index.html", "player.js", "scenes.js", "timeline.js", "style.css",
    "audio/narracao.mp3", "audio/vigilia.mp3",
    *(f"art/planos-{i}.webp" for i in range(1, 7)),
    "art/magos.webp", "art/moradores.webp",
]
MENU = Path("menu/menu.js")


def new_game_menu(data):
    functions = list(re.finditer(
        rb"(?ms)^window\.startNewGame\s*=\s*function\s*\(\s*\)\s*\{.*?^\};", data))
    if len(functions) != 1:
        raise ValueError("Função startNewGame local não reconhecida. Menu preservado.")
    body = functions[0]
    links = list(re.finditer(
        rb"""(?m)^\s*window\.location\.href\s*=\s*(['"])(game/game\.html|cutscene/index\.html)\1\s*;""",
        body.group()))
    if len(links) != 1:
        raise ValueError("Destino de Novo Jogo ambíguo. Menu preservado.")
    begin, end = links[0].span(2)
    return data[:body.start()+begin] + b"cutscene/index.html" + data[body.start()+end:]


def atomic_write(path, contents):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        tmp = Path(temp.name)
    try:
        tmp.write_bytes(contents)
        if path.exists():
            try:
                shutil.copymode(path, tmp)
            except PermissionError:
                # O armazenamento compartilhado do Android pode sintetizar as permissões.
                pass
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def install(root, source, backup_dir):
    changes = {}
    for name in FILES:
        relative = Path("cutscene") / name
        data = (source / relative).read_bytes()
        # Compara também com o objeto Git, independentemente do checkout.
        expected = subprocess.check_output(["git", "-C", source, "rev-parse", f"HEAD:{relative}"]).strip()
        digest = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        if not data or digest.encode() != expected:
            raise ValueError(f"Arquivo da branch incompleto: {relative}")
        if name.endswith(".webp") and (data[:4] != b"RIFF" or data[8:12] != b"WEBP"
                                      or int.from_bytes(data[4:8], "little")+8 != len(data)):
            raise ValueError(f"WebP inválido: {relative}")
        changes[relative] = data
    changes[MENU] = new_game_menu((root / MENU).read_bytes())

    for rel in changes:
        path = root / rel
        if path.resolve() != path or (path.exists() and not path.is_file()):
            raise ValueError(f"Destino inesperado: {path}")
    for directory in ("cutscene", "menu"):
        path = root / directory
        if path.exists():
            shutil.copytree(path, backup_dir / directory, symlinks=True)
    print(f"Backup antes da instalação: {backup_dir}", flush=True)

    written = []
    try:
        for rel, data in changes.items():
            dest = root / rel
            if dest.exists() and dest.read_bytes() == data:
                continue
            written.append(rel)
            atomic_write(dest, data)
        for rel, data in changes.items():
            if (root / rel).read_bytes() != data:
                raise IOError(f"Verificação após a cópia falhou: {rel}")
    except BaseException:
        for rel in reversed(written):
            old = backup_dir / rel
            if old.is_file():
                atomic_write(root / rel, old.read_bytes())
            else:
                (root / rel).unlink(missing_ok=True)
        raise


def main():
    if len(sys.argv) > 2:
        raise ValueError("Uso: python instalar-cutscene.py [pasta do projeto]")
    root = Path(sys.argv[1] if len(sys.argv) == 2 else "/storage/emulated/0/LegendsOfEldoria").resolve()
    if not all((root / path).is_file() for path in ["Index.html", MENU, "game/game.html"]):
        raise ValueError(f"Projeto inacessível ou incompleto: {root}. Confira termux-setup-storage.")
    backups = Path.home() / "eldoria-backups"
    if backups.resolve().is_relative_to(root):
        raise ValueError("O diretório de backup precisa ficar fora do projeto.")
    backups.mkdir(exist_ok=True)
    with (backups / ".instalacao.lock").open("a") as lock, tempfile.TemporaryDirectory() as temp:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        src = Path(temp) / "branch"
        subprocess.run(["git", "clone", "--depth", "1", "--single-branch", "--branch", BRANCH,
                        REMOTE, str(src)], check=True)
        commit = subprocess.check_output(["git", "-C", src, "rev-parse", "--short", "HEAD"], text=True).strip()
        backup = Path(tempfile.mkdtemp(prefix=f"antes-{commit}-", dir=backups))
        install(root, src, backup)
    print(f"Sucesso. Commit {commit}: 6 cenários em camadas, 2 folhas de personagens, 2 áudios, scripts e menu verificados.")
    print(f"No Acode, abra {root}/Index.html na prévia e escolha Novo Jogo.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError, KeyboardInterrupt) as error:
        sys.exit(f"Instalação interrompida: {error}")
