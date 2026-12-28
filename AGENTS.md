# x32gram accessibility development contract

Apply [Community-Access/accessibility-agents](https://github.com/Community-Access/accessibility-agents) before every user-facing change. Start with accessibility-lead; select ARIA, keyboard, headings, forms, contrast, modals, live-region, mobile/reflow, and other specialists as relevant. For a full audit use web-accessibility-wizard. Use the upstream guidance at a known revision (initial review: a538edc9edfb98cdd8bae96d6b79542874b478f7). If unavailable, use the checks in ACCESSIBILITY.md, report the evidence gap, and never claim a scan was run.

Minimum product requirement: keyboard and screen-reader operation must be at least as usable as the equivalent Telegram Web K a11y=1 workflow. Do not replace useful native semantics with custom ARIA or globally capture arrows. Preserve single-message Up/Down navigation, backward pagination without focus loss, input/IME behavior, action dialog focus return, and filename extensions. All new controls require an accessible name, state where applicable, and keyboard/touch access. Announce asynchronous changes politely; don't read all chat updates on every render. Avoid reduced-feature accessibility-only screens.

For changes run npm test and npm run build; exercise the offline demo, input errors, action and confirmation dialogs, and keyboard navigation. Use the local axe-core harness (npm run audit:prepare; serve dist and open accessibility-audit.html), WCAG 2.2 AA and an actual screen reader. Never treat automated test results as full accessibility conformance. Do not run live scans on private chat data or upload login material. Preserve static deployment, and omit all credentials and hosted IDs from public source. Record findings and test limitations in ACCESSIBILITY.md.

## Product design gates

Preserve usability, accessibility, cross-browser compatibility, static deployment, and performance. Keep security patches current. Prefer native controls and explicit capability detection; don't introduce a hosted backend or unbounded history/media processing. Test baseline keyboard and screen-reader-oriented workflows after optional features change, including narrow layouts and at least two engines when available; say which environments were not tested.

## Settings portability

Register every new user preference in `src/portable-settings.mjs` and bind it in the shared portable settings controller. Both local and Saved Messages backups must use the same versioned format; new harmless settings and nested additions must be optional on import and never reset missing values. Keep explicit security/permission/account/session opt-ins out of backups and document exclusions. Add round-trip and older-file compatibility tests for every new preference; do not dump localStorage or Telegram account data.
