# TaskFlow V2 accessibility and usability checkpoint

Run the real local automated gate from the disposable sandbox:

`& .\v2\integration\run-local.ps1 -Accessibility`

The gate creates one confirmed fictional account and exercises real local sign-in, project and task creation/editing, whitespace validation, keyboard focus and skip link, selected filters, live save messages, privacy controls, recovery/invalid-link routes and 320/375/768/1280 CSS-pixel widths. It uses axe-core WCAG-tagged automated rules, reports rule counts and incomplete/manual-review counts, blocks foreign network origins and removes its exact fictional account. It never submits permanent account deletion through the UI; that has a separate verified gate.

## Manual acceptance checklist (not completed by the automated test)

- Windows keyboard-only: Tab/Shift+Tab, Enter/Space, date/selection controls, project/task edit/cancel, error correction, confirmation cancel, logout and recovery. Verify focus always visible and logically positioned. Check focus after task status moves and deletes.
- NVDA + Chromium (or another supported screen-reader/browser combination): headings and landmarks, input labels and error associations, pressed filters, live save/error announcements, privacy controls, and confirmation dialogs. Test with a real user using assistive technology when possible.
- Physical phone and tablet: portrait/landscape, touch, native date picker and zoom. Verify reflow at 200% and 400% browser zoom independently of CSS viewport testing; ensure no clipped text or hidden controls.
- Accessibility review: resolve automated violations and manually review incomplete rules; verify color contrast, text scaling, focus not obscured, touch targets, error identification and authentication usability.
- Synthetic usability scenario: create three client projects and five varied tasks; find today's and overdue work; change status; update deadline; export; sign out and re-enter. Record completion time, errors, confusing labels and user feedback. Compare against participants' actual workflow only with consent.
- Keep all pilot participation separate from automated smoke tests. No claim of WCAG conformance, real-user usability or market fit until independently validated.
