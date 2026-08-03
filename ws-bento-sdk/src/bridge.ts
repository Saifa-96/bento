import { connect, WindowMessenger, type Methods } from 'penpal'
import type { BentoDoc } from './model.gen.js'
import type { BentoChildMethods, BentoParentMethods } from './index.js'

const ONCHANGE_DEBOUNCE_MS = 500

type ChildMethods = BentoChildMethods & Methods
type ParentMethods = BentoParentMethods & Methods

/**
 * Minimal store interface required by the bridge.
 * slides' Store satisfies this without any modification.
 */
export interface BentoStoreAdapter {
  readonly doc: BentoDoc
  readonly currentIndex: number
  undo(): void
  redo(): void
  goTo(index: number): void
  on(event: string, fn: () => void): () => void
  replaceDoc(next: BentoDoc): void
}

declare global {
  interface Window {
    bento?: { loadDoc: (json: string) => boolean }
    __BENTO_CONFIG__?: { parentOrigin?: string }
  }
}

/**
 * Initialise the penpal bridge. Call once after the store is ready.
 * Exposes editor operations to the parent window and pushes doc changes
 * back via onDocChange (when the parent provides it).
 */
export function initBridge(store: BentoStoreAdapter): void {
  // Running outside an iframe — skip silently so dev mode works normally.
  if (window.parent === window) return

  const messenger = new WindowMessenger({
    remoteWindow: window.parent,
    allowedOrigins: resolveAllowedOrigins(),
  })

  const connection = connect<ParentMethods>({
    messenger,
    methods: buildChildMethods(store),
  })

  void connection.promise.then((parent) => {
    if (typeof parent.onDocChange !== 'function') return
    attachOnChange(store, parent.onDocChange.bind(parent))
  })
}

// --- internal helpers -------------------------------------------------------

function resolveAllowedOrigins(): (string | RegExp)[] {
  const parentOrigin = window.__BENTO_CONFIG__?.parentOrigin
  if (typeof parentOrigin === 'string') return [parentOrigin]
  // Fall back to '*' so the build works without config; operators should
  // always inject __BENTO_CONFIG__.parentOrigin in production.
  return ['*']
}

function buildChildMethods(store: BentoStoreAdapter): ChildMethods {
  return {
    loadDoc(doc: BentoDoc): boolean {
      // window.bento.loadDoc expects a JSON string internally.
      return window.bento?.loadDoc(JSON.stringify(doc)) ?? false
    },

    getDoc(): BentoDoc {
      return store.doc
    },

    undo(): void {
      store.undo()
    },

    redo(): void {
      store.redo()
    },

    goToSlide(index: number): void {
      store.goTo(index)
    },

    getCurrentSlide(): number {
      return store.currentIndex
    },
  }
}

function attachOnChange(
  store: BentoStoreAdapter,
  notify: (doc: BentoDoc) => void,
): void {
  let timer: ReturnType<typeof setTimeout> | null = null
  // Flag set while loadDoc is in progress to suppress the echo back to parent.
  let suppressNext = false

  // Patch replaceDoc to set the suppress flag before it emits 'doc'.
  const originalReplaceDoc = store.replaceDoc.bind(store)
  store.replaceDoc = function (...args) {
    suppressNext = true
    originalReplaceDoc(...args)
  }

  store.on('doc', () => {
    if (suppressNext) {
      suppressNext = false
      return
    }
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      // Pass a deep clone so the parent snapshot is isolated from further edits.
      notify(JSON.parse(JSON.stringify(store.doc)) as BentoDoc)
    }, ONCHANGE_DEBOUNCE_MS)
  })
}
