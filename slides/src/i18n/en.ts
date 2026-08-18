// SPDX-License-Identifier: MIT
// [ws] debrand: English display overrides. Keys are upstream source strings
// verbatim; values are the de-branded text shown to English-locale users.
// Upstream has no 'en' catalog (English falls back to the key) — registering
// one lets us change what English users see without touching upstream keys.
// If upstream renames a source string, that entry silently stops applying
// (falls back to the upstream key) — catch it during rebase review.
import type { Catalog } from '../i18n'

export const en: Catalog = {
  "Copy a slide (⌘C with nothing selected) and paste it into another Bento deck.":
    "Copy a slide (⌘C with nothing selected) and paste it into another deck.",
  "Included in every Bento":
    "Included in every file",
  "Built for v{v} — {n} phrases still show in English. Updating Bento refreshes it.":
    "Built for v{v} — {n} phrases still show in English. Updating the app refreshes it.",
  "That language pack was built for a different Bento app.":
    "That language pack was built for a different app.",
  "This file is {mb} MB. Embedding makes the .bento.html large and slow to open and save. Embed anyway?":
    "This file is {mb} MB. Embedding makes the document large and slow to open and save. Embed anyway?",
  "This {kind} is {mb} MB. Embedding keeps it inside the .bento.html but makes the file large and slow to open and save.\n\nEmbed anyway? (Cancel, then paste a hosted URL in the panel to keep the deck small.)":
    "This {kind} is {mb} MB. Embedding keeps it inside the document but makes the file large and slow to open and save.\n\nEmbed anyway? (Cancel, then paste a hosted URL in the panel to keep the deck small.)",
  "{name} is an empty copy of Bento, not a saved deck. Open it on its own to start one.":
    "{name} is an empty copy, not a saved deck. Open it on its own to start one.",
  "{name} isn’t a Bento document.":
    "{name} isn’t a valid document.",
}
