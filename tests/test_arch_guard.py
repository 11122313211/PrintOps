"""Architecture guard tests: acyclic runtime graph, layering rules, and SSOT checks."""

from __future__ import annotations

from pathlib import Path
import tempfile
import unittest

from scripts import arch_guard


ROOT = Path(__file__).resolve().parents[1]


class ArchitectureGuardTest(unittest.TestCase):
    def test_runtime_import_graph_has_zero_cycles(self):
        graph, _ = arch_guard.build_import_graph(ROOT)
        self.assertGreaterEqual(len(graph), 20)
        self.assertEqual(arch_guard.find_cycles(graph), [])

    def test_runtime_import_graph_has_zero_forbidden_layer_edges(self):
        _, raw_imports = arch_guard.build_import_graph(ROOT)
        self.assertEqual(arch_guard.find_layer_violations(raw_imports), [])

    def test_version_matches_top_level_docs(self):
        self.assertEqual(arch_guard.check_version_consistency(ROOT), [])

    def test_living_docs_have_no_stale_script_refs_or_broken_links(self):
        self.assertEqual(arch_guard.check_doc_script_references(ROOT), [])

    def test_doc_script_reference_guard_catches_legacy_and_missing_paths(self):
        with tempfile.TemporaryDirectory(prefix="printops-arch-guard-") as tmp:
            root = Path(tmp)
            (root / "scripts").mkdir()
            (root / "scripts" / "dev_check.py").write_text("# stub\n", encoding="utf-8")
            (root / "README.md").write_text(
                "Run `python tools/dev_check.py` or `python scripts/ghost.py`.\n"
                "See [missing](docs/MISSING.md).\n",
                encoding="utf-8",
            )
            errors = arch_guard.check_doc_script_references(root)
            self.assertEqual(len(errors), 3)
            self.assertTrue(any("tools/dev_check.py" in e for e in errors))
            self.assertTrue(any("scripts/ghost.py" in e for e in errors))
            self.assertTrue(any("docs/MISSING.md" in e for e in errors))

    def test_frontend_js_syntax_passes_when_node_present(self):
        errors, _ = arch_guard.check_js_syntax(ROOT)
        self.assertEqual(errors, [])

    def test_no_root_module_directory_collisions(self):
        self.assertEqual(arch_guard.check_namespace_collisions(ROOT), [])

    def test_frontend_esm_imports_resolve_cleanly(self):
        self.assertEqual(arch_guard.check_esm_imports(ROOT), [])

    def test_find_cycles_detects_synthetic_cycle(self):
        cycles = arch_guard.find_cycles({"a": {"b"}, "b": {"c"}, "c": {"a"}})
        self.assertEqual(cycles, [["a", "b", "c", "a"]])

    def test_llm_layer_cannot_import_domain_or_pricing(self):
        violations = arch_guard.find_layer_violations({
            "printops.llm.plan_validator": [(10, "printops.domain.order_model")],
            "printops.llm.planner": [(12, "printops.tools.registry")],
        })
        self.assertEqual(len(violations), 2)
        self.assertTrue(any("printops.llm.plan_validator" in v for v in violations))
        self.assertTrue(any("printops.llm.planner" in v for v in violations))

    def test_plan_validator_decoupled_registration_and_explicit_contract(self):
        from printops.llm.planner import OpenAICompatiblePlanner

        plan = OpenAICompatiblePlanner.validate_plan(
            {
                "reply": "测试",
                "patch": {"dimensions": {"finishedSize": "90×54mm", "unknownDim": "1"}, "productSpecs": {"cardStock": "铜版纸"}},
            },
            plan_contract={
                "dimension_keys": ("finishedSize",),
                "spec_keys_fn": lambda _hint=None: {"cardStock"},
            },
        )
        self.assertEqual(plan["patch"]["dimensions"], {"finishedSize": "90×54mm"})
        self.assertEqual(plan["patch"]["productSpecs"], {"cardStock": "铜版纸"})
        self.assertEqual(plan["rejectedFields"], ["dimensions.unknownDim"])


if __name__ == "__main__":
    unittest.main()
