// Lets the tests run the server's TypeScript files directly. The server code
// imports siblings as './x.js' (what Vercel's compiled output needs), so when
// a relative './x.js' is not on disk, fall back to './x.ts'.
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context)
    } catch (error) {
      if (error?.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && specifier.endsWith('.js')) {
        return nextResolve(`${specifier.slice(0, -3)}.ts`, context)
      }
      throw error
    }
  },
})
