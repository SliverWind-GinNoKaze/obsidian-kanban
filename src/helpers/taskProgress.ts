import { fromMarkdown } from 'mdast-util-from-markdown';
import { visit } from 'unist-util-visit';

import type { Lane } from '../components/types';

export interface TaskMarker {
  start: number;
  end: number;
  symbol: string;
}

export function getTaskMarkers(markdown: string): TaskMarker[] {
  const tasks: TaskMarker[] = [];
  // 按 Markdown 结构遍历所有层级，代码块和转义示例不算任务。
  // Traverse every Markdown nesting level; fenced code and escaped examples are not tasks.
  visit(fromMarkdown(markdown), 'listItem', (node) => {
    const paragraph = node.children[0];
    const start = paragraph?.position?.start.offset;
    if (paragraph?.type !== 'paragraph' || start === undefined) return;
    const match = markdown.slice(start).match(/^\[([^\]\r\n])\](?=[\t \r\n]|$)/);
    if (match) tasks.push({ start, end: start + 3, symbol: match[1] });
  });
  return tasks;
}

export function setTaskMarker(markdown: string, index: number, symbol: string) {
  const task = getTaskMarkers(markdown)[index];
  if (!task) return markdown;
  return markdown.slice(0, task.start) + `[${symbol}]` + markdown.slice(task.end);
}

export function prepareTaskPreview(markdown: string, tasks = getTaskMarkers(markdown)) {
  let result = markdown;
  // 渲染前隐藏原生任务语法，使外部 Markdown 处理器没有可接管的控件。
  // Mask task syntax before rendering so external Markdown processors never receive task controls.
  for (let index = tasks.length - 1; index >= 0; index--) {
    const task = tasks[index];
    result =
      result.slice(0, task.start) +
      `<span class="kanban-plugin__task-slot" data-kanban-task-index="${index}"></span>` +
      result.slice(task.end);
  }
  return result;
}

export function getLaneCompletion(lane: Lane, isComplete: (symbol: string) => boolean) {
  let cardsDone = 0;
  let checkboxesDone = 0;
  let cardsTotal = 0;
  let checkboxesTotal = 0;
  for (const item of lane.children) {
    // 不计进度的卡片不参与完成度统计。 / Cards marked out of progress do not count toward completion.
    if (item.data.skipProgress) continue;
    cardsTotal++;
    checkboxesTotal++;
    if (isComplete(item.data.checkChar)) {
      cardsDone++;
      checkboxesDone++;
    }
    for (const task of getTaskMarkers(item.data.titleRaw)) {
      checkboxesTotal++;
      if (isComplete(task.symbol)) checkboxesDone++;
    }
  }
  return { cardsDone, cardsTotal, checkboxesDone, checkboxesTotal };
}
