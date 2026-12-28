## Better Kanban 2.0.63

在列菜单的「不计进度」中勾选卡片。左侧可切换「全选」和「全不选」，右侧点击「确定」保存。关闭弹窗会放弃本次更改。

所有卡片均勾选时，整列显示为不计进度。旧版整列设置会自动应用到已有卡片，新卡片默认参与统计。本次还修正了完成率分母、父子任务块 ID 和部分空卡片的读写问题。

- Choose which cards to exclude from progress in the list menu under **不计进度**. Use **全选** or **全不选** on the left and **确定** on the right to save. Closing the dialog discards pending changes.
- A list is excluded when all its cards are excluded. Existing list exclusions carry over to the current cards. New cards count by default.
- Excluded cards and their nested tasks no longer inflate completion totals. List capacity still counts every card.
- Preserve card and nested task block IDs when saving. Fix repeated checkbox markers on empty cards and Setext headings, and handle empty list items.
