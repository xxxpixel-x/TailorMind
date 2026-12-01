export class ClientEndpointError extends Error {}

export function clientApiKey(config?: { apiKey?: unknown }): string {
  return typeof config?.apiKey === "string" ? config.apiKey.trim() : "";
}

// 只检查 URL 规范化后的主机名和 IP 字面量，不解析 DNS，无法防止 DNS 重绑定。
function isRestrictedHost(hostname: string): boolean {
  const host = hostname.replace(/\.+$/, "");
  if (host === "localhost" || host.endsWith(".localhost")) return true;

  if (host.startsWith("[")) {
    const address = host.slice(1, -1);
    const prefix = Number.parseInt(address.split(":")[0], 16);
    return address === "::" || address === "::1" ||
      (prefix >= 0xfc00 && prefix <= 0xfdff) || (prefix >= 0xfe80 && prefix <= 0xfebf) ||
      /^::ffff:[a-f0-9]+:[a-f0-9]+$/.test(address);
  }

  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
  const [first, second] = host.split(".").map(Number);
  return first === 0 || first === 10 || first === 127 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) || (first === 169 && second === 254) ||
    (first === 100 && second >= 64 && second <= 127);
}

export function parseClientEndpoint(raw: unknown): URL {
  let url: URL;
  try {
    url = new URL(typeof raw === "string" ? raw.trim() : "");
  } catch {
    throw new ClientEndpointError("接口地址格式有误。");
  }
  const allowLocal = process.env.NODE_ENV !== "production" || process.env.LIANGYI_ALLOW_LOCAL_ENDPOINT === "1";
  const allowed = url.protocol === "https:"
    ? !isRestrictedHost(url.hostname)
    : url.protocol === "http:" && allowLocal && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!allowed || url.username || url.password || url.search || url.hash) {
    throw new ClientEndpointError("请填写 HTTPS 接口地址，本机模型也可使用本地 HTTP 地址。");
  }
  url.pathname = url.pathname.replace(/\/+$/, "");
  return url;
}

export function endpointPath(base: URL, suffix: string): URL {
  const url = new URL(base.href);
  url.pathname = url.pathname.replace(/\/+$/, "") + "/" + suffix.replace(/^\/+/, "");
  return url;
}
