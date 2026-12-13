// Only live rooms use the network in the bundled iPhone game.
export const ios = import.meta.env?.MODE === 'ios'
export const raceHost = 'orbit-rally.vercel.app'

export function native(message: string) {
  const host = window as Window & {
    webkit?: { messageHandlers: { rally: { postMessage(value: string): void } } }
  }
  host.webkit?.messageHandlers.rally.postMessage(message)
}

declare global {
  interface Window {
    rallyPictures?: Record<string, string>
    rallySafeMode?: boolean
  }
}

export function picture(path: string) {
  return ios ? (window.rallyPictures?.[path] ?? path) : path
}
