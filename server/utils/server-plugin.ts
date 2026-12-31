import type { RequestEvent } from 'nuxt/server'

// `nuxt/server` n'expose ni `defineNitroPlugin` ni les hooks de cycle de vie, dont le module change avec la version majeure
// de Nitro (`nitropack/runtime` en v2, `nitro` en v3). Un plugin n'étant qu'une fonction, seul son type est décrit ici.

/** Événement brut du hook `request` : requête Node sous Nitro v2, `Request` web sous Nitro v3. */
export type RawRequestEvent = RequestEvent & {
  readonly node?: { req: { headers: Record<string, string | string[] | undefined> } }
}

export interface ServerApp {
  hooks: {
    hook(name: 'request', handler: (event: RawRequestEvent) => void): unknown
    hook(name: 'close', handler: () => Promise<void> | void): unknown
  }
}

export const defineServerPlugin = (plugin: (app: ServerApp) => void) => plugin

/** Remplace un en-tête de la requête entrante, lu ensuite par les middlewares, quel que soit le moteur. */
export const overrideRequestHeader = (event: RawRequestEvent, name: string, value: string) => {
  if (event.node) event.node.req.headers[name] = value
  if (typeof event.req?.headers?.set === 'function') event.req.headers.set(name, value)
}
