"""Prettier checks: new docs are clean, documented settings behave as described,
and the documented pre-PR command `npx prettier --check .` passes on the repo."""
import shutil
import tempfile
from pathlib import Path

from conftest import REPO_DIR, run


class TestNewDocsPrettierClean:
    def test_new_docs_prettier_clean(self):
        res = run("npx", "prettier", "--check", "CONTRIBUTING.md", ".github/pull_request_template.md")
        assert res.returncode == 0, res.stdout + res.stderr
        assert "All matched files use Prettier code style" in res.stdout


class TestDocumentedPrettierSettings:
    """CONTRIBUTING.md claims printWidth 100, single quotes, angular parser for *.html.
    Exercise those claims by formatting probe files with the repo's .prettierrc."""

    def _fmt(self, name, content):
        # Probe files live inside the repo so the repo's .prettierrc applies; removed afterwards.
        tmpdir = Path(tempfile.mkdtemp(prefix="ftrun_prettier_", dir=str(REPO_DIR)))
        try:
            f = tmpdir / name
            f.write_text(content, encoding="utf-8")
            res = run("npx", "prettier", str(f))
            return res
        finally:
            shutil.rmtree(tmpdir, ignore_errors=True)

    def test_single_quotes_in_ts(self):
        res = self._fmt("probe.ts", 'const a = "hello";\n')
        assert res.returncode == 0, res.stderr
        assert res.stdout == "const a = 'hello';\n"

    def test_print_width_100(self):
        # 99-char line stays on one line; a longer call wraps.
        short = "const x = [" + ", ".join(["'aaaaaa'"] * 8) + "];\n"
        assert len(short.rstrip("\n")) <= 100
        res = self._fmt("probe.ts", short)
        assert res.returncode == 0, res.stderr
        assert res.stdout == short
        long = "const x = [" + ", ".join(["'aaaaaa'"] * 11) + "];\n"
        res = self._fmt("probe.ts", long)
        assert res.returncode == 0, res.stderr
        assert res.stdout.count("\n") > 1

    def test_angular_parser_for_html(self):
        res = self._fmt("probe.html", "@if (x) {<p>hi</p>}\n")
        assert res.returncode == 0, res.stderr
        # angular parser understands control-flow blocks and indents the body by 2 spaces
        assert res.stdout == "@if (x) {\n  <p>hi</p>\n}\n"


class TestPrePrPrettierCheck:
    def test_prettier_check_whole_repo(self):
        res = run("npx", "prettier", "--check", ".")
        assert res.returncode == 0, res.stdout + res.stderr
