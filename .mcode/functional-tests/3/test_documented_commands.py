"""Commands and settings documented in CONTRIBUTING.md / PR template, checked
against the repo's own tooling (npm, ng, tsc)."""
import json

from conftest import run


class TestNpmRunBuild:
    def test_npm_run_build_succeeds(self, contributing_text, pr_template_text):
        assert "npm run build" in contributing_text
        assert "npm run build" in pr_template_text
        res = run("npm", "run", "build", timeout=600)
        assert res.returncode == 0, res.stdout + res.stderr
        assert "Application bundle generation complete" in res.stdout + res.stderr


class TestNpmTestScript:
    def test_npm_test_script_defined(self, contributing_text, pr_template_text):
        assert "npm test" in contributing_text
        assert "npm test" in pr_template_text
        res = run("npm", "pkg", "get", "scripts.test")
        assert res.returncode == 0, res.stderr
        assert json.loads(res.stdout) == "ng test"


class TestStrictTypeScript:
    def test_strict_flags_effective(self, contributing_text):
        res = run("npx", "tsc", "-p", "tsconfig.app.json", "--showConfig")
        assert res.returncode == 0, res.stderr
        opts = json.loads(res.stdout)["compilerOptions"]
        for flag in [
            "strict",
            "noImplicitOverride",
            "noPropertyAccessFromIndexSignature",
            "noImplicitReturns",
            "noFallthroughCasesInSwitch",
        ]:
            assert f"`{flag}`" in contributing_text
            assert opts.get(flag) is True, flag

    def test_code_compiles_under_strict(self):
        res = run("npx", "tsc", "-p", "tsconfig.app.json", "--noEmit")
        assert res.returncode == 0, res.stdout + res.stderr

    def test_strict_templates_options(self, contributing_text):
        # angularCompilerOptions are not shown by tsc --showConfig; read via node (strip comments)
        script = (
            "const ts=require('typescript');"
            "const r=ts.readConfigFile('tsconfig.json',ts.sys.readFile);"
            "process.stdout.write(JSON.stringify(r.config.angularCompilerOptions));"
        )
        res = run("node", "-e", script)
        assert res.returncode == 0, res.stderr
        ng = json.loads(res.stdout)
        for flag in ["strictTemplates", "strictInjectionParameters", "strictInputAccessModifiers"]:
            assert f"`{flag}`" in contributing_text
            assert ng.get(flag) is True, flag


class TestSpecConfig:
    def test_spec_tsconfig_globals_and_include(self, contributing_text):
        res = run("npx", "tsc", "-p", "tsconfig.spec.json", "--showConfig")
        # tsc may report "no inputs" (exit 1) when there are no spec files yet; config is still printed.
        cfg_out = res.stdout
        script = (
            "const ts=require('typescript');"
            "const r=ts.readConfigFile('tsconfig.spec.json',ts.sys.readFile);"
            "process.stdout.write(JSON.stringify(r.config));"
        )
        res = run("node", "-e", script)
        assert res.returncode == 0, res.stderr
        cfg = json.loads(res.stdout)
        assert cfg["compilerOptions"]["types"] == ["vitest/globals"]
        assert "src/**/*.spec.ts" in cfg["include"]
        assert 'types: ["vitest/globals"]' in contributing_text
        assert "src/**/*.spec.ts" in contributing_text
        assert cfg_out is not None


class TestSchematicsSkipTests:
    def test_ng_schematics_skip_tests(self, contributing_text):
        res = run("npx", "ng", "config", "projects.calculator-frontend.schematics")
        assert res.returncode == 0, res.stdout + res.stderr
        schematics = json.loads(res.stdout)
        assert schematics, "no schematics configured"
        for name in ["component", "service", "directive", "pipe", "class"]:
            assert schematics[f"@schematics/angular:{name}"]["skipTests"] is True
        assert "skipTests: true" in contributing_text
