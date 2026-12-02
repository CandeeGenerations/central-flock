/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Defined as true by vite.start.config.ts; undefined in the legacy build and tests (src/lib/server-fn.ts). */
  readonly TANSTACK_START?: boolean
}
