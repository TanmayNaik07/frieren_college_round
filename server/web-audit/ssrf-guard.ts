import { URL } from 'node:url'
import dns from 'node:dns/promises'

export class SSRFError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SSRFError'
  }
}

/**
 * Checks whether an IPv4 numeric representation falls into a private/reserved CIDR.
 */
function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => parseInt(p, 10))
  if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
    return false
  }

  const [b0, b1] = parts

  // 0.0.0.0/8
  if (b0 === 0) return true
  // 10.0.0.0/8
  if (b0 === 10) return true
  // 127.0.0.0/8 (Loopback)
  if (b0 === 127) return true
  // 169.254.0.0/16 (Link-local / Cloud metadata: 169.254.169.254)
  if (b0 === 169 && b1 === 254) return true
  // 172.16.0.0/12 (172.16.0.0 - 172.31.255.255)
  if (b0 === 172 && b1 >= 16 && b1 <= 31) return true
  // 192.168.0.0/16
  if (b0 === 192 && b1 === 168) return true
  // 100.64.0.0/10 (Carrier-grade NAT)
  if (b0 === 100 && b1 >= 64 && b1 <= 127) return true
  // 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 (Test nets)
  if (b0 === 192 && b1 === 0 && parts[2] === 2) return true
  if (b0 === 198 && b1 === 51 && parts[2] === 100) return true
  if (b0 === 203 && b1 === 0 && parts[2] === 113) return true
  // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved)
  if (b0 >= 224) return true

  return false
}

/**
 * Checks whether an IPv6 address is private/loopback/link-local/metadata.
 */
function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase().trim()
  if (normalized === '::1' || normalized === '::') return true

  // IPv4-mapped IPv6: ::ffff:192.0.2.128
  if (normalized.startsWith('::ffff:')) {
    const v4 = normalized.slice('::ffff:'.length)
    if (v4.includes('.')) {
      return isPrivateIPv4(v4)
    }
  }

  // Unique local addresses fc00::/7 (fc00... or fd00...)
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true

  // Link-local unicast fe80::/10
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true
  }

  return false
}

export function isBlockedHostOrIP(hostname: string): boolean {
  const host = hostname.toLowerCase()

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === 'local' ||
    host.endsWith('.local') ||
    host === 'internal' ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return true
  }

  // Direct IP checks
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) {
    return isPrivateIPv4(host)
  }

  if (host.includes(':')) {
    return isPrivateIPv6(host)
  }

  return false
}

/**
 * Validates a target URL against SSRF rules.
 * Throws SSRFError if invalid.
 */
export async function validateUrlForSSRF(urlString: string): Promise<URL> {
  let parsed: URL
  try {
    parsed = new URL(urlString)
  } catch {
    throw new SSRFError(`Invalid URL string: "${urlString}"`)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SSRFError(`Forbidden protocol: "${parsed.protocol}". Only HTTP and HTTPS are allowed.`)
  }

  if (isBlockedHostOrIP(parsed.hostname)) {
    throw new SSRFError(`Target hostname or IP "${parsed.hostname}" is blocked (private/internal/metadata address).`)
  }

  // Resolve hostname DNS to check underlying IP addresses
  try {
    const lookup = await dns.lookup(parsed.hostname, { all: true })
    for (const record of lookup) {
      if (record.family === 4 && isPrivateIPv4(record.address)) {
        throw new SSRFError(`Hostname "${parsed.hostname}" resolved to private IPv4 address "${record.address}".`)
      }
      if (record.family === 6 && isPrivateIPv6(record.address)) {
        throw new SSRFError(`Hostname "${parsed.hostname}" resolved to private IPv6 address "${record.address}".`)
      }
    }
  } catch (err) {
    if (err instanceof SSRFError) throw err
    // If DNS resolution fails, throw as invalid destination
    throw new SSRFError(`DNS lookup failed for hostname "${parsed.hostname}": ${err instanceof Error ? err.message : String(err)}`)
  }

  return parsed
}

export async function isSafeWebUrl(urlString: string): Promise<boolean> {
  try {
    await validateUrlForSSRF(urlString)
    return true
  } catch {
    return false
  }
}

export interface SafeFetchOptions {
  timeoutMs?: number
  maxRedirects?: number
  maxSizeBytes?: number
  allowedContentTypes?: string[]
}

/**
 * Safely fetches a URL guarding against SSRF, redirects to forbidden IPs,
 * response size bombs, and timeouts.
 */
export async function safeFetchUrl(
  urlString: string,
  options: SafeFetchOptions = {}
): Promise<{ text: string; contentType: string }> {
  const timeoutMs = options.timeoutMs ?? 10000
  const maxRedirects = options.maxRedirects ?? 3
  const maxSizeBytes = options.maxSizeBytes ?? 2 * 1024 * 1024 // 2MB
  const allowedContentTypes = options.allowedContentTypes ?? ['text/html', 'text/plain', 'application/xhtml+xml', 'application/json']

  let currentUrl = urlString
  let redirectCount = 0

  while (redirectCount <= maxRedirects) {
    await validateUrlForSSRF(currentUrl)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const response = await fetch(currentUrl, {
        signal: controller.signal,
        redirect: 'manual', // handle redirects manually to re-validate destination URL
        headers: {
          'User-Agent': 'SecondOpinionAuditor/1.0 (+https://example.org/bot)',
          'Accept': 'text/html,text/plain;q=0.9',
        },
      })
      clearTimeout(timer)

      // Handle Redirects
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location')
        if (!location) {
          throw new SSRFError(`Redirect status ${response.status} missing Location header.`)
        }
        currentUrl = new URL(location, currentUrl).toString()
        redirectCount++
        continue
      }

      if (!response.ok) {
        throw new Error(`HTTP request failed with status ${response.status} ${response.statusText}`)
      }

      const contentTypeHeader = response.headers.get('content-type') || ''
      const mime = contentTypeHeader.split(';')[0].trim().toLowerCase()
      if (allowedContentTypes.length > 0 && !allowedContentTypes.some((allowed) => mime.includes(allowed))) {
        throw new SSRFError(`Disallowed content-type: "${contentTypeHeader}".`)
      }

      // Read response with size cap
      const reader = response.body?.getReader()
      if (!reader) {
        const text = await response.text()
        if (text.length > maxSizeBytes) {
          return { text: text.slice(0, maxSizeBytes), contentType: mime }
        }
        return { text, contentType: mime }
      }

      const chunks: Uint8Array[] = []
      let totalBytes = 0

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          totalBytes += value.length
          if (totalBytes > maxSizeBytes) {
            chunks.push(value.subarray(0, value.length - (totalBytes - maxSizeBytes)))
            break
          }
          chunks.push(value)
        }
      }

      const combined = new Uint8Array(Math.min(totalBytes, maxSizeBytes))
      let offset = 0
      for (const chunk of chunks) {
        combined.set(chunk, offset)
        offset += chunk.length
      }

      const decoder = new TextDecoder('utf-8', { fatal: false, ignoreBOM: true })
      const text = decoder.decode(combined)
      return { text, contentType: mime }
    } catch (err) {
      clearTimeout(timer)
      if (err instanceof SSRFError) throw err
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Request timed out after ${timeoutMs}ms`)
      }
      throw err
    }
  }

  throw new SSRFError(`Exceeded maximum redirect limit of ${maxRedirects}`)
}
