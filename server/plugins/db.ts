import { closeDb } from '../db/client'
import { defineServerPlugin } from '../utils/server-plugin'

export default defineServerPlugin((app) => {
  app.hooks.hook('close', closeDb)
})
