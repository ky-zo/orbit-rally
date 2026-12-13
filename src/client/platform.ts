// The iPhone build serves the Vite bundle locally. Only live rooms use the network.
export const ios = import.meta.env?.MODE === 'ios'
export const raceHost = 'orbit-rally.vercel.app'

export function native(message: string) {
  const host = window as Window & {
    webkit?: { messageHandlers: { rally: { postMessage(value: string): void } } }
  }
  host.webkit?.messageHandlers.rally.postMessage(message)
}
