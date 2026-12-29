#!/usr/bin/env python3
"""Compila e prova i pacchetti BSD in una macchina virtuale QEMU/KVM.

Eseguito DENTRO il container di docker/bsd.Dockerfile (vedi scripts/build-bsd.ps1).
Sorgenti in /src (sola lettura), frontend già compilato in /out/frontend, risultati in /out/dist.
Uso: bsd-vm.py freebsd14|freebsd15|openbsd|netbsd [--keep]
"""
import hashlib
import http.server
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request

import pexpect

WORK = "/vm"
KEY = f"{WORK}/id_ed25519"
SSH_OPTS = ["-i", KEY, "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null",
            "-o", "LogLevel=ERROR", "-o", "ConnectTimeout=5", "-o", "ServerAliveInterval=30"]

FREEBSD = "https://download.freebsd.org/releases/VM-IMAGES/{v}-RELEASE/amd64/Latest/"
SYSTEMS = {
    "freebsd14": {"family": "freebsd", "version": "14.5"},
    "freebsd15": {"family": "freebsd", "version": "15.2"},
    "openbsd": {"family": "openbsd", "version": "8.0"},
    "netbsd": {"family": "netbsd", "version": "11.0"},
}


def log(msg):
    print(f"--- [{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def download(base, name, sumfile, algo):
    """Scarica base+name verificando il checksum pubblicato nella stessa cartella."""
    with urllib.request.urlopen(base + sumfile) as r:
        sums = r.read().decode()
    m = re.search(rf"\({re.escape(name)}\) = ([0-9a-f]+)", sums)
    if not m:
        sys.exit(f"checksum di {name} non trovato in {sumfile}")
    path = f"{WORK}/{name}"
    for attempt in (1, 2):
        if not os.path.exists(path):
            log(f"scarico {base}{name}")
            subprocess.run(["curl", "-fsSL", "--retry", "3", "-o", path, base + name], check=True)
        h = hashlib.new(algo)
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
        if h.hexdigest() == m.group(1):
            return path
        os.remove(path)
    sys.exit(f"checksum errato per {name}")


def qemu(system, disk, extra=(), cpus=2, mem="5G"):
    """Avvia la VM con la console seriale collegata a pexpect."""
    args = ["-enable-kvm", "-cpu", "host", "-smp", str(cpus), "-m", mem,
            "-machine", "graphics=off", "-nographic",
            "-drive", f"file={disk},if=none,id=root,cache=unsafe,discard=unmap",
            "-device", "virtio-blk-pci,drive=root,bootindex=2",
            "-netdev", "user,id=net0,hostfwd=tcp:127.0.0.1:2222-:22",
            "-device", "virtio-net-pci,netdev=net0", *extra]
    child = pexpect.spawn("qemu-system-x86_64", args, encoding="utf-8", codec_errors="replace", timeout=900)
    child.logfile_read = open(f"/out/{system}-serial.log", "a")
    return child


def drain(child):
    """Continua a leggere la console, altrimenti la VM si blocca quando il buffer si riempie."""
    def run():
        while True:
            try:
                child.expect([pexpect.TIMEOUT, pexpect.EOF], timeout=5)
                if not child.isalive():
                    return
            except Exception:
                return
    threading.Thread(target=run, daemon=True).start()


def ssh(cmd, check=True):
    return subprocess.run(["ssh", *SSH_OPTS, "-p", "2222", "root@127.0.0.1", cmd], check=check)


def wait_ssh(child, minutes=10):
    end = time.time() + minutes * 60
    while time.time() < end:
        if not child.isalive():
            sys.exit("la VM si è fermata (vedi il log seriale)")
        if subprocess.run(["ssh", *SSH_OPTS, "-p", "2222", "root@127.0.0.1", "true"],
                          capture_output=True).returncode == 0:
            return
        time.sleep(5)
    sys.exit("SSH non raggiungibile (vedi il log seriale)")


def pubkey():
    if not os.path.exists(KEY):
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", KEY], check=True)
    with open(KEY + ".pub") as f:
        return f.read().strip()


def boot_freebsd(system, version):
    name = f"FreeBSD-{version}-RELEASE-amd64-BASIC-CLOUDINIT-ufs.qcow2.xz"
    archive = download(FREEBSD.format(v=version), name, "CHECKSUM.SHA256", "sha256")
    disk = f"{WORK}/{system}.qcow2"
    fresh = not os.path.exists(disk)
    if fresh:
        with open(disk, "wb") as out:
            subprocess.run(["xz", "-dc", archive], stdout=out, check=True)
        subprocess.run(["qemu-img", "resize", disk, "32G"], check=True)
    seed = f"{WORK}/seed"
    os.makedirs(seed, exist_ok=True)
    with open(f"{seed}/meta-data", "w") as f:
        f.write(f"instance-id: {system}\nlocal-hostname: mdr\n")
    with open(f"{seed}/user-data", "w") as f:
        f.write("#!/bin/sh\nmkdir -p /root/.ssh\n"
                f"echo '{pubkey()}' > /root/.ssh/authorized_keys\n"
                "echo 'PermitRootLogin prohibit-password' >> /etc/ssh/sshd_config\n"
                "sysrc sshd_enable=YES\nservice sshd restart\n")
    subprocess.run(["genisoimage", "-quiet", "-V", "cidata", "-r", "-J", "-o", f"{WORK}/seed.iso",
                    f"{seed}/user-data", f"{seed}/meta-data"], check=True)
    child = qemu(system, disk, ["-drive", f"file={WORK}/seed.iso,if=virtio,format=raw,readonly=on"])
    drain(child)
    return child, disk


def install_openbsd(system, version, disk):
    short = version.replace(".", "")
    base = f"https://cdn.openbsd.org/pub/OpenBSD/{version}/amd64/"
    mini = download(base, f"miniroot{short}.img", "SHA256", "sha256")
    www = f"{WORK}/www"
    os.makedirs(www, exist_ok=True)
    answers = {
        "System hostname": "mdr",
        "Password for root account": "*************",  # password disabilitata: si entra solo con la chiave
        "Public ssh key for root account": pubkey(),
        "Do you expect to run the X Window System": "no",
        "Change the default console to com0": "yes",
        "Which speed should com0 use": "115200",
        "Setup a user": "no",
        "Allow root ssh login": "prohibit-password",
        "What timezone are you in": "UTC",
        "Which disk is the root disk": "sd0",
        "Encrypt the root disk": "no",
        "URL to autopartitioning template for disklabel": "http://10.0.2.2:8000/disklabel",
        "Location of sets": "http",
        "HTTP Server": "cdn.openbsd.org",
        "Server directory": f"pub/OpenBSD/{version}/amd64",
        "Set name(s)": "-game*",
    }
    with open(f"{www}/install.conf", "w") as f:
        f.writelines(f"{k} = {v}\n" for k, v in answers.items())
    # /usr/local riceve wxneeded dall'installer (serve a WebKit); cargo compila in /home.
    with open(f"{www}/disklabel", "w") as f:
        f.write("/ 8G\nswap 4G\n/usr/local 16G\n/home 8G-* 100%\n")

    handler = lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=www, **k)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 8000), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    log("installazione automatica di OpenBSD")
    child = qemu(system, disk, ["-no-reboot", "-drive", f"file={mini},if=none,id=inst,format=raw,snapshot=on",
                                "-device", "virtio-blk-pci,drive=inst,bootindex=1"])
    child.expect("boot>")
    child.send("set tty com0\r")
    child.expect("boot>")
    child.send("boot\r")
    child.expect(r"\(A\)utoinstall")
    child.send("a\r")
    child.expect("Response file location")
    child.send("http://10.0.2.2:8000/install.conf\r")
    child.expect(pexpect.EOF, timeout=2400)
    server.shutdown()


