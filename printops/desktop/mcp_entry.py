"""Console executable entry point for PrintOps-MCP.exe (Python stdlib only)."""

from __future__ import annotations

import sys

from printops.mcp import server as mcp_server
from printops.runtime import paths, stdio_utf8


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if "--version" in args:
        stdio_utf8.configure()
        print(f"PrintOps-MCP {paths.read_version()}")
        return 0
    return mcp_server.main(args)


if __name__ == "__main__":
    raise SystemExit(main())
