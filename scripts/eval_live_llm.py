"""真模型 VCR 录制与离线回放评测脚本（纯 Python 标准库）。

用途：
  1. --replay（默认，纯离线零网络）：加载 VCR 录制夹具，通过真实的 OpenAICompatiblePlanner
     协议解析、预算裁剪、工具网关与状态机跑完全部多轮/对抗/动态 Schema 轨迹用例；
  2. --record（仅在配置真实兼容模型环境变量 PRINTOPS_LLM_URL/KEY/MODEL 时手动执行）：
     向真实模型发请求并脱敏落盘响应序列，用于真实模型能力回归追踪。
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
import time
from io import BytesIO
from pathlib import Path
from typing import Any
from unittest.mock import patch
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import stdio_utf8
from agent import Agent, Memory
from llm_adapter import OpenAICompatiblePlanner

DEFAULT_FIXTURE = ROOT / "tests" / "fixtures" / "live_llm_vcr_cases.json"


class _VcrResponse:
    def __init__(self, payload: dict[str, Any]) -> None:
        self._body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    def __enter__(self) -> "_VcrResponse":
        return self

    def __exit__(self, *_args: Any) -> bool:
        return False

    def read(self, size: int = -1) -> bytes:
        return self._body if size < 0 else self._body[:size]


def _run_setup(agent: Agent, setup_steps: list[dict[str, Any]]) -> None:
    for step in setup_steps:
        kind = step.get("type")
        if kind == "chat":
            agent.chat(str(step.get("text", "")), step.get("patch"), step.get("itemIndex"))
        elif kind == "choose":
            agent.choose(str(step.get("optionId", "balanced")), step.get("itemIndex"))
        elif kind == "edit_fields":
            agent.edit_fields(str(step.get("action", "clear")), step.get("values"), step.get("fields"), step.get("itemIndex"))
        elif kind == "set_preflight":
            agent.state["preflightResults"] = step.get("value") or {}
            agent._save()


def _check_assertions(case: dict[str, Any], agent: Agent, final: dict[str, Any], requests: list[dict[str, Any]],
                      planner: OpenAICompatiblePlanner) -> list[str]:
    failures: list[str] = []
    checks = case.get("assertions") or {}
    order = final.get("order") or {}

    for key, expected in (checks.get("order") or {}).items():
        if key == "productSpecs":
            actual_specs = order.get("productSpecs") or {}
            for sk, sv in expected.items():
                if actual_specs.get(sk) != sv:
                    failures.append(f"order.productSpecs.{sk}: expected={sv!r}, actual={actual_specs.get(sk)!r}")
        elif key == "items":
            actual_items = order.get("items") or []
            for idx_str, item_exp in expected.items():
                idx = int(idx_str)
                if not (0 <= idx < len(actual_items)):
                    failures.append(f"order.items[{idx}] missing")
                    continue
                for ik, iv in item_exp.items():
                    if ik == "productSpecs":
                        for sk, sv in iv.items():
                            if (actual_items[idx].get("productSpecs") or {}).get(sk) != sv:
                                failures.append(f"items[{idx}].productSpecs.{sk} mismatch")
                    elif actual_items[idx].get(ik) != iv:
                        failures.append(f"items[{idx}].{ik}: expected={iv!r}, actual={actual_items[idx].get(ik)!r}")
        else:
            if order.get(key) != expected:
                failures.append(f"order.{key}: expected={expected!r}, actual={order.get(key)!r}")

    if checks.get("workflowStage") and final.get("workflowStage") != checks["workflowStage"]:
        failures.append(f"workflowStage: expected={checks['workflowStage']!r}, actual={final.get('workflowStage')!r}")

    for field, meta_exp in (checks.get("fieldMeta") or {}).items():
        actual_meta = (final.get("fieldMeta") or {}).get(field) or {}
        for mk, mv in meta_exp.items():
            if actual_meta.get(mk) != mv:
                failures.append(f"fieldMeta.{field}.{mk}: expected={mv!r}, actual={actual_meta.get(mk)!r}")

    trace_joined = "\n".join(final.get("toolTrace") or [])
    for snippet in checks.get("toolTraceContains") or []:
        if snippet not in trace_joined:
            failures.append(f"toolTrace missing {snippet!r}")

    reply_text = "\n".join(final.get("messages") or [])
    for snippet in checks.get("replyContains") or []:
        if snippet not in reply_text:
            failures.append(f"reply missing {snippet!r}")
    for forbidden in checks.get("replyNotContains") or []:
        if forbidden in reply_text:
            failures.append(f"reply unexpectedly contains {forbidden!r}")

    if checks.get("protocolMode") and planner.last_protocol != checks["protocolMode"]:
        failures.append(f"protocolMode: expected={checks['protocolMode']!r}, actual={planner.last_protocol!r}")

    tool_res = final.get("toolResult") if isinstance(final.get("toolResult"), dict) else {}
    if checks.get("toolResultType") and tool_res.get("type") != checks["toolResultType"]:
        failures.append(f"toolResult.type: expected={checks['toolResultType']!r}")

    if checks.get("toolResultReason"):
        reasons = {tool_res.get("reason")}
        for receipt in final.get("toolReceipts") or []:
            if isinstance(receipt, dict) and isinstance(receipt.get("result"), dict):
                reasons.add(receipt["result"].get("reason"))
        if checks["toolResultReason"] not in reasons:
            failures.append(f"toolResult.reason: expected={checks['toolResultReason']!r}, got={reasons!r}")

    if checks.get("requireNativeStaleMarker"):
        tool_msgs = [m for req in requests for m in (req.get("messages") or []) if m.get("role") == "tool"]
        if not any('"stale": true' in m.get("content", "") or '"stale":true' in m.get("content", "") for m in tool_msgs):
            failures.append("native role=tool message missing stale=true marker")

    if checks.get("requireTombstoneInPrompt"):
        user_msgs = [m for req in requests for m in (req.get("messages") or []) if m.get("role") == "user"]
        if not any("clearedOrRejectedFields" in m.get("content", "") for m in user_msgs):
            failures.append("user context envelope missing clearedOrRejectedFields")

    if checks.get("requireFinOpsTokens") and not (planner.last_metrics or {}).get("totalTokens"):
        failures.append("planner.last_metrics missing totalTokens")

    return failures


def run_replay(fixture_path: Path = DEFAULT_FIXTURE) -> dict[str, Any]:
    raw = json.loads(fixture_path.read_text(encoding="utf-8"))
    cases = raw.get("cases") if isinstance(raw, dict) else []
    results: list[dict[str, Any]] = []
    started = time.monotonic()

    for case in cases:
        name = str(case.get("name") or "unnamed")
        tapes = list(case.get("responses") or [])
        captured_requests: list[dict[str, Any]] = []

        def fake_urlopen(request: Any, timeout: int = 20) -> _VcrResponse:
            captured_requests.append(json.loads(request.data.decode("utf-8")))
            if not tapes:
                raise AssertionError(f"VCR tape exhausted for case {name}")
            item = tapes.pop(0)
            status = int(item.get("status", 200))
            if status >= 400:
                body_bytes = json.dumps(item.get("body") or {"error": "vcr_error"}).encode("utf-8")
                raise HTTPError(request.full_url, status, f"HTTP {status}", {}, BytesIO(body_bytes))
            return _VcrResponse(item.get("body") or {})

        planner = OpenAICompatiblePlanner("https://vcr.printops.example/v1", "", "vcr-replay-model")
        with tempfile.TemporaryDirectory(prefix="printops-vcr-") as tmpdir:
            agent = Agent(Memory(Path(tmpdir) / "vcr.sqlite3"), f"vcr-{name}", planner=None)
            _run_setup(agent, case.get("setup") or [])
            agent.planner = planner
            final: dict[str, Any] = {}
            with patch("llm_adapter.urllib.request.urlopen", side_effect=fake_urlopen):
                for turn in case.get("turns") or []:
                    final = agent.chat(str(turn.get("text", "")), turn.get("patch"), turn.get("itemIndex"))
            failures = _check_assertions(case, agent, final, captured_requests, planner)

        results.append({
            "name": name,
            "tag": case.get("tag", "vcr"),
            "passed": not failures,
            "failures": failures,
            "protocol": planner.last_protocol,
            "requests": len(captured_requests),
            "metrics": planner.last_metrics,
        })

    passed_count = sum(1 for item in results if item["passed"])
    return {
        "mode": "replay",
        "fixture": str(fixture_path),
        "total": len(results),
        "passed": passed_count,
        "failed": len(results) - passed_count,
        "passRate": round(passed_count / len(results) * 100, 1) if results else 0.0,
        "durationMs": round((time.monotonic() - started) * 1000, 2),
        "cases": results,
    }


def run_record(fixture_path: Path, output_path: Path) -> dict[str, Any]:
    planner = OpenAICompatiblePlanner.from_env()
    if not planner.enabled:
        raise RuntimeError("请先配置 PRINTOPS_LLM_URL 与 PRINTOPS_LLM_MODEL（可选 PRINTOPS_LLM_KEY）后再执行 --record")
    raw = json.loads(fixture_path.read_text(encoding="utf-8"))
    cases = raw.get("cases") if isinstance(raw, dict) else []
    recorded_cases: list[dict[str, Any]] = []
    real_urlopen = __import__("urllib.request").request.urlopen

    for case in cases:
        tapes: list[dict[str, Any]] = []

        def spy_urlopen(request: Any, timeout: int = 20):
            try:
                resp = real_urlopen(request, timeout=timeout)
                body = json.loads(resp.read().decode("utf-8"))
                tapes.append({"status": 200, "body": body})
                return _VcrResponse(body)
            except HTTPError as err:
                tapes.append({"status": err.code, "body": {"error": f"HTTP {err.code}"}})
                raise

        with tempfile.TemporaryDirectory(prefix="printops-vcr-rec-") as tmpdir:
            agent = Agent(Memory(Path(tmpdir) / "rec.sqlite3"), f"rec-{case['name']}", planner=None)
            _run_setup(agent, case.get("setup") or [])
            agent.planner = planner
            with patch("llm_adapter.urllib.request.urlopen", side_effect=spy_urlopen):
                for turn in case.get("turns") or []:
                    agent.chat(str(turn.get("text", "")), turn.get("patch"), turn.get("itemIndex"))
        recorded_cases.append({**case, "responses": tapes})

    output_data = {"version": "1.0", "recordedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "cases": recorded_cases}
    output_path.write_text(json.dumps(output_data, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"mode": "record", "output": str(output_path), "cases": len(recorded_cases)}


def main() -> int:
    stdio_utf8.configure()
    parser = argparse.ArgumentParser(description="PrintOps 真模型 VCR 录制与离线回放评测")
    parser.add_argument("--replay", action="store_true", help="离线回放 VCR 用例（默认）")
    parser.add_argument("--record", action="store_true", help="向环境变量配置的真实模型请求并录制新 VCR 磁带")
    parser.add_argument("--fixture", default=str(DEFAULT_FIXTURE), help="VCR 夹具 JSON 路径")
    parser.add_argument("--output", default="", help="--record 输出路径")
    parser.add_argument("--json", action="store_true", help="输出结构化 JSON 报告")
    args = parser.parse_args()

    fixture_path = Path(args.fixture)
    if args.record:
        out_path = Path(args.output) if args.output else fixture_path
        report = run_record(fixture_path, out_path)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0

    report = run_replay(fixture_path)
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f"PrintOps VCR 离线回放评测：{report['passed']}/{report['total']} 通过（{report['passRate']}%，耗时 {report['durationMs']}ms）")
        for item in report["cases"]:
            mark = "[PASS]" if item["passed"] else "[FAIL]"
            print(f"  {mark} {item['name']} ({item['tag']}) · protocol={item['protocol']} · req={item['requests']}")
            for err in item["failures"]:
                print(f"         - {err}")
    return 0 if report["failed"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
