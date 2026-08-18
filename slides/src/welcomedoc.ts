// SPDX-License-Identifier: MIT
// [ws] debrand: welcome doc shown when no doc is embedded — replaces the
// branded upstream starter deck with one blank slide plus a centered hint.
import { newDoc, defaultText, type BentoDoc } from './model'

/**
 * Blank starter doc: one slide, one centered edit-hint text.
 */
export function welcomeDoc(): BentoDoc {
  const doc = newDoc()
  doc.slides[0].elements.push(defaultText({ color: '#9AA5B1' }))
  return doc
}
