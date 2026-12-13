import { bytesToHex } from '@noble/hashes/utils.js'

// Reuse existing leaderboard keys and create random IDs for new browsers.
const storageKey = 'orbit-rally.driver.v1'
let cached: string | undefined

export function driverKey() {
  if (cached) return cached
  try {
    const value = localStorage.getItem(storageKey)
    if (value && /^[a-f0-9]{64}$/.test(value)) return (cached = value)
  } catch {}
  cached = bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
  try {
    localStorage.setItem(storageKey, cached)
  } catch {}
  return cached
}

export function forgetDriver() {
  cached = undefined
  try {
    localStorage.removeItem(storageKey)
  } catch {}
}
