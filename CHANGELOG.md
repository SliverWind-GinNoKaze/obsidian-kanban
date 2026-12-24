# Changelog

## 2.0.62

- Add per-lane and per-card "不计进度" exclusions from progress bars, completion rings, lane statistics and full-board statistics.
- Add a statistics icon to the full-board statistics header and align its layout with the lane statistics header.
- Default the checkbox candidate menu to all built-in states; when statistics rules are configured, separate configured and unconfigured states with a horizontal divider.
- Strip duplicated or indented statistics-rule blocks before parsing so they can no longer pollute the last card.
- Resolve plugin review warnings: replace obsolete dependencies, add missing micromark dependencies, tighten typings, use Obsidian DOM and language helpers, and declare settings definitions.
