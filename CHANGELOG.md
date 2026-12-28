# Changelog

## 2.0.63

- Choose which cards to exclude from progress in the list menu under **不计进度**. Use **全选** or **全不选** on the left and **确定** on the right to save. Closing the dialog discards pending changes.
- A list is excluded when all its cards are excluded. Existing list exclusions carry over to the current cards. New cards count by default.
- Excluded cards and their nested tasks no longer inflate completion totals. List capacity still counts every card.
- Preserve card and nested task block IDs when saving. Fix repeated checkbox markers on empty cards and Setext headings, and handle empty list items.

## 2.0.62

- Add per-lane and per-card "不计进度" exclusions from progress bars, completion rings, lane statistics and full-board statistics.
- Add a statistics icon to the full-board statistics header and align its layout with the lane statistics header.
- Default the checkbox candidate menu to all built-in states; when statistics rules are configured, separate configured and unconfigured states with a horizontal divider.
- Strip duplicated or indented statistics-rule blocks before parsing so they can no longer pollute the last card.
- Resolve plugin review warnings: replace obsolete dependencies, add missing micromark dependencies, tighten typings, use Obsidian DOM and language helpers, and declare settings definitions.