def boot_openbsd(system, version):
    disk = f"{WORK}/{system}.qcow2"
    if not os.path.exists(disk):
        subprocess.run(["qemu-img", "create", "-q", "-f", "qcow2", disk, "44G"], check=True)
        try:
            install_openbsd(system, version, disk)
        except BaseException:
            os.remove(disk)
            raise
    child = qemu(system, disk)
    drain(child)
    return child, disk


def boot_netbsd(system, version):
    name = f"NetBSD-{version}-amd64-live.img.gz"
    archive = download(f"https://cdn.netbsd.org/pub/NetBSD/images/{version}/", name, "SHA512", "sha512")
    disk = f"{WORK}/{system}.qcow2"
    fresh = not os.path.exists(disk)
    if fresh:
        raw = f"{WORK}/{system}.raw"
        with open(raw, "wb") as out:
            subprocess.run(["gzip", "-dc", archive], stdout=out, check=True)
        subprocess.run(["qemu-img", "convert", "-O", "qcow2", raw, disk], check=True)
        os.remove(raw)
        subprocess.run(["qemu-img", "resize", disk, "32G"], check=True)
    child = qemu(system, disk)
    # Al primo avvio l'immagine ridimensiona il disco e si riavvia: la console seriale
    # va scelta di nuovo a ogni passaggio dal boot loader.
    while child.expect([r"(\d)\. Drop to boot prompt", "login:"], timeout=900) == 0:
        child.send(child.match.group(1))
        child.expect("> ")
        child.send("consdev com0\r")
        child.expect("> ")
        child.send("boot\r")
    child.send("root\r")
    child.expect("# ")
    if fresh:
        for cmd in ("mkdir -p /root/.ssh", f"echo '{pubkey()}' > /root/.ssh/authorized_keys",
                    "echo 'PermitRootLogin prohibit-password' >> /etc/ssh/sshd_config",
                    "echo sshd=yes >> /etc/rc.conf", "echo dhcpcd=yes >> /etc/rc.conf",
                    "service dhcpcd start", "service sshd start"):
            child.send(cmd + "\r")
            child.expect("# ", timeout=300)
    drain(child)
    return child, disk


