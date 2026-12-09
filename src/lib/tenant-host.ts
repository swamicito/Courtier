export function extractSubdomainSlug(host: string, rootDomain: string) {
  const normalizedHost = host.toLowerCase().split(":")[0];
  const normalizedRoot = rootDomain.toLowerCase().split(":")[0];
  if (!normalizedHost.endsWith(`.${normalizedRoot}`)) return null;
  const sub = normalizedHost.slice(0, -(normalizedRoot.length + 1));
  if (!sub || sub.includes(".") || sub === "www" || sub === "app") return null;
  return sub;
}
