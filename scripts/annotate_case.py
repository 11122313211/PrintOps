"""真实脱敏订单用例的标注辅助工具（门槛 4）。

把一条（或多轮）脱敏订单原话——或本地 SQLite 会话中的用户对话轮次——转换成可
直接粘贴进 tests/eval_cases_real.json 的用例草稿：Agent 的字段提取结果只作为
"待核对建议"预填 expected，人工核对修改后才算标注。工具只打印到控制台，不读写
语料文件——真实语料的每一行都必须经过人工确认，否则评测就失去了证据效力。

系统默认值（source=system）与方案带入值（source=recommendation）不进入建议，
只保留用户显式输入（user）、规则识别（rule）与模型推断（model）来源的字段。

用法：
    # 方式一：手工传入脱敏后的单轮/多轮原话
    python scripts/annotate_case.py --name "真实-名片001" \
        --turn "帮客户做500张A4名片，250克铜版纸，双面，下周要" \
        [--turn "数量改成1200张"] [--tag 真实]

    # 方式二：只读提取本地 SQLite 会话并输出脱敏核对提醒
    python scripts/annotate_case.py --name "真实-名片001" \
        --from-sqlite data/agent.sqlite3 --session-id <session-id> [--tag 真实]

多产品订单会输出 items.N.<字段> 形式的路径。空字段不会出现在 expected 里。
"""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
import stdio_utf8

from agent import Agent, Memory  # noqa: E402
from order_model import LABELS  # noqa: E402

SUGGESTED_SOURCES = {"user", "rule", "model"}

