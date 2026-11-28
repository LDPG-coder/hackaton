import dns from "node:dns";
import net from "node:net";
import { ProviderError } from "./types";

export interface DnsRecord {
  address: string;
  family: number;
}

export type DnsLookupFn = (hostname: string) => Promise<DnsRecord[]>;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "169.254.169.254",
]);

const BLOCKED_HOSTNAME_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".localdomain",
  ".home.arpa",
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
}

function inCidr4(ipInt: number, baseInt: number, maskBits: number): boolean {
  const mask = maskBits === 0 ? 0 : (0xffffffff << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

const PRIVATE_IPV4_CIDRS: ReadonlyArray<readonly [number, number]> = [
  [0x00000000, 8],  // 0.0.0.0/8 ("this network")
  [0x0a000000, 8],  // 10.0.0.0/8 (RFC 1918)
  [0x64400000, 10], // 100.64.0.0/10 (CGNAT)
  [0x7f000000, 8],  // 127.0.0.0/8 (loopback)
  [0xa9fe0000, 16], // 169.254.0.0/16 (link-local / cloud metadata)
  [0xac100000, 12], // 172.16.0.0/12 (RFC 1918)
  [0xc0000000, 24], // 192.0.0.0/24 (IETF protocol assignments)
  [0xc0000200, 24], // 192.0.2.0/24 (TEST-NET-1)
  [0xc0a80000, 16], // 192.168.0.0/16 (RFC 1918)
  [0xc6120000, 15], // 198.18.0.0/15 (benchmarking)
  [0xc6336400, 24], // 198.51.100.0/24 (TEST-NET-2)
  [0xcb007100, 24], // 203.0.113.0/24 (TEST-NET-3)
  [0xe0000000, 4],  // 224.0.0.0/4 (multicast)
  [0xf0000000, 4],  // 240.0.0.0/4 (reserved / broadcast)
];

function isPrivateIpv4(ip: string): boolean {
  const ipInt = ipv4ToInt(ip);
  if (ipInt === null) return true;
  return PRIVATE_IPV4_CIDRS.some(([base, bits]) => inCidr4(ipInt, base, bits));
}

function isPrivateIpv6(rawIp: string): boolean {
  const ip = (rawIp.split("%")[0] ?? "").toLowerCase();
  if (ip === "::" || ip === "::1") return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (ip.startsWith("::ffff:")) {
    const tail = ip.slice(7);
    if (net.isIPv4(tail)) {
      return isPrivateIpv4(tail);
    }
    const hexPair = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexPair && hexPair[1] && hexPair[2]) {
      const hi = parseInt(hexPair[1], 16);
      const lo = parseInt(hexPair[2], 16);
      const mappedIpv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateIpv4(mappedIpv4);
    }
    return true;
  }

  // Unique local fc00::/7 (fc.. or fd..)
  if (ip.startsWith("fc") || ip.startsWith("fd")) return true;
  // Link-local fe80::/10 (fe80..febf)
  if (/^fe[89ab]/.test(ip)) return true;
  // Multicast ff00::/8
  if (ip.startsWith("ff")) return true;
  // IPv4-compatible ::/96
  if (ip.startsWith("::") && !ip.includes(":", 2)) return true;

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.replace(/^\[|\]$/g, "").trim();
  const family = net.isIP(normalized);
  if (family === 4) return isPrivateIpv4(normalized);
  if (family === 6) return isPrivateIpv6(normalized);
  return true;
}

function isObfuscatedIpHostname(hostname: string): boolean {
  // Single integer IP (e.g. 2130706433) or hex IP (0x7f000001) or octal dotted quads (0177.0.0.1)
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    return true;
  }
  const parts = hostname.split(".");
  if (parts.length <= 4 && parts.every((p) => /^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(p))) {
    if (parts.some((p) => /^0x/i.test(p) || (p.length > 1 && p.startsWith("0")))) {
      return true;
    }
  }
  return false;
}

/**
 * Validates that a URL uses http/https with no embedded credentials and does not target
 * localhost, internal hostnames, or private/reserved IP addresses.
 */
export function validatePublicHttpUrlSync(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ProviderError("VALIDATION_ERROR", `Invalid URL: "${rawUrl}"`, 400);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ProviderError(
      "SSRF_BLOCKED",
      `Blocked URL scheme "${parsed.protocol}"; only http: and https: are allowed`,
      400
    );
  }

  if (parsed.username || parsed.password) {
    throw new ProviderError(
      "VALIDATION_ERROR",
      "URLs with embedded userinfo credentials are not permitted",
      400
    );
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname) {
    throw new ProviderError("VALIDATION_ERROR", "URL hostname is required", 400);
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new ProviderError(
      "SSRF_BLOCKED",
      `Blocked internal or localhost target "${hostname}"`,
      400
    );
  }

  if (isObfuscatedIpHostname(hostname)) {
    throw new ProviderError(
      "SSRF_BLOCKED",
      `Blocked obfuscated IP hostname "${hostname}"`,
      400
    );
  }

  if (net.isIP(hostname) !== 0 && isPrivateOrReservedIp(hostname)) {
    throw new ProviderError(
      "SSRF_BLOCKED",
      `Blocked private or reserved IP address "${hostname}"`,
      400
    );
  }

  return parsed;
}

const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  const records = await dns.promises.lookup(hostname, { all: true });
  return records.map((r) => ({ address: r.address, family: r.family }));
};

/**
 * Full async SSRF defense: validates URL syntax/hostname and checks resolved DNS records
 * to prevent DNS-rebinding attacks into private/loopback networks.
 */
export async function assertSafePublicUrl(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup
): Promise<URL> {
  const parsed = validatePublicHttpUrlSync(rawUrl);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "");

  if (net.isIP(hostname) !== 0) {
    return parsed;
  }

  let records: DnsRecord[];
  try {
    records = await dnsLookup(hostname);
  } catch (err) {
    throw new ProviderError(
      "UPSTREAM_ERROR",
      `Could not resolve public DNS for "${hostname}"`,
      400,
      { cause: err }
    );
  }

  if (!records.length) {
    throw new ProviderError("UPSTREAM_ERROR", `No DNS records found for "${hostname}"`, 400);
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new ProviderError(
        "SSRF_BLOCKED",
        `Blocked hostname "${hostname}" resolving to private/reserved IP (${record.address})`,
        400
      );
    }
  }

  return parsed;
}
