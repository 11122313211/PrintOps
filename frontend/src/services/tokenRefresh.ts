/**
 * Read the per-process access token injected by printops/web/server.py into `/`
 * without executing scripts or reloading the document.
 */
export async function fetchLocalAccessToken(signal?: AbortSignal): Promise<string> {
  const response = await fetch("/", {
    cache: "no-store",
    credentials: "same-origin",
    signal,
  });
  if (!response.ok) {
    throw new Error("暂时无法读取本地访问凭据，请确认服务已启动。");
  }
  const html = await response.text();
  const match = html.match(/window\.__PRINTOPS_TOKEN__\s*=\s*("(?:\\.|[^"\\])*")\s*;/);
  if (!match?.[1]) {
    throw new Error("本地服务未返回有效凭据，输入仍保留在当前页面。");
  }
  const token: unknown = JSON.parse(match[1]);
  if (typeof token !== "string" || !token) {
    throw new Error("本地访问凭据无效。");
  }
  window.__PRINTOPS_TOKEN__ = token;
  return token;
}
