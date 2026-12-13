# Nested progress and checkbox ownership — 2.0.56

## Behavior

- Two header badges: completed cards / total cards, then completed checkboxes / total checkboxes. The second includes card markers and every nested list task. Each badge has a native progress ring, a pill background, and a 3px row gap. Empty lists display 0/0. WIP limits retain their warning and capacity tooltip.
- A shared Markdown AST traversal counts and locates task markers at any nesting depth. Fenced code, inline examples and escaped markers are excluded. Source updates replace only the selected marker; sibling tasks, formatting and block/inline IDs remain intact.
- In built-in mode, task markers are replaced by owned placeholder slots before the Obsidian Markdown pipeline runs. Kanban installs its own checkbox controls afterward, without the classes and attributes targeted by external checkbox replacement plugins. This prevents control takeover at its input rather than repairing foreign replacements afterward.
- External mode keeps the existing optional integration. A control-mode change invalidates cached previews, so switching back to built-in removes external controls.

## Verification

- Focused parser checks passed for arbitrary nesting, blockquotes, excluded code and escapes, source-preserving updates, combined counts and empty lists.
- TypeScript, ESLint and production build passed.
- Isolated Obsidian 1.15.1 tested with Task Genius 10.1.3, Checkbox Style Menu 1.4.1 and Multistate Checkboxes 1.1.0 enabled together. A two-card fixture with four nested tasks rendered four owned nested controls and zero foreign task controls in built-in mode. Initial badges were 1/2 and 3/6.
- Third-level completion changed the second badge to 4/6; a nested grid selection changed it to 5/6. Native ring values matched, and the radius was 999px.
- External mode restored four visible third-party controls and honored the external cycle. Returning to built-in removed replacements and used the internal cycle. Saved source preserved the deep task, ID and fenced example.
- The real vault was checked only for effective plugin configuration: it already used built-in mode with no local override, confirming a rendering isolation problem rather than an incorrect setting. No note content was required for diagnosis.
- Physical mobile devices remain untested.

## Deployment

Deployed 2.0.56 with matching artifact SHA-256 hashes. Existing plugin settings and BPM enable state were preserved, and the original open Kanban view was restored. The previous plugin directory was backed up before replacement.
