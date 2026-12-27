"""Uruchamia oba serwery deweloperskie i kończy je po Ctrl+C."""
import subprocess
import sys
import time
from pathlib import Path

root = Path(__file__).resolve().parents[1]
commands = [
    ([sys.executable, "-m", "uvicorn", "backend.app.main:app", "--host", "127.0.0.1", "--port", "8000"], root),
    (["node", "node_modules/vite/bin/vite.js", "--host", "127.0.0.1"], root / "frontend"),
]
processes = []
try:
    for command, cwd in commands:
        processes.append(subprocess.Popen(command, cwd=cwd))
    while all(p.poll() is None for p in processes):
        time.sleep(0.5)
finally:
    for p in processes:
        if p.poll() is None:
            p.terminate()
    for p in processes:
        p.wait()
