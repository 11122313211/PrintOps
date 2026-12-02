"""Phase 2 tests: FinOps telemetry aggregation/API and VCR live LLM replay evaluation."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from agent import Agent, Memory
from llm_adapter import OpenAICompatiblePlanner
from printops.web.server import dispatch_get
from scripts import annotate_case, eval_live_llm


class _Response:
    def __init__(self, payload: dict) -> None:
        self._body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    def __enter__(self) -> "_Response":
        return self

    def __exit__(self, *_args) -> bool:
        return False

    def read(self, size: int = -1) -> bytes:
        return self._body if size < 0 else self._body[:size]


class FinOpsAndVcrTest(unittest.TestCase):
    def test_finops_telemetry_records_usage_truncation_and_stats_endpoint(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "finops.sqlite3"
            memory = Memory(db_path)
            planner = OpenAICompatiblePlanner("https://example.test/v1", "", "finops-demo")
            agent = Agent(memory, "finops-session", planner=planner)

            resp = {
                "usage": {"prompt_tokens": 450, "completion_tokens": 50, "total_tokens": 500},
                "choices": [{"message": {"content": '{"reply":"请确认尺寸","patch":{},"tool":null}'}}],
            }
            with patch("llm_adapter.urllib.request.urlopen", return_value=_Response(resp)):
                result = agent.chat("做500张名片")

            metrics_events = [e for e in result["runTrace"] if e.get("step") == "plan" and e.get("status") == "metrics"]
            self.assertEqual(len(metrics_events), 2)
            self.assertEqual(metrics_events[0]["totalTokens"], 500)
            self.assertEqual(metrics_events[0]["protocol"], "native_json")

            # Verify SQLite and in-memory parity for load_llm_stats
            sql_stats = memory.store.load_llm_stats(30)
            self.assertEqual(sql_stats["calls"], 2)
            self.assertEqual(sql_stats["totalTokens"], 1000)
            self.assertEqual(sql_stats["scope"], "local-only")

            with patch("printops.web.server.session_memory", return_value=memory):
                api_stats = dispatch_get("/api/tools/stats?window=30d")
            self.assertEqual(api_stats["llmSummary"]["calls"], 2)
            self.assertEqual(api_stats["llmSummary"]["totalTokens"], 1000)

    def test_vcr_replay_suite_passes_all_scenarios(self) -> None:
        report = eval_live_llm.run_replay()
        self.assertGreaterEqual(report["total"], 12)
        self.assertEqual(report["failed"], 0, report["cases"])
        self.assertEqual(report["passRate"], 100.0)

    def test_annotate_case_list_sessions_readonly(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "sessions.sqlite3"
            memory = Memory(db_path)
            Agent(memory, "demo-real-1").chat("做500张名片，90×54mm")
            rows = annotate_case.list_sessions_summary(db_path)
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["sessionId"], "demo-real-1")
            self.assertEqual(rows[0]["productType"], "名片")


if __name__ == "__main__":
    unittest.main()
