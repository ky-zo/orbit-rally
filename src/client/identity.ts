import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'

// Scope each fingerprint to this game on this origin. Mix in fresh randomness
// so two devices with matching settings do not share a driver. Cache the digest
// once so updates or changes to a screen do not silently split a record.
const storageKey = 'orbit-rally.driver.v1'
let cached: string | undefined

export function driverKey() {
  if (cached) return cached
  try {
    const value = localStorage.getItem(storageKey)
    if (value && /^[a-f0-9]{64}$/.test(value)) return (cached = value)
  } catch {}
  const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
  const values = [salt, location.origin, navigator.language, navigator.hardwareConcurrency, screen.colorDepth]
  cached = bytesToHex(sha256(utf8ToBytes(JSON.stringify(values))))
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
