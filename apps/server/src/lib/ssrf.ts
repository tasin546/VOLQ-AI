import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Readable } from 'node:stream';
import type { SsrfPolicy } from '../db/index.js';

export class SsrfValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfValidationError';
  }
}

export interface PinnedConnectionTarget {
  url: URL;
  pinnedIp: string | null;
  pinnedFamily: 4 | 6 | null;
}

function normalizeHost(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '').toLowerCase();
}

function ipToNumber(ip: string): number {
  const parts = ip.split('.').map(Number);
  return (
    (((parts[0] ?? 0) << 24) |
      ((parts[1] ?? 0) << 16) |
      ((parts[2] ?? 0) << 8) |
      (parts[3] ?? 0)) >>>
    0
  );
}

function isIpv4InCidr(ip: string, cidr: string): boolean {
  const [range, bitsStr] = cidr.split('/');
  if (!range || !net.isIPv4(ip) || !net.isIPv4(range)) return false;
  const bits = Number(bitsStr ?? 32);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipToNumber(ip) & mask) === (ipToNumber(range) & mask);
}

function isMetadataIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (net.isIPv4(lower)) {
    return (
      isIpv4InCidr(lower, '169.254.0.0/16') ||
      lower === '0.0.0.0'
    );
  }
  if (net.isIPv6(lower)) {
    return lower === '::' || lower.startsWith('fe80:');
  }
  return false;
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (net.isIPv4(lower)) {
    return (
      isIpv4InCidr(lower, '127.0.0.0/8') ||
      isIpv4InCidr(lower, '10.0.0.0/8') ||
      isIpv4InCidr(lower, '172.16.0.0/12') ||
      isIpv4InCidr(lower, '192.168.0.0/16') ||
      isIpv4InCidr(lower, '100.64.0.0/10') ||
      isIpv4InCidr(lower, '169.254.0.0/16') ||
      lower === '0.0.0.0'
    );
  }
  if (net.isIPv6(lower)) {
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
      return true;
    }
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped?.[1]) {
      return isPrivateOrLoopbackIp(mapped[1]);
    }
  }
  return false;
}

function matchesRule(host: string, resolvedIps: string[], ruleRaw: string): boolean {
  const rule = ruleRaw.trim().toLowerCase();
  if (!rule) return false;

  if (rule.includes('/')) {
    return resolvedIps.some((ip) => isIpv4InCidr(ip, rule));
  }
  if (rule.startsWith('*.')) {
    const suffix = rule.slice(1);
    return host.endsWith(suffix) && host.length > suffix.length;
  }
  return host === rule || resolvedIps.includes(rule);
}

export async function validateAndPinConnectionUrl(
  rawUrl: string,
  policy: SsrfPolicy,
  options: { skipDns?: boolean } = {}
): Promise<PinnedConnectionTarget> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new SsrfValidationError('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfValidationError('Only http:// and https:// connection URLs are allowed');
  }

  if (parsed.username || parsed.password) {
    throw new SsrfValidationError('Connection URL must not include embedded credentials');
  }

  const host = normalizeHost(parsed.hostname);
  if (!host) {
    throw new SsrfValidationError('Connection URL must include a hostname');
  }

  let resolvedIps: string[] = [];
  if (net.isIP(host)) {
    resolvedIps = [host];
  } else if (!options.skipDns) {
    try {
      const records = await dns.lookup(host, { all: true });
      resolvedIps = records.map((r) => r.address).filter((ip) => net.isIP(ip) !== 0);
    } catch {
      throw new SsrfValidationError(`DNS resolution failed for host "${host}"`);
    }
    if (resolvedIps.length === 0) {
      throw new SsrfValidationError(`DNS resolution returned no addresses for host "${host}"`);
    }
  }

  if (policy.denylist.some((rule) => matchesRule(host, resolvedIps, rule))) {
    throw new SsrfValidationError(`Host "${host}" is blocked by the SSRF denylist`);
  }

  const pinnedIp = resolvedIps[0] ?? null;
  const pinnedFamily: 4 | 6 | null = pinnedIp ? (net.isIPv6(pinnedIp) ? 6 : 4) : null;

  const isExplicitlyAllowed = policy.allowlist.some((rule) =>
    matchesRule(host, resolvedIps, rule)
  );
  if (isExplicitlyAllowed) {
    return { url: parsed, pinnedIp, pinnedFamily };
  }

  if (resolvedIps.some((ip) => isMetadataIp(ip))) {
    throw new SsrfValidationError('Link-local / cloud metadata addresses are blocked');
  }

  if (!policy.allowPrivateNetworks) {
    if (host === 'localhost' || host.endsWith('.localhost')) {
      throw new SsrfValidationError('Private/loopback hosts are blocked by SSRF policy');
    }
    if (resolvedIps.some((ip) => isPrivateOrLoopbackIp(ip))) {
      throw new SsrfValidationError('Private network IP addresses are blocked by SSRF policy');
    }
  }

  return { url: parsed, pinnedIp, pinnedFamily };
}

