# Better Kanban

An independent fork of [Kanban](https://github.com/mgmeyers/obsidian-kanban) by mgmeyers and contributors. Track nested tasks, customize checkbox states, and compare board and list progress.

## Previous releases

Version 2.0.56 adds two rounded completion badges to each list header: completed cards / all cards, and completed checkboxes / all card and nested-task checkboxes, each with a progress ring. Nested tasks at every depth use a shared Markdown-structure parser for counting and updates. Built-in mode masks task syntax before Markdown postprocessing and supplies Kanban-owned controls afterward, so external checkbox plugins cannot replace those controls; changing control modes rebuilds cached previews. See [nested task regression](docs/Development/2026-12-13-nested-progress.md).

Version 2.0.55 moves Kanban actions into a dedicated toolbar with the board icon and extension-free file name. It adds status segments beneath each list header, an optional rightmost archive column, and a built-in 6-column checkbox status grid shared by parent cards and nested tasks. Built-in control is the default; the external-plugin mode is mutually exclusive. List, card, view and checkbox menus now toggle and replace each other instead of stacking. See [the UI regression record](docs/Development/2026-12-13-kanban-ui.md).

Version 2.0.54 adds a dedicated **View archive** header button in Kanban. Eligible Markdown notes expose both **Open as kanban board** and **View archive** in the native `.view-actions` header container. Their context-menu entries use the `view-actions` section. Namespaced local SVG icons replace the unavailable built-in board icon for the ribbon, view tabs, and menu entries. Header actions track live property edits and are removed when the note is no longer eligible.

Version 2.0.53 adds an **Open as kanban board** command/menu for notes with `kanban-plugin: board`, including the single-item list form used by Properties. It recognizes live editor contents, saves edits before switching, and shares its YAML parser with board loading. The view menu now includes a searchable, read-only **View archive** entry with a card count. Search fills the pane width, list view defaults to full-width lanes, and table view adds keyboard-accessible sorting and scrolling. Card corners use a separate radius capped at 6px instead of inheriting mobile form-control rounding. See [view navigation and layout validation](docs/view-navigation.md).

This fork uses its own ID (`better-kanban`). It fixes nested checkbox targeting when another Markdown processor, such as Task Genius, inserts replacement controls, and fixes blank boards during fast loading or reopening the current file.

In **External plugins** checkbox-control mode, when **Checkbox Style Menu** is enabled, right-click a card checkbox or a nested task checkbox to choose from that plugin's enabled states. Kanban presents those choices through Obsidian's native menu and saves through its own board state; the editor plugin's private CodeMirror menu is not invoked. Its configured click cycle is also respected when enabled. **Multistate Checkboxes** continues to supply the visuals through the original `data-task` attributes. Both integrations are optional. Selecting a state changes its checkbox marker, matching the style menu's behavior; ordinary completion toggles still use the Tasks API when available.

To build, run `yarn install --frozen-lockfile`, `yarn typecheck`, and `yarn build`. To install manually, copy `main.js`, `manifest.json`, and `styles.css` into `<vault-config>/plugins/better-kanban/`. Disable the original Kanban before enabling Better Kanban because both register the same board view. To migrate, back up the old plugin folder, copy its `data.json` to the new folder and reassign plugin hotkeys. Existing board notes need no conversion. See [the regression checklist](docs/checkbox-regression.md) for validation and limitations.

---

Create markdown-backed Kanban boards in [Obsidian](https://obsidian.md/)

- [Bugs, Issues, & Feature Requests](https://github.com/SliverWind-GinNoKaze/obsidian-kanban/issues)

![Screen Shot 2021-09-16 at 12.58.22 PM.png](https://github.com/mgmeyers/obsidian-kanban/blob/main/docs/Assets/Screen%20Shot%202021-09-16%20at%2012.58.22%20PM.png)

![Screen Shot 2021-09-16 at 1.10.38 PM.png](https://github.com/mgmeyers/obsidian-kanban/blob/main/docs/Assets/Screen%20Shot%202021-09-16%20at%201.10.38%20PM.png)

## Documentation

Find the plugin documentation here: [Obsidian Kanban Plugin Documentation](https://publish.obsidian.md/kanban/)
