import { App, Modal } from 'obsidian';

import { c } from '../helpers';
import type { Lane } from '../types';

export class SkipProgressModal extends Modal {
  constructor(
    app: App,
    private lane: Lane,
    private onConfirm: (changes: Map<string, boolean>) => void
  ) {
    super(app);
  }

  onOpen() {
    const { contentEl, lane } = this;
    this.titleEl.setText(lane.data.title ? `不计进度 · ${lane.data.title}` : '不计进度');
    contentEl.addClass(c('skip-progress'));
    contentEl.createDiv({ text: '勾选的卡片及其子任务将不计入进度和统计。' });

    const list = contentEl.createDiv({ cls: c('skip-progress-list') });
    const inputs = lane.children.map(({ data }, index) => {
      const row = list.createEl('label');
      const input = row.createEl('input', { type: 'checkbox' });
      input.checked = !!data.skipProgress;
      const title = data.titleRaw.trim().split('\n', 1)[0] || `未命名卡片 ${index + 1}`;
      row.createSpan({ text: title, attr: { title: data.titleRaw } });
      return input;
    });

    const footer = contentEl.createDiv({ cls: c('skip-progress-actions') });
    const toggle = footer.createEl('button');
    const count = footer.createSpan({ attr: { 'aria-live': 'polite' } });
    const confirm = footer.createEl('button', { text: '确定', cls: 'mod-cta' });

    function refresh() {
      const selected = inputs.filter((input) => input.checked).length;
      toggle.setText(selected === inputs.length ? '全不选' : '全选');
      count.setText(`已选 ${selected}/${inputs.length}`);
    }

    list.addEventListener('change', refresh);
    toggle.onclick = () => {
      const selectAll = inputs.some((input) => !input.checked);
      for (const input of inputs) input.checked = selectAll;
      refresh();
    };
    confirm.onclick = () => {
      const changes = new Map<string, boolean>();
      inputs.forEach((input, index) => {
        const item = lane.children[index];
        if (input.checked !== !!item.data.skipProgress) changes.set(item.id, input.checked);
      });
      if (changes.size) this.onConfirm(changes);
      this.close();
    };
    refresh();
  }

  onClose() {
    this.contentEl.empty();
  }
}