export async function validateConnectionUrl(
  rawUrl: string,
  policy: SsrfPolicy,
  options: { skipDns?: boolean } = {}
): Promise<URL> {
  const target = await validateAndPinConnectionUrl(rawUrl, policy, options);
  return target.url;
}

function toHeaderRecord(headers?: RequestInit['headers']): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  if (headers instanceof Headers) {
    headers.forEach((v, k) => {
      out[k] = v;
    });
    return out;
  }
  if (Array.isArray(headers)) {
    for (const [k, v] of headers) {
      out[k] = v;
    }
    return out;
  }
  for (const [k, v] of Object.entries(headers)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

/** Performs an HTTP/HTTPS request bound to the pre-validated IP with redirects disabled. */
export async function ssrfSafeFetch(
  rawUrl: string,
  policy: SsrfPolicy,
  init: RequestInit = {}
): Promise<Response> {
  const target = await validateAndPinConnectionUrl(rawUrl, policy);
  const { url, pinnedIp, pinnedFamily } = target;
  const isHttps = url.protocol === 'https:';
  const transport = isHttps ? https : http;
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = toHeaderRecord(init.headers);

  let bodyBuffer: Buffer | null = null;
  if (typeof init.body === 'string') {
    bodyBuffer = Buffer.from(init.body, 'utf8');
  } else if (init.body instanceof Uint8Array) {
    bodyBuffer = Buffer.from(init.body);
  } else if (init.body instanceof ArrayBuffer) {
    bodyBuffer = Buffer.from(init.body);
  } else if (init.body !== undefined && init.body !== null) {
    bodyBuffer = Buffer.from(String(init.body), 'utf8');
  }

  if (bodyBuffer && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-length')) {
    headers['Content-Length'] = String(bodyBuffer.byteLength);
  }

  return new Promise<Response>((resolve, reject) => {
    if (init.signal?.aborted) {
      reject(init.signal.reason instanceof Error ? init.signal.reason : new Error('Aborted'));
      return;
    }

    const requestOptions: http.RequestOptions = {
      protocol: url.protocol,
      hostname: url.hostname,
      port: url.port ? Number(url.port) : isHttps ? 443 : 80,
      path: `${url.pathname}${url.search}`,
      method,
      headers,
      lookup:
        pinnedIp && pinnedFamily
          ? (((_hostname, lookupOpts, cb) => {
              const callback = cb as unknown as (
                err: NodeJS.ErrnoException | null,
                address: string | Array<{ address: string; family: number }>,
                family?: number
              ) => void;
              if (lookupOpts && (lookupOpts as { all?: boolean }).all) {
                callback(null, [{ address: pinnedIp, family: pinnedFamily }]);
              } else {
                callback(null, pinnedIp, pinnedFamily);
              }
            }) as http.RequestOptions['lookup'])
          : undefined,
    };

    const req = transport.request(requestOptions, (res) => {
      const status = res.statusCode ?? 500;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.destroy();
        cleanupAbort();
        reject(new SsrfValidationError(`HTTP redirects (${status}) are blocked by SSRF policy`));
        return;
      }

      const webHeaders = new Headers();
      for (const [k, v] of Object.entries(res.headers)) {
        if (Array.isArray(v)) {
          for (const item of v) webHeaders.append(k, item);
        } else if (typeof v === 'string') {
          webHeaders.set(k, v);
        }
      }

      res.on('close', cleanupAbort);
      const hasBody = method !== 'HEAD' && status !== 204 && status !== 304 && status !== 205;
      const bodyStream = hasBody ? (Readable.toWeb(res) as ReadableStream<Uint8Array>) : null;
      resolve(
        new Response(bodyStream, {
          status,
          statusText: res.statusMessage ?? '',
          headers: webHeaders,
        })
      );
    });

    const onAbort = () => {
      req.destroy(init.signal?.reason instanceof Error ? init.signal.reason : new Error('Aborted'));
    };
    const cleanupAbort = () => {
      init.signal?.removeEventListener('abort', onAbort);
    };

    init.signal?.addEventListener('abort', onAbort, { once: true });
    req.on('error', (err) => {
      cleanupAbort();
      reject(err);
    });

    if (bodyBuffer) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}
