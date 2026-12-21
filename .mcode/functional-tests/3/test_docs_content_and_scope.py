"""Milestone 3 deliverables: required sections, references that point at real
code, and the milestone scope (only the two docs created, no app code changed)."""
import re

from conftest import BASE_REF, REPO_DIR, run


def headings(text, level):
    return [m.group(1).strip() for m in re.finditer(rf"^{'#' * level} (.+)$", text, re.M)]


class TestPrTemplate:
    def test_pr_template_sections(self, pr_template_text):
        assert headings(pr_template_text, 2) == [
            "Summary",
            "Related issue",
            "Type of change",
            "How it was tested",
            "Checklist",
            "Screenshots",
        ]

    def test_type_of_change_checkboxes(self, pr_template_text):
        section = pr_template_text.split("## Type of change")[1].split("## ")[0]
        boxes = re.findall(r"^- \[ \] (.+)$", section, re.M)
        types = [re.search(r"\(`(\w+)`\)", b).group(1) for b in boxes]
        assert types == ["fix", "feat", "docs", "test", "chore"]

    def test_checklist_items(self, pr_template_text):
        section = pr_template_text.split("## Checklist")[1].split("## ")[0]
        boxes = re.findall(r"^- \[ \] (.+)$", section, re.M)
        assert len(boxes) == 4
        assert "`npm run build`" in boxes[0]
        assert "`npm test`" in boxes[1]
        assert "`npx prettier --check .`" in boxes[2]
        assert "Docs updated" in boxes[3]


class TestContributing:
    def test_contributing_sections(self, contributing_text):
        h2 = headings(contributing_text, 2)
        for s in ["Setup", "Branches and commits", "Code style", "Testing",
                  "Before opening a pull request"]:
            assert s in h2

    def test_setup_points_to_readme(self, contributing_text):
        setup = contributing_text.split("## Setup")[1].split("\n## ")[0]
        assert "[README.md](README.md)" in setup
        assert "npm ci" in setup

    def test_branch_prefixes_match_commit_types(self, contributing_text):
        prefixes = re.findall(r"^\| `(\w+)/`", contributing_text, re.M)
        assert prefixes == ["feat", "fix", "docs", "test", "chore"]
        assert "Conventional Commits" in contributing_text

    def test_pre_pr_commands(self, contributing_text):
        sec = contributing_text.split("## Before opening a pull request")[1]
        block = re.search(r"```bash\n(.*?)```", sec, re.S).group(1)
        assert block.strip().splitlines() == ["npm run build", "npm test", "npx prettier --check ."]

    def test_referenced_code_exists(self, contributing_text):
        # Paths and examples cited in the guide must match the real code.
        assert (REPO_DIR / "src/app/calculator.service.ts").exists()
        svc = (REPO_DIR / "src/app/calculator.service.ts").read_text()
        app_ts = (REPO_DIR / "src/app/app.ts").read_text()
        app_html = (REPO_DIR / "src/app/app.html").read_text()
        assert "display = signal('0')" in contributing_text and "display = signal('0')" in app_ts
        assert "inject(CalculatorService)" in contributing_text
        assert "private calc = inject(CalculatorService);" in app_ts
        assert "getHistory()" in svc and "baseUrl = '/api'" in svc and "/calculations" in svc
        assert "@if" in app_html and "@for" in app_html
        assert "*ngIf" not in app_html and "*ngFor" not in app_html
        assert "NgModule" not in app_ts

    def test_relative_links_resolve_except_readme(self, contributing_text):
        # README.md is owned by milestone 1 (spec accepts it may be absent on this branch).
        links = re.findall(r"\]\(([^)#]+)\)", contributing_text)
        local = [l for l in links if not l.startswith("http")]
        missing = [l for l in local if l != "README.md" and not (REPO_DIR / l).exists()]
        assert missing == []


class TestMilestoneScope:
    def test_no_app_code_or_config_changed(self):
        res = run("git", "diff", "--name-only", f"{BASE_REF}..HEAD")
        assert res.returncode == 0, res.stderr
        changed = res.stdout.split()
        protected = [
            f for f in changed
            if f.startswith("src/") or f.startswith("public/") or f.startswith(".vscode/")
            or f in {"package.json", "package-lock.json", "angular.json", "tsconfig.json",
                     "tsconfig.app.json", "tsconfig.spec.json", ".prettierrc", ".editorconfig",
                     "proxy.conf.json", "README.md"}
        ]
        assert protected == []

    def test_only_two_docs_created(self):
        # Test-infrastructure changes are out of scope for this assertion:
        #  - `.mcode/` (functional-test files), and
        #  - `.gitignore`, but ONLY if its diff is purely additive and limited to the
        #    Python/pytest harness patterns (mandatory for the FT environment).
        # Everything else in the branch diff must be exactly the two created docs.
        res = run("git", "diff", "--name-status", f"{BASE_REF}..HEAD")
        assert res.returncode == 0, res.stderr
        changes = sorted(tuple(l.split("\t")) for l in res.stdout.strip().splitlines())
        scoped = [c for c in changes
                  if not c[-1].startswith(".mcode/") and c[-1] != ".gitignore"]
        assert scoped == [("A", ".github/pull_request_template.md"), ("A", "CONTRIBUTING.md")], res.stdout

        # .gitignore (if touched) may only gain the harness Python ignore patterns.
        if any(c[-1] == ".gitignore" for c in changes):
            gi = run("git", "diff", "-U0", f"{BASE_REF}..HEAD", "--", ".gitignore")
            assert gi.returncode == 0, gi.stderr
            body = [l for l in gi.stdout.splitlines()
                    if l[:1] in "+-" and not l.startswith(("+++", "---"))]
            removed = [l for l in body if l.startswith("-")]
            added = {l[1:].strip() for l in body if l.startswith("+")} - {""}
            allowed = {"# Python (functional tests)", ".venv/", "venv/", "__pycache__/",
                       ".pytest_cache/", "*.pyc", "*.pyo"}
            assert removed == [], gi.stdout
            assert added <= allowed, gi.stdout

        # The milestone commits themselves must each only create their doc.
        expected = {
            "docs: add CONTRIBUTING.md contributor guide": ["A\tCONTRIBUTING.md"],
            "docs: add pull request template": ["A\t.github/pull_request_template.md"],
        }
        log = run("git", "log", "--format=%H%x09%s", f"{BASE_REF}..HEAD")
        assert log.returncode == 0, log.stderr
        commits = dict(reversed(l.split("\t", 1)) for l in log.stdout.strip().splitlines())
        for subject, files in expected.items():
            assert subject in commits, log.stdout
            show = run("git", "show", "--name-status", "--format=", commits[subject])
            assert show.returncode == 0, show.stderr
            assert show.stdout.strip().splitlines() == files, show.stdout

        # No other commits in the range may touch anything beyond test infrastructure.
        for subject, sha in commits.items():
            if subject in expected:
                continue
            show = run("git", "show", "--name-only", "--format=", sha)
            touched = [f for f in show.stdout.split()
                       if not f.startswith(".mcode/") and f != ".gitignore"]
            assert touched == [], f"{subject}: {show.stdout}"