# 轻量级 PII 线索模式：用于导出草稿前提醒人工脱敏，不替代人工复核。
PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("疑似手机号", re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")),
    ("疑似邮箱", re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")),
    ("疑似固话/长数字编号", re.compile(r"(?<!\d)(?:0\d{2,3}[-\s]?\d{7,8}|\d{12,})(?!\d)")),
    ("疑似联系/单位字段", re.compile(r"(?:联系人|收件人|微信号?|QQ号?|发票抬头|收货地址|寄到|送到)\s*[：:=]?\s*\S{2,}")),
)


def detect_pii_clues(turns: list[str]) -> list[dict[str, Any]]:
    """Return non-blocking PII reminders found in candidate user turns."""
    findings: list[dict[str, Any]] = []
    for index, text in enumerate(turns, 1):
        if not isinstance(text, str):
            continue
        for label, pattern in PII_PATTERNS:
            for match in pattern.finditer(text):
                snippet = match.group(0)
                masked = snippet[:3] + "***" + snippet[-2:] if len(snippet) > 6 else "***"
                findings.append({"turn": index, "kind": label, "sample": masked})
    return findings


def list_sessions_summary(sqlite_path: str | Path, limit: int = 20) -> list[dict[str, Any]]:
    """Read-only summary of recent local SQLite sessions to aid real-corpus selection."""
    path = Path(sqlite_path).resolve()
    if not path.is_file():
        raise FileNotFoundError(f"找不到 SQLite 文件：{path}")
    uri = path.as_uri() + "?mode=ro"
    connection = sqlite3.connect(uri, uri=True)
    connection.row_factory = sqlite3.Row
    try:
        tables = {
            row["name"]
            for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        if "orders" not in tables:
            return []
        rows = connection.execute(
            "SELECT order_id, session_id, status, revision, updated_at, order_json FROM orders "
            "ORDER BY updated_at DESC LIMIT ?",
            (max(1, min(100, int(limit))),),
        ).fetchall()
        summaries: list[dict[str, Any]] = []
        for row in rows:
            try:
                order = json.loads(row["order_json"])
            except (TypeError, ValueError, json.JSONDecodeError):
                order = {}
            user_turns = 0
            if "messages" in tables:
                cnt_row = connection.execute(
                    "SELECT COUNT(*) AS cnt FROM messages WHERE session_id = ? AND role = 'user'",
                    (row["session_id"],),
                ).fetchone()
                user_turns = int(cnt_row["cnt"]) if cnt_row else 0
            summaries.append({
                "sessionId": row["order_id"],
                "productType": (order.get("productType") or "") if isinstance(order, dict) else "",
                "status": row["status"],
                "revision": row["revision"],
                "userTurns": user_turns,
                "updatedAt": row["updated_at"],
            })
        return summaries
    finally:
        connection.close()


def load_session_turns(sqlite_path: str | Path, session_id: str) -> list[str]:
    """Read-only extraction of ordered user chat turns from a local PrintOps SQLite DB."""
    path = Path(sqlite_path).resolve()
    if not path.is_file():
        raise FileNotFoundError(f"找不到 SQLite 文件：{path}")
    uri = path.as_uri() + "?mode=ro"
    connection = sqlite3.connect(uri, uri=True)
    connection.row_factory = sqlite3.Row
    try:
        tables = {
            row["name"]
            for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        turns: list[str] = []
        if "messages" in tables:
            rows = connection.execute(
                "SELECT content FROM messages WHERE session_id = ? AND role = 'user' ORDER BY sequence ASC",
                (session_id,),
            ).fetchall()
            turns = [str(row["content"]).strip() for row in rows if str(row["content"] or "").strip()]
        if not turns and "sessions" in tables:
            row = connection.execute("SELECT state FROM sessions WHERE id = ?", (session_id,)).fetchone()
            if row and row["state"]:
                state = json.loads(row["state"])
                for msg in (state.get("messages") or []) if isinstance(state, dict) else []:
                    if isinstance(msg, dict) and msg.get("role") == "user":
                        text = str(msg.get("text") or msg.get("content") or "").strip()
                        if text:
                            turns.append(text)
    finally:
        connection.close()
    if not turns:
        raise ValueError(f"会话 {session_id!r} 中未找到用户对话轮次")
    return turns


def _order_fields(order: dict, prefix: str, meta_prefix: str) -> list[tuple[str, str, str]]:
    """Flatten an order into (eval-path, suggested-value, provenance-key) triples."""
    pairs: list[tuple[str, str, str]] = []
    for key in LABELS:
        if key == "productType":
            continue
        value = order.get(key)
        if isinstance(value, str) and value.strip():
            pairs.append((f"{prefix}{key}", value.strip(), f"{meta_prefix}{key}"))
    for name, value in (order.get("dimensions") or {}).items():
        if isinstance(value, str) and value.strip():
            pairs.append((f"{prefix}dimensions.{name}", value.strip(),
                          f"{meta_prefix}dimensions.{name}"))
    for name, value in (order.get("productSpecs") or {}).items():
        if isinstance(value, str) and value.strip():
            pairs.append((f"{prefix}productSpecs.{name}", value.strip(),
                          f"{meta_prefix}productSpecs.{name}"))
    return pairs


def build_case_draft(name: str, turns: list[str], tag: str = "真实",
                     agent_factory: type[Agent] = Agent) -> dict:
    """Run the deterministic agent over the turns and return a case draft.

    The ``expected`` values are *suggestions* from field extraction — every
    value must be human-reviewed before the case counts as a real annotation.
    """
    with tempfile.TemporaryDirectory(prefix="printops-annotate-") as directory:
        agent = agent_factory(Memory(Path(directory) / "agent.sqlite3"))
        final: dict = {}
        for text in turns:
            final = agent.chat(text)
    field_meta = agent.state.get("fieldMeta") or {}

    def suggested(meta_key: str) -> bool:
        meta = field_meta.get(meta_key)
        return bool(meta) and meta.get("source") in SUGGESTED_SOURCES

    order = final.get("order") or {}
    expected: dict[str, str] = {}
    items = order.get("items")
    if isinstance(items, list) and items:
        for index, item in enumerate(items):
            item_id = item.get("itemId") or f"item-{index + 1}"
            for path, value, meta_key in _order_fields(item, f"items.{index}.", f"items.{item_id}."):
                if suggested(meta_key):
                    expected[path] = value
    else:
        for path, value, meta_key in _order_fields(order, "", ""):
            if suggested(meta_key):
                expected[path] = value
    product = order.get("productType") or "、".join(
        str(item.get("productType")) for item in (items or []) if item.get("productType"))
    if product:
        expected["productType"] = product
    return {"name": name, "tag": tag,
            "turns": [{"text": text} for text in turns],
            "expected": expected}


def main() -> int:
    stdio_utf8.configure()
    parser = argparse.ArgumentParser(description="生成真实脱敏用例草稿（expected 为待人工核对的建议值）")
    parser.add_argument("--name", help="用例唯一名称，例如 真实-名片001")
    parser.add_argument("--tag", default="真实", help="分组标签，默认 真实")
    parser.add_argument("--turn", action="append", dest="turns",
                        help="一轮用户原话；多轮对话重复本参数（按顺序）")
    parser.add_argument("--from-sqlite", dest="from_sqlite",
                        help="以只读方式从本地 SQLite 数据库读取指定会话的用户轮次")
    parser.add_argument("--session-id", dest="session_id",
                        help="配合 --from-sqlite 使用的会话 ID")
    parser.add_argument("--list-sessions", action="store_true",
                        help="只读列出 --from-sqlite 中最近的本地会话摘要，方便筛选待脱敏会话")
    args = parser.parse_args()

    if args.list_sessions:
        db_path = args.from_sqlite or "data/agent.sqlite3"
        sessions = list_sessions_summary(db_path)
        print(f"== 本地只读会话列表（{db_path}，共 {len(sessions)} 条）==")
        for entry in sessions:
            print(f"  {entry['sessionId']} | {entry['productType'] or '未定品类'} | "
                  f"轮次 {entry['userTurns']} | r{entry['revision']} | {entry['updatedAt']}")
        return 0

    if not args.name:
        parser.error("生成用例草稿时必须提供 --name")

    if args.from_sqlite:
        if not args.session_id:
            parser.error("使用 --from-sqlite 时必须同时指定 --session-id")
        if args.turns:
            parser.error("--turn 与 --from-sqlite 不能同时使用")
        turns = load_session_turns(args.from_sqlite, args.session_id)
    elif args.turns:
        turns = list(args.turns)
    else:
        parser.error("必须提供至少一个 --turn，或指定 --from-sqlite 与 --session-id")

    pii_clues = detect_pii_clues(turns)
    if pii_clues:
        print("!! 脱敏提醒：以下轮次检测到疑似个人/商业敏感线索，粘贴进语料前请务必手工清除 !!")
        for item in pii_clues:
            print(f"  - 第 {item['turn']} 轮 [{item['kind']}]: {item['sample']}")
        print("")

    draft = build_case_draft(args.name, turns, args.tag)
    print("== 字段对照（均为 Agent 提取的建议值，逐项核对后再保留；未提及的字段请删除）==")
    for path, value in draft["expected"].items():
        print(f"  {path} = {value}")
    if any(path.startswith("items.") for path in draft["expected"]):
        print("\n提示：多产品订单仅预填有逐项来源记录（items.* provenance）的字段；"
              "其余字段请按原话人工补全 items.0.<字段> 路径。")
    print("\n== 核对后粘贴进 tests/eval_cases_real.json 的 cases 数组 ==")
    print(json.dumps(draft, ensure_ascii=False, indent=2))
    print("\n注意：本工具不读写语料文件；未核对或未脱敏的值不要留在语料里。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
