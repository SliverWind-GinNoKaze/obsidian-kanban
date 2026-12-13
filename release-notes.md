# 2.0.56

- Replace the list count with two stacked pill badges and rings: completed cards / cards, and completed checkboxes / all card and nested-task checkboxes.
- Count and update tasks at arbitrary Markdown nesting depths, preserving surrounding text and IDs while excluding fenced and escaped examples.
- Isolate built-in nested checkboxes from external Markdown replacement processors, and rebuild previews when switching control modes.

Validation: TypeScript, ESLint, production build, focused parser regression, and Obsidian 1.15.1 with Task Genius, Checkbox Style Menu and Multistate Checkboxes enabled together. Physical mobile devices remain untested.
