"""Testuje Vite i FastAPI na osobnych, wolnych portach."""
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[1]
def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        return sock.getsockname()[1]

def stop(process):
    if process.poll() is not None:
        return
    process.terminate()
    try:
        process.wait(timeout=3)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=3)

with socket.socket() as api_socket, socket.socket() as web_socket:
    api_socket.bind(("127.0.0.1",0))
    web_socket.bind(("127.0.0.1",0))
    api_port, web_port = api_socket.getsockname()[1], web_socket.getsockname()[1]
env = {**os.environ,"MOTION_API_PORT":str(api_port),"GEMINI_API_KEY":""}
commands = [
    ([sys.executable,"-m","uvicorn","backend.app.main:app","--host","127.0.0.1","--port",str(api_port)],root),
    (["node","node_modules/vite/bin/vite.js","--host","127.0.0.1","--port",str(web_port)],root/"frontend"),
]
processes = []
base = f"http://127.0.0.1:{web_port}"
try:
    for command,cwd in commands:
        processes.append(subprocess.Popen(command,cwd=cwd,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
    for _ in range(60):
        if any(p.poll() is not None for p in processes):
            raise RuntimeError("Serwer zakończył pracę przed uruchomieniem testu.")
        try:
            with urllib.request.urlopen(base+"/api/status",timeout=1) as response:
                status=json.load(response)
            break
        except OSError:
            time.sleep(.5)
    else:
        raise RuntimeError("Serwery nie uruchomiły się.")
    assert status["mode"] == "demo"
    with urllib.request.urlopen(base+"/api/examples") as response:
        examples=json.load(response)
    prompt=next(x["prompt"] for x in examples if x["id"]=="sequence")
    request=urllib.request.Request(base+"/api/generate",data=json.dumps({"prompt":prompt}).encode(),
        headers={"Content-Type":"application/json"},method="POST")
    with urllib.request.urlopen(request,timeout=60) as response:
        result=json.load(response)
    assert len(result["frames"])>0 and len(result["plan"]["actions"])==6
    assert result["metrics"]["plan"]["order_ok"] and result["metrics"]["plan"]["repetitions_ok"]
    with urllib.request.urlopen(base+"/") as response:
        assert b"root" in response.read()
    print(f"OK: Vite -> FastAPI, frames={len(result['frames'])}, actions={len(result['plan']['actions'])}.")
finally:
    for process in reversed(processes):
        stop(process)
