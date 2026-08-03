// =============================================================================
// ws-bento-sdk — penpal bridge interface for bento/slides
//
// Quick start (parent window / main project):
//
//   import { connect, WindowMessenger, type RemoteProxy } from 'penpal'
//   import type { BentoChildMethods, BentoParentMethods, BentoDoc } from 'ws-bento-sdk'
//
//   const connection = connect<BentoChildMethods>({
//     messenger: new WindowMessenger({
//       remoteWindow: iframe.contentWindow!,
//       allowedOrigins: ['https://slides.example.com'],
//     }),
//     methods: {
//       onDocChange: async (doc) => { await saveDeck(doc) },
//     } satisfies BentoParentMethods,
//   })
//   const bento: RemoteProxy<BentoChildMethods> = await connection.promise
//   await bento.loadDoc(myDoc)
// =============================================================================

// Re-export all public model types from slides so this package is the single
// import point for consumers — types stay in sync automatically.
export type {
  TransitionKind,
  ShapeKind,
  LineEnding,
  ShadowSpec,
  GradientFill,
  ElementBase,
  TextElement,
  ShapeElement,
  ConnectorEnd,
  ImageElement,
  SvgElement,
  ChartElement,
  TableCell,
  TableRow,
  TableStyle,
  TableElement,
  MediaElement,
  SlideElement,
  Comment,
  Slide,
  BentoDoc,
} from './model.gen.js'

// ---------------------------------------------------------------------------
// Bridge interface
// ---------------------------------------------------------------------------

import type { BentoDoc } from './model.gen.js'

/**
 * Methods bento exposes to the parent window via penpal.
 *
 * Property-function syntax (not method shorthand) so that these interfaces
 * satisfy penpal's `T extends Methods` constraint without any `as` casts:
 *   connect<BentoChildMethods>({ ... })  // ← works out of the box
 */
export type BentoChildMethods = {
  /**
   * Replace the current document. Returns false (and changes nothing) if the
   * doc fails internal validation. The change is undoable in the editor.
   */
  loadDoc: (doc: BentoDoc) => boolean

  /** Return the current document as a plain object. */
  getDoc: () => BentoDoc

  /** Undo the last edit. */
  undo: () => void

  /** Redo the last undone edit. */
  redo: () => void

  /** Navigate to a slide by 0-based index. */
  goToSlide: (index: number) => void

  /** Return the current slide index (0-based). */
  getCurrentSlide: () => number
}

/**
 * Methods the parent window may optionally expose to bento.
 * Provide these in the connect() call to receive live doc-change pushes.
 */
export type BentoParentMethods = {
  /**
   * Called by bento when the document changes (debounced 500ms).
   * Not triggered when the change was initiated by loadDoc itself.
   */
  onDocChange: (doc: BentoDoc) => void
}

export { initBridge, type BentoStoreAdapter } from './bridge.js'
