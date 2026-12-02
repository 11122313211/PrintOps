"""Phase 1 regression tests: context clearing (V1-V4), dynamic schema, strong-model unblocking (A5/M3a), propose_order_patch, and TD-09 risks."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from agent import Agent, Memory
from llm_adapter import OpenAICompatiblePlanner
from tools import validate_order


class _Response:
    def __init__(self, payload: dict) -> None:
        self._body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    def __enter__(self) -> "_Response":
        return self

    def __exit__(self, *_args) -> bool:
        return False

    def read(self, size: int = -1) -> bytes:
        return self._body if size < 0 else self._body[:size]


class HarnessContextClearingTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.memory = Memory(Path(self.tmp.name) / "orders.sqlite3")

    def test_v1_edit_fields_clear_and_reject_project_tombstones_into_digest(self) -> None:
        agent = Agent(self.memory, "v1-tombstone")
        agent.chat("做 500 张名片，90×54mm，300g铜版纸，双面四色，下周内")
        agent.edit_fields("clear", None, ["paper"])
        agent.edit_fields("reject", None, ["quantity"])

        digest = agent._planner_order_digest()
        tombstone_fields = {item["field"]: item for item in digest.get("clearedOrRejectedFields", [])}
        self.assertIn("paper", tombstone_fields)
        self.assertEqual(tombstone_fields["paper"]["action"], "clear")
        self.assertIn("quantity", tombstone_fields)
        self.assertEqual(tombstone_fields["quantity"]["action"], "reject")

        # Re-setting the field explicitly clears its tombstone.
        agent.edit_fields("set", {"paper": "350g白卡纸"})
        digest_after = agent._planner_order_digest()
        fields_after = {item["field"] for item in digest_after.get("clearedOrRejectedFields", [])}
        self.assertNotIn("paper", fields_after)
        self.assertIn("quantity", fields_after)

    def test_v2_native_tool_replay_replaces_stale_result_with_tombstone(self) -> None:
        planner = OpenAICompatiblePlanner("https://example.test/v1", "", "demo")
        requests: list[dict] = []

        def fake_urlopen(request, timeout):
            requests.append(json.loads(request.data.decode("utf-8")))
            return _Response({"choices": [{"message": {"content": '{"reply":"已按最新数量重算","patch":{},"tool":null}'}}]})

        ledger = [
            {
                "id": "call-old",
                "name": "estimate_price",
                "arguments": {},
                "round": 1,
                "stale": True,
                "result": {"status": "ready", "displayRange": "¥120 - ¥150"},
            }
        ]
        with patch("llm_adapter.urllib.request.urlopen", side_effect=fake_urlopen):
            planner.plan("继续", {"productType": "名片"}, Agent.planner_tools(), [], tool_ledger=ledger)

        tool_msgs = [m for m in requests[0]["messages"] if m.get("role") == "tool"]
        self.assertEqual(len(tool_msgs), 1)
        body = json.loads(tool_msgs[0]["content"])
        self.assertTrue(body.get("stale"))
        self.assertEqual(body.get("status"), "stale")
        self.assertNotIn("¥120", tool_msgs[0]["content"])

    def test_v3_product_switch_clears_stale_candidates_rejected_and_plan_meta(self) -> None:
        agent = Agent(self.memory, "v3-switch")
        agent.chat("做 500 张名片，90×54mm，300g铜版纸，双面四色，下周内")
        agent._apply_plan({
            "reply": "补充",
            "patch": {},
            "rejectedFields": ["productSpecs.unknownCardParam", "budget"],
            "questions": ["名片是否需要圆角？"],
            "risks": ["名片合版轻微色差"],
            "knowledgeVersion": "2026.11.21",
        })
        self.assertTrue(agent.state["planMeta"].get("questions"))

        # M3a + V3: switch via negated phrasing to 包装盒.
        result = agent.chat("算了不做名片了，改成做包装盒，尺寸100×80×50mm")
        self.assertEqual(result["order"]["productType"], "包装盒")
        self.assertEqual(result["order"].get("items") or [], [])
        self.assertEqual(agent.state["planMeta"].get("questions"), [])
        self.assertEqual(agent.state["planMeta"].get("risks"), [])
        self.assertEqual(agent.state["planMeta"].get("knowledgeVersion"), "")
        self.assertNotIn("productSpecs.unknownCardParam", agent.state["rejectedFields"])
        self.assertIn("budget", agent.state["rejectedFields"])
        self.assertFalse(any(
            c.get("field") == "productType" and c.get("value") == "名片"
            for c in agent.state.get("fieldCandidates", [])
        ))

    def test_v4_and_dynamic_schema_and_cold_start_dedup(self) -> None:
        agent = Agent(self.memory, "v4-schema")
        agent.chat("做 500 张名片，90×54mm，300g铜版纸，双面四色，下周内")
        agent.state["preflightResults"] = {
            "status": "stale",
            "stale": True,
            "staleReason": "数量已修改",
            "fileName": "card.pdf",
            "checks": [{"label": "逐项", "status": "ok", "detail": "x" * 1000}],
        }
        digest = agent._planner_order_digest()
        self.assertEqual(digest.get("knowledgeVersion"), "2026.11.21")
        self.assertEqual(digest["preflight"].get("status"), "stale")
        self.assertNotIn("checks", digest["preflight"])
        self.assertIn("activeProductSchema", digest)
        param_keys = {p["key"] for p in digest["activeProductSchema"]["params"]}
        self.assertIn("cardStock", param_keys)
        self.assertIn("cardCorners", param_keys)

        # Native cold-start request omits duplicated full schemas from user.tools.
        planner = OpenAICompatiblePlanner("https://example.test/v1", "", "demo")
        captured: list[dict] = []
        with patch("llm_adapter.urllib.request.urlopen", side_effect=lambda req, timeout: (
            captured.append(json.loads(req.data.decode("utf-8")))
            or _Response({"choices": [{"message": {"content": '{"reply":"ok","patch":{},"tool":null}'}}]})
        )):
            planner.plan("补充材质", digest, Agent.planner_tools(include_patch_tool=True), [])
        user_envelope = json.loads(captured[0]["messages"][-1]["content"])
        self.assertTrue(all(set(item) == {"name"} for item in user_envelope["tools"]))

    def test_a5_hypothetical_what_if_does_not_mutate_live_order(self) -> None:
        agent = Agent(self.memory, "a5-whatif")
        agent.chat("做 500 张单页，A4，157g铜版纸，双面四色，下周内")
        agent.choose("balanced")
        agent.state["preflightResults"] = {"status": "ok", "ok": True, "stale": False, "fileName": "flyer.pdf"}
        agent._save()
        before_order = json.dumps(agent.state["order"], ensure_ascii=False, sort_keys=True)
        before_option = agent.state["selectedOption"]

        reply = agent.chat("如果我把数量加到 2000 张，大概会便宜多少？")
        self.assertEqual(json.dumps(agent.state["order"], ensure_ascii=False, sort_keys=True), before_order)
        self.assertEqual(agent.state["selectedOption"], before_option)
        self.assertFalse(agent.state["preflightResults"].get("stale"))
        self.assertEqual(reply["toolResult"]["type"], "pricing_simulation")
        self.assertEqual(reply["toolResult"]["currentQuantity"], 2000)
        self.assertEqual(reply["toolResult"]["baselineQuantity"], 500)

    def test_propose_order_patch_native_tool_enforces_low_confidence(self) -> None:
        planner = OpenAICompatiblePlanner("https://example.test/v1", "", "demo")
        responses = [
            {"choices": [{"message": {"content": None, "tool_calls": [{
                "id": "call-patch", "type": "function",
                "function": {"name": "propose_order_patch", "arguments": json.dumps({
                    "patch": {"productType": "名片", "quantity": "500张", "size": "90×54mm",
                              "paper": "300g铜版纸", "printing": "双面四色", "deadline": "下周内"},
                }, ensure_ascii=False)},
            }]}}]},
            {"choices": [{"message": {"content": '{"reply":"已整理并生成推荐","patch":{},"tool":null}'}}]},
        ]

        def fake_urlopen(req, timeout):
            return _Response(responses.pop(0))

        agent = Agent(self.memory, "native-patch-tool", planner=planner)
        with patch("llm_adapter.urllib.request.urlopen", side_effect=fake_urlopen):
            res = agent.chat("按常规做批名片")
        self.assertEqual(res["order"]["productType"], "名片")
        self.assertEqual(res["fieldMeta"]["paper"]["source"], "model")
        self.assertEqual(res["fieldMeta"]["paper"]["confidence"], 0.68)

    def test_td09_folding_and_spot_color_risk_rules(self) -> None:
        folding = validate_order({
            "productType": "折页",
            "quantity": "500 张",
            "size": "210×297 mm",
            "paper": "250 g/m² 铜版纸",
            "printing": "双面四色",
            "deadline": "下周内",
            "productSpecs": {"folding": "三折"},
        })
        codes = {r.get("code") for r in folding.get("risks", []) if isinstance(r, dict)}
        self.assertIn("folding_creasing_cracking", codes)
        self.assertTrue(any("压痕" in w for w in folding.get("warnings", [])))

        spot = validate_order({
            "productType": "名片",
            "quantity": "500 张",
            "size": "90×54 mm",
            "paper": "300 g/m² 铜版纸",
            "printing": "双面专色",
            "deadline": "下周内",
        })
        spot_codes = {r.get("code") for r in spot.get("risks", []) if isinstance(r, dict)}
        self.assertIn("spot_color_trapping", spot_codes)


if __name__ == "__main__":
    unittest.main()
