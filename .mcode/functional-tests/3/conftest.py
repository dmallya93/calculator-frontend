import json
import os
import subprocess
from pathlib import Path

import pytest

REPO_DIR = Path(os.environ.get("WORKSPACE_DIR", "/l2l/workspace")) / "calculator-frontend"
CONTRIBUTING = REPO_DIR / "CONTRIBUTING.md"
PR_TEMPLATE = REPO_DIR / ".github" / "pull_request_template.md"
BASE_REF = "origin/morph-ckm-416c-j1main"


def run(*args, timeout=300, input_text=None, cwd=None):
    """Run a command from the repo root and capture its output."""
    return subprocess.run(
        list(args),
        cwd=str(cwd or REPO_DIR),
        capture_output=True,
        text=True,
        timeout=timeout,
        input=input_text,
    )


def read_tsconfig(name):
    """Parse a tsconfig file (JSONC, comments allowed) with TypeScript's own reader."""
    script = (
        "const ts=require('typescript');"
        f"const r=ts.readConfigFile({json.dumps(name)},ts.sys.readFile);"
        "process.stdout.write(JSON.stringify(r.config));"
    )
    res = run("node", "-e", script)
    assert res.returncode == 0, res.stderr
    return json.loads(res.stdout)


@pytest.fixture(scope="session", autouse=True)
def node_modules_installed():
    """The documented commands need dependencies installed (`npm ci`)."""
    if not (REPO_DIR / "node_modules" / ".bin" / "prettier").exists():
        res = run("npm", "ci", "--no-audit", "--no-fund", timeout=600)
        assert res.returncode == 0, res.stderr


@pytest.fixture(scope="session")
def contributing_text():
    return CONTRIBUTING.read_text(encoding="utf-8")


@pytest.fixture(scope="session")
def pr_template_text():
    return PR_TEMPLATE.read_text(encoding="utf-8")
