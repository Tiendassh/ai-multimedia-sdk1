import net from 'node:net';

export interface UrlValidationResult {
  valid: boolean;
  reason?: string;
  normalizedUrl?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
  'metadata',
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('fe80:')) return true;
  if (normalized.startsWith('::ffff:')) {
    const v4Part = normalized.slice(7);
    if (net.isIPv4(v4Part)) return isPrivateIpv4(v4Part);
  }
  return false;
}

export function validateExternalUrl(
  rawUrl: string,
  options: { allowLoopbackFromEnv?: boolean } = {}
): UrlValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'URL inválida.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: 'Solo se permiten protocolos http o https.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'La URL no debe incluir credenciales incrustadas.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (!options.allowLoopbackFromEnv) {
    if (BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
      return { valid: false, reason: 'No se permiten direcciones locales, internas ni de metadatos.' };
    }

    const ipVersion = net.isIP(host);
    if (ipVersion === 4 && isPrivateIpv4(host)) {
      return { valid: false, reason: 'No se permiten direcciones IPv4 privadas o reservadas.' };
    }
    if (ipVersion === 6 && isPrivateIpv6(host)) {
      return { valid: false, reason: 'No se permiten direcciones IPv6 privadas o loopback.' };
    }
  } else {
    // Even for env-configured Ollama, block cloud metadata endpoint
    if (host === '169.254.169.254' || host === 'metadata.google.internal' || host === 'metadata') {
      return { valid: false, reason: 'Dirección de metadatos bloqueada.' };
    }
  }

  const normalized = parsed.toString().replace(/\/+$/, '');
  return { valid: true, normalizedUrl: normalized };
}

export function joinEndpointUrl(baseUrl: string, endpoint: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${cleanBase}${cleanEndpoint}`;
}