def source_tarball():
    stage = f"{WORK}/stage"
    shutil.rmtree(stage, ignore_errors=True)
    skip = shutil.ignore_patterns("node_modules", "target", "gen", "out", ".git", "dist")
    shutil.copytree("/src", stage, ignore=skip)
    shutil.copytree("/out/frontend", f"{stage}/dist")
    subprocess.run(["tar", "-czf", f"{WORK}/src.tar.gz", "-C", stage, "."], check=True)
    shutil.rmtree(stage)
    return f"{WORK}/src.tar.gz"


def screenshot(system, workdir):
    """Copia la schermata della prova in out/bsd/screens/<sistema>.png, se esiste."""
    xwd = f"{WORK}/{system}.xwd"
    got = subprocess.run(["scp", *SSH_OPTS, "-P", "2222", f"root@127.0.0.1:{workdir}/screen.xwd", xwd])
    if got.returncode == 0:
        os.makedirs("/out/screens", exist_ok=True)
        subprocess.run(["convert", f"xwd:{xwd}", f"/out/screens/{system}.png"], check=False)
        os.remove(xwd)


def main():
    system = sys.argv[1]
    cfg = SYSTEMS[system]
    boot = {"freebsd": boot_freebsd, "openbsd": boot_openbsd, "netbsd": boot_netbsd}[cfg["family"]]
    child, disk = boot(system, cfg["version"])
    ok = False
    try:
        wait_ssh(child)
        log("VM pronta, copio i sorgenti")
        subprocess.run(["scp", *SSH_OPTS, "-P", "2222", source_tarball(), "root@127.0.0.1:/root/src.tar.gz"],
                       check=True)
        workdir = "/home/build" if cfg["family"] == "openbsd" else "/root/build"
        ssh(f"rm -rf {workdir}/app && mkdir -p {workdir}/app && cd {workdir}/app && tar -xzf /root/src.tar.gz")
        log("compilazione, pacchetto e prova nella VM")
        try:
            ssh(f"cd {workdir}/app && sh docker/bsd-guest.sh {workdir}")
        finally:
            screenshot(system, workdir)
        os.makedirs("/out/dist", exist_ok=True)
        subprocess.run(["scp", *SSH_OPTS, "-P", "2222", f"root@127.0.0.1:{workdir}/dist/*", "/out/dist/"],
                       check=True)
        ok = True
    finally:
        ssh("shutdown -p now", check=False)
        try:
            child.wait() if child.isalive() else None
        except Exception:
            child.terminate(force=True)
        # Il disco occupa diversi GiB: si conserva solo se richiesto o se serve a diagnosticare.
        if ok and "--keep" not in sys.argv:
            os.remove(disk)
    log(f"{system}: completato")


if __name__ == "__main__":
    main()
