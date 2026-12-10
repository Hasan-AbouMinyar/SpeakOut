// Lets Node (with --experimental-strip-types) run src/lib/*.ts, whose imports have no extension (Vite style).
// Usage: node --experimental-strip-types --import ./scripts/data/ts-resolve.mjs scripts/data/<script>.ts
import { registerHooks } from 'node:module'

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx)
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx)
      throw e
    }
  },
})
