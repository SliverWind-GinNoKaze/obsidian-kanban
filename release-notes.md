# Kanban 2.0.57

- Open board statistics in the first column and expand individual lists to see their own counts. The eye button reveals zero-count states, which are hidden by default. This preference applies to the current board.
- Pick from eight common checkbox states in two rows. Use board rules to name, describe and group other markers, restrict totals to selected states, or limit the built-in picker to configured markers.
- Use the compact toolbar on narrow panes and the two-column board settings on wider screens. The card editor includes shortcuts for checkboxes, lists, formatting and links.
- Improve drag stability, nested task progress and preview cleanup.

## Markdown compatibility

Custom rules are stored as Markdown checkbox lines under the status heading, with optional tab-indented Dataview description fields. Kanban excludes these lines from board counts. External task queries, including Dataview file.tasks, may count the rule lines. Existing Markdown rules and older JSON groups are read on load.

Tested in an isolated Obsidian 1.16.2 desktop vault. Physical mobile devices were not tested.
