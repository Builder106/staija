import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

interface VercelHeader {
  key: string
  value: string
}

interface VercelConfig {
  headers: Array<{ headers: VercelHeader[] }>
}

const config = JSON.parse(
  readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8'),
) as VercelConfig

function headerValue(key: string): string {
  const value = config.headers.flatMap((rule) => rule.headers).find((header) => header.key === key)?.value
  if (!value) throw new Error(`Missing ${key} header`)
  return value
}

function directiveSources(policy: string, directive: string): string[] {
  const parts = policy
    .split(';')
    .map((entry) => entry.trim().split(/\s+/))
    .find(([name]) => name === directive)
  return parts?.slice(1) ?? []
}

describe('OAuth security headers', () => {
  const contentSecurityPolicy = headerValue('Content-Security-Policy')

  it('preserves the Google Identity Services sources required by the popup flow', () => {
    expect(directiveSources(contentSecurityPolicy, 'script-src')).toContain(
      'https://accounts.google.com/gsi/client',
    )
    expect(directiveSources(contentSecurityPolicy, 'script-src')).toContain(
      'https://apis.google.com',
    )
    expect(directiveSources(contentSecurityPolicy, 'connect-src')).toContain(
      'https://accounts.google.com/gsi/',
    )
    expect(directiveSources(contentSecurityPolicy, 'frame-src')).toEqual(
      expect.arrayContaining([
        'https://accounts.google.com/gsi/',
        'https://staija.firebaseapp.com',
        'https://staija-staging.firebaseapp.com',
      ]),
    )
  })

  it('allows the Firebase Analytics and Performance Monitoring endpoints', () => {
    expect(directiveSources(contentSecurityPolicy, 'script-src')).toContain(
      'https://*.googletagmanager.com',
    )
    expect(directiveSources(contentSecurityPolicy, 'connect-src')).toEqual(
      expect.arrayContaining([
        'https://firebase.googleapis.com',
        'https://firebaseremoteconfig.googleapis.com',
        'https://firebaselogging.googleapis.com',
        'https://firebaselogging-pa.googleapis.com',
        'https://*.google-analytics.com',
      ]),
    )
  })

  it('allows the deployed production and staging callable origins', () => {
    expect(directiveSources(contentSecurityPolicy, 'connect-src')).toEqual(
      expect.arrayContaining([
        'https://africa-south1-staija.cloudfunctions.net',
        'https://africa-south1-staija-staging.cloudfunctions.net',
      ]),
    )
  })

  it('allows Firebase Storage for uploads and downloads', () => {
    expect(directiveSources(contentSecurityPolicy, 'connect-src')).toContain(
      'https://firebasestorage.googleapis.com',
    )
    expect(directiveSources(contentSecurityPolicy, 'img-src')).toContain(
      'https://firebasestorage.googleapis.com',
    )
  })

  it('restricts Trusted Types policy names only when sinks are enforced', () => {
    const restrictsNames = contentSecurityPolicy
      .split(';')
      .some((entry) => entry.trim().split(/\s+/)[0] === 'trusted-types')
    if (restrictsNames) {
      expect(directiveSources(contentSecurityPolicy, 'require-trusted-types-for')).toContain(
        "'script'",
      )
    }
  })

  it('keeps the opener relationship required for OAuth popups', () => {
    expect(headerValue('Cross-Origin-Opener-Policy')).toBe('same-origin-allow-popups')
  })

  it('allows sandboxed workbench Web Workers and Pyodide WebAssembly assets', () => {
    expect(directiveSources(contentSecurityPolicy, 'worker-src')).toEqual(
      expect.arrayContaining(["'self'", 'blob:']),
    )
    expect(directiveSources(contentSecurityPolicy, 'script-src')).toEqual(
      expect.arrayContaining(["'wasm-unsafe-eval'", 'https://cdn.jsdelivr.net']),
    )
    expect(directiveSources(contentSecurityPolicy, 'connect-src')).toContain(
      'https://cdn.jsdelivr.net',
    )
  })
})
