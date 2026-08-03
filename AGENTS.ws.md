# Workspace rules (fork-specific)

Rules for this fork only. `AGENTS.md` tracks upstream verbatim; everything
here is additive and survives rebases without conflicting with upstream edits.

1. **Our commits carry the `[ws]` prefix** in the subject line (e.g.
   `[ws] slides: integrate initBridge`). This fork rebases onto upstream
   regularly; the prefix keeps our changes identifiable in history.

2. **De-branding lives in exactly one commit.** Everything that hides
   upstream branding from end users (splash screen, toolbar wordmark,
   product-name strings, starter deck) goes into a single `[ws] debrand`
   commit. When a rebase onto upstream surfaces NEW branding — styles, copy,
   UI — that needs hiding, amend that same commit during the rebase. Never
   create a second de-branding commit and never fold the changes into
   unrelated ones: one patch, one place to resolve conflicts.
