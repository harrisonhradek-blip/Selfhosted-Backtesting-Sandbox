"""Create the project environment, install dependencies, and run the app."""

from __future__ import annotations

import os
import subprocess
import sys
import venv
from pathlib import Path


ROOT = Path(__file__).resolve().parent
ENV_DIR = ROOT / ".venv"


def main() -> int:
    if not (ENV_DIR / ("Scripts/python.exe" if os.name == "nt" else "bin/python")).exists():
        print("Creating virtual environment...")
        venv.EnvBuilder(with_pip=True).create(ENV_DIR)

    python = ENV_DIR / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    print("Installing/updating dependencies...")
    subprocess.run(
        [str(python), "-m", "pip", "install", "-r", str(ROOT / "requirements.txt")],
        cwd=ROOT,
        check=True,
    )
    print("Starting Trading Sandbox...")
    return subprocess.run([str(python), str(ROOT / "run.py")], cwd=ROOT).returncode


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from error
