import { getRequestHeader, getRequestIP } from 'nuxt/server'
import { rateLimitKey, TRUSTED_IP_HEADER } from '../utils/client-ip'
import { defineServerPlugin, overrideRequestHeader } from '../utils/server-plugin'

// Le rate-limit de nuxt-security lit l'IP dans `ipHeader` sans repli ni normalisation. Le hook `request` s'exécute
// avant tout middleware : on y conserve l'IP complète du client (journal) et on remplace l'en-tête par la clé de
// rate-limit (IPv6 réduite à son /64), en se repliant sur l'adresse de la socket si le proxy n'a rien fourni.
export default defineServerPlugin((app) => {
  app.hooks.hook('request', (event) => {
    const ip = getRequestHeader(event, TRUSTED_IP_HEADER) || getRequestIP(event) || 'unknown'
    event.context.clientIp = ip
    overrideRequestHeader(event, TRUSTED_IP_HEADER, rateLimitKey(ip))
  })
})
