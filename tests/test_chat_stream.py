"""Socket-level tests for POST /api/chat/stream SSE endpoint and fallback paths."""

from __future__ import annotations

import http.client
import io
import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

import server
from agent import Memory
from llm_adapter import OpenAICompatiblePlanner


def _parse_sse_events(raw_bytes: bytes) -> list[tuple[str, dict]]:
    """Decode wire SSE frames into [(event_name, json_payload), ...]."""
    text = raw_bytes.decode("utf-8")
    events: list[tuple[str, dict]] = []
    for block in text.replace("\r\n", "\n").split("\n\n"):
        block = block.strip()
        if not block:
            continue
        event_name = "message"
        data_lines: list[str] = []
        for line in block.split("\n"):
            if not line or line.startswith(":"):
                continue
            if line.startswith("event:"):
                event_name = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if data_lines:
            events.append((event_name, json.loads("\n".join(data_lines))))
    return events


class _FakeHTTPResponse:
    """Minimal urllib response supporting both streaming SSE readline and read1."""

    def __init__(self, body: bytes, content_type: str = "application/json") -> None:
        self._buf = io.BytesIO(body)
        self.headers = {"Content-Type": content_type}

    def readline(self, limit: int = -1) -> bytes:
        return self._buf.readline(limit)

    def read1(self, size: int = -1) -> bytes:
        return self._buf.read(size)

    def read(self, size: int = -1) -> bytes:
        return self._buf.read(size)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False


class ChatStreamEndpointTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.previous_memory = server.MEMORY
        cls.previous_locks = server.SESSION_LOCKS
        cls.previous_planner = server.PLANNER
        server.MEMORY = Memory(Path(cls.tmp.name) / "stream.sqlite3")
        server.SESSION_LOCKS = {}
        server.PLANNER = OpenAICompatiblePlanner()
        cls.httpd = server.PrintOpsHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        server.MEMORY = cls.previous_memory
        server.SESSION_LOCKS = cls.previous_locks
        server.PLANNER = cls.previous_planner
        cls.tmp.cleanup()

    def tearDown(self):
        server.PLANNER = OpenAICompatiblePlanner()

    def raw_post(self, path: str, body: dict, *, token: str | None = "auto", origin: str | None = None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        headers = {"Content-Type": "application/json"}
        if token == "auto":
            headers["X-PrintOps-Token"] = server.ACCESS_TOKEN
        elif token is not None:
            headers["X-PrintOps-Token"] = token
        if origin is not None:
            headers["Origin"] = origin
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        try:
            conn.request("POST", path, body=payload, headers=headers)
            resp = conn.getresponse()
            raw = resp.read()
            return resp.status, dict(resp.getheaders()), raw
        finally:
            conn.close()

    def test_security_guard_rejects_missing_token_and_cross_origin(self):
        status, _, raw = self.raw_post("/api/chat/stream", {"text": "名片"}, token=None)
        self.assertEqual(status, 401)
        self.assertEqual(json.loads(raw)["code"], "UNAUTHORIZED")

        status, _, raw = self.raw_post(
            "/api/chat/stream", {"text": "名片"}, origin="https://evil.example"
        )
        self.assertEqual(status, 403)
        self.assertEqual(json.loads(raw)["code"], "FORBIDDEN_ORIGIN")

    def test_preflight_validation_returns_http_error_before_sse(self):
        # 1. Oversized text fails with 400 JSON
        status, headers, raw = self.raw_post(
            "/api/chat/stream", {"text": "印" * (server.MAX_CHAT_CHARS + 1)}
        )
        self.assertEqual(status, 400)
        self.assertIn("application/json", headers.get("Content-Type", ""))
        self.assertEqual(json.loads(raw)["code"], "MESSAGE_TOO_LONG")

        # 2. Stale expectedRevision fails with 409 JSON before opening SSE stream
        created_status, _, created_raw = self.raw_post("/api/session", {})
        self.assertEqual(created_status, 200)
        session = json.loads(created_raw)
        sid = session["sessionId"]

        status, headers, raw = self.raw_post(
            "/api/chat/stream",
            {"sessionId": sid, "text": "500张名片", "expectedRevision": 999},
        )
        self.assertEqual(status, 409)
        self.assertIn("application/json", headers.get("Content-Type", ""))
        self.assertEqual(json.loads(raw)["code"], "REVISION_CONFLICT")

        # 3. Archived session returns 409 JSON before SSE
        arc_status, _, _ = self.raw_post(
            f"/api/orders/{sid}/archive",
            {"archived": True, "expectedRevision": session["revision"]},
        )
        self.assertEqual(arc_status, 200)
        status, _, raw = self.raw_post(
            "/api/chat/stream", {"sessionId": sid, "text": "继续编辑"}
        )
        self.assertEqual(status, 409)
        self.assertEqual(json.loads(raw)["code"], "ORDER_ARCHIVED")

    def test_rule_mode_streams_stages_and_final_snapshot(self):
        status, headers, raw = self.raw_post(
            "/api/chat/stream", {"text": "我想印 500 张双面哑膜铜版纸名片，90x54mm"}
        )
        self.assertEqual(status, 200)
        self.assertTrue(headers.get("Content-Type", "").startswith("text/event-stream"))
        self.assertEqual(headers.get("Cache-Control"), "no-cache")

        events = _parse_sse_events(raw)
        names = [name for name, _ in events]
        self.assertIn("stage", names)
        self.assertEqual(names[-1], "final")
        final_payload = events[-1][1]
        self.assertEqual(final_payload["order"]["productType"], "名片")
        self.assertEqual(final_payload["order"]["quantity"], "500 张")
        self.assertGreaterEqual(final_payload["revision"], 1)

    def test_llm_sse_synthesis_streams_text_deltas_and_final(self):
        server.PLANNER = OpenAICompatiblePlanner(
            base_url="https://vcr.printops.example/v1",
            api_key="sk-test",
            model="gpt-stream-test",
        )
        server.PLANNER._capabilities_checked = True
        server.PLANNER._supports_native_tools = True
        server.PLANNER._supports_response_format = True

        turn1_tool = json.dumps({
            "choices": [{
                "message": {
                    "content": None,
                    "tool_calls": [{
                        "id": "call_val_1",
                        "type": "function",
                        "function": {"name": "validate_order", "arguments": "{}"},
                    }],
                }
            }],
            "usage": {"prompt_tokens": 120, "completion_tokens": 20, "total_tokens": 140},
        }, ensure_ascii=False).encode("utf-8")

        sse_chunks = (
            b'data: {"choices":[{"delta":{"content":"\xe5\xb7\xb2\xe4\xb8\xba\xe6\x82\xa8"}}]}\n\n'
            b'data: {"choices":[{"delta":{"content":"\xe6\xa0\xb8\xe5\xaf\xb9 500 \xe5\xbc\xa0\xe5\x90\x8d\xe7\x89\x87\xe8\xa7\x84\xe6\xa0\xbc\xe3\x80\x82"}}]}\n\n'
            b'data: {"choices":[],"usage":{"prompt_tokens":180,"completion_tokens":32,"total_tokens":212}}\n\n'
            b"data: [DONE]\n\n"
        )

        responses = [
            _FakeHTTPResponse(turn1_tool, "application/json"),
            _FakeHTTPResponse(sse_chunks, "text/event-stream; charset=utf-8"),
        ]

        with mock.patch("urllib.request.urlopen", side_effect=lambda req, timeout=None: responses.pop(0)):
            status, headers, raw = self.raw_post(
                "/api/chat/stream", {"text": "帮我看看 500 张名片缺什么参数"}
            )

        self.assertEqual(status, 200)
        self.assertTrue(headers.get("Content-Type", "").startswith("text/event-stream"))
        events = _parse_sse_events(raw)
        deltas = [payload["text"] for name, payload in events if name == "delta"]
        self.assertEqual(deltas, ["已为您", "核对 500 张名片规格。"])
        stages = [payload for name, payload in events if name == "stage"]
        self.assertTrue(any(item.get("tool") == "validate_order" for item in stages))
        self.assertEqual(events[-1][0], "final")
        final_payload = events[-1][1]
        self.assertIn("已为您核对 500 张名片规格", "\n".join(final_payload["messages"]))
        metrics_events = [e for e in final_payload["runTrace"] if e.get("status") == "metrics"]
        self.assertGreaterEqual(len(metrics_events), 2)

    def test_llm_sse_suppresses_raw_json_deltas_and_falls_back_on_json_upstream(self):
        server.PLANNER = OpenAICompatiblePlanner(
            base_url="https://vcr.printops.example/v1",
            api_key="sk-test",
            model="gpt-stream-test",
        )
        server.PLANNER._capabilities_checked = True
        server.PLANNER._supports_native_tools = False
        server.PLANNER._supports_response_format = False

        # Even if upstream opens text/event-stream for a JSON-envelope turn, raw braces must not leak as deltas.
        turn1_tool = json.dumps({
            "choices": [{"message": {"content": json.dumps({"reply": "", "patch": {}, "tool": {"name": "validate_order", "arguments": {}}}, ensure_ascii=False)}}],
        }, ensure_ascii=False).encode("utf-8")
        envelope_str = json.dumps({"reply": "规格已更新", "patch": {}, "tool": None}, ensure_ascii=False)
        json_envelope_sse = (
            f'data: {json.dumps({"choices": [{"delta": {"content": envelope_str}}]}, ensure_ascii=False)}\n\n'
            "data: [DONE]\n\n"
        ).encode("utf-8")
        json_fallback = json.dumps({
            "choices": [{"message": {"content": json.dumps({"reply": "非流式兜底完成。", "patch": {}, "tool": None}, ensure_ascii=False)}}],
        }, ensure_ascii=False).encode("utf-8")

        with mock.patch(
            "urllib.request.urlopen",
            side_effect=[
                _FakeHTTPResponse(turn1_tool, "application/json"),
                _FakeHTTPResponse(json_envelope_sse, "text/event-stream"),
                _FakeHTTPResponse(turn1_tool, "application/json"),
                _FakeHTTPResponse(json_fallback, "application/json"),
            ],
        ):
            status, _, raw1 = self.raw_post("/api/chat/stream", {"text": "帮我看看 500 张名片缺什么参数"})
            events1 = _parse_sse_events(raw1)
            self.assertEqual(status, 200)
            self.assertEqual([p for n, p in events1 if n == "delta"], [])
            self.assertEqual(events1[-1][0], "final")
            self.assertIn("规格已更新", "\n".join(events1[-1][1]["messages"]))

            status2, _, raw2 = self.raw_post("/api/chat/stream", {"text": "帮我看看 500 张名片缺什么参数"})
            events2 = _parse_sse_events(raw2)
            self.assertEqual(status2, 200)
            self.assertEqual(events2[-1][0], "final")
            self.assertIn("非流式兜底完成", "\n".join(events2[-1][1]["messages"]))


if __name__ == "__main__":
    unittest.main()
