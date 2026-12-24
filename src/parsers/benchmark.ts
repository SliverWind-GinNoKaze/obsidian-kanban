import type { KanbanSettings } from '../Settings';
import { type TaskGroup, commonStates } from '../helpers/taskStates';

// 文件中的中文分组名与界面语言无关。 / Keep Markdown headings independent of the UI locale.
const headings: Record<TaskGroup, string> = {
  notStarted: '未开始',
  planned: '已安排',
  inProgress: '进行中',
  completed: '已完成',
  followUp: '待跟进',
  review: '待复核',
  paused: '已暂停',
  abandoned: '已取消',
};
export const benchmarkLabels = commonStates.map((state) => headings[state.group]);
const aliases = new Map([
  ['未完成', '进行中'],
  ['需要重复', '待跟进'],
  ['已推迟', '已暂停'],
]);
type Rules = NonNullable<KanbanSettings['benchmark']>;
// 最初 JSON 保存的是旧序号。 / Migrate the original numeric JSON group order.
export function migrateBenchmark(rules: Rules) {
  const old = ['已完成', '未开始', '已安排', '进行中', '待跟进', '待复核', '已暂停', '已取消'];
  const migrated: Rules = {};
  for (const [symbol, rule] of Object.entries(rules)) {
    const group = benchmarkLabels.indexOf(old[rule.group]);
    if (group < 0) throw new Error('无法识别旧版状态分组 [' + symbol + ']');
    migrated[symbol] = { ...rule, group };
  }
  return migrated;
}
const start = '<!-- kanban:benchmark -->';
const end = '<!-- /kanban:benchmark -->';

// 保留配对的链接括号，只转义孤立括号和反斜杠。
// Preserve links and escape only unmatched brackets and literal backslashes.
function descriptionField(text: string) {
  const chars = Array.from(text);
  const opens: number[] = [];
  chars.forEach((char, i) => {
    if (char === '[') opens.push(i);
    if (char === ']' && opens.pop() === undefined) chars[i] = '\\]';
    if (char === '\\') chars[i] = '\\\\';
  });
  for (const i of opens) chars[i] = '\\[';
  return '\t[description:: ' + chars.join('') + ']';
}

const selectedHeading = '## 状态标注（仅统计已选状态）';

// 标注复选框使用标准语法，由段落边界隔离。 / Parse standard checkboxes separately from board cards.
export function benchmarkToMarkdown(rules: Rules = {}, onlySelected = false): string {
  if (!onlySelected && !Object.keys(rules).length) return '';
  const lines = ['', '', start, onlySelected ? selectedHeading : '## 状态标注'];
  benchmarkLabels.forEach((label, group) => {
    const rows = Object.entries(rules).filter(([, rule]) => rule.group === group);
    if (!rows.length) return;
    lines.push('', '### ' + label, '');
    for (const [symbol, rule] of rows) {
      lines.push('- [' + symbol + '] ' + rule.name);
      if (rule.description) {
        for (const line of rule.description.split(/\r?\n/)) lines.push(descriptionField(line));
      }
    }
  });
  return [...lines, '', end].join('\n');
}

function parseBenchmarkBlock(content: string, indent = '') {
  const rules: Rules = {};
  let onlySelected = false;
  let group = -1;
  let current: Rules[string] | undefined;
  let descriptions: string[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    // 只剥离区块自身的公共缩进，保留描述字段缩进。
    // Strip only the block's shared indent so description indentation survives.
    const line = indent && rawLine.startsWith(indent) ? rawLine.slice(indent.length) : rawLine;
    if (!line.trim() || line === '## 状态标注') continue;
    if (line.trimEnd() === selectedHeading) {
      onlySelected = true;
      continue;
    }
    if (line.startsWith('### ')) {
      const heading = line.slice(4).trim();
      group = benchmarkLabels.indexOf(aliases.get(heading) ?? heading);
      current = undefined;
      if (group >= 0) continue;
    }
    const row = /^- \[ (.) \](?: (.*))?$/u.exec(line) ?? /^- \[(.)\](?: (.*))?$/u.exec(line);
    if (row && group >= 0) {
      const symbol = row[1];
      if (rules[symbol]) throw new Error('状态标注重复 [' + symbol + ']');
      descriptions = [];
      current = rules[symbol] = { name: row[2] || '', description: '', group };
      continue;
    }
    if (current && (/^(?:\t| {4})/.test(line) || /^\[description::/i.test(line))) {
      const raw = line.replace(/^(?:\t| {4})/, '');
      const field = /^\[description:: ?(.*)\]\s*$/i.exec(raw);
      descriptions.push(field ? field[1].replace(/\\([\\[\]])/g, '$1') : raw);
      current.description = descriptions.join('\n');
      continue;
    }
    throw new Error('无法识别状态标注行 ' + line);
  }
  return { rules, onlySelected };
}

// 只解析独立成行的边界；兼容缩进与重复区块并一次清理，避免污染最后一张卡片。
// Parse standalone markers; tolerate indented or duplicated blocks and strip all of them at once.
export function readBenchmark(md: string): { body: string; rules?: Rules; onlySelected?: boolean } {
  const blocks: Array<{ start: number; end: number; content: string; indent: string }> = [];
  let open: { start: number; contentStart: number; indent: string } | null = null;
  const lines = md.match(/^.*$/gm) ?? [];
  let offset = 0;
  for (const line of lines) {
    const lineStart = offset;
    offset += line.length + 1;
    const marker = line.trim();
    if (marker === start) {
      if (open) throw new Error('状态标注区域边界不完整或重复');
      const indent = /^[ \t]*/.exec(line)?.[0] ?? '';
      open = { start: lineStart, contentStart: lineStart + line.length + 1, indent };
    } else if (marker === end) {
      if (!open) throw new Error('状态标注区域缺少开始标记');
      blocks.push({
        start: open.start,
        end: lineStart + line.length,
        content: md.slice(open.contentStart, lineStart),
        indent: open.indent,
      });
      open = null;
    }
  }
  if (open) throw new Error('状态标注区域边界不完整或重复');
  if (!blocks.length) return { body: md };
  const parsed = parseBenchmarkBlock(blocks[0].content, blocks[0].indent);
  for (const block of blocks.slice(1)) {
    const duplicate = parseBenchmarkBlock(block.content, block.indent);
    if (
      duplicate.onlySelected !== parsed.onlySelected ||
      JSON.stringify(duplicate.rules) !== JSON.stringify(parsed.rules)
    ) {
      throw new Error('状态标注区域重复且内容不一致');
    }
  }
  // 保留后续节点的原文偏移，并一次清空所有重复区块。 / Preserve offsets and blank every duplicate block.
  let body = md;
  for (const block of [...blocks].sort((a, b) => b.start - a.start)) {
    body =
      body.slice(0, block.start) +
      body.slice(block.start, block.end).replace(/[^\r\n]/g, ' ') +
      body.slice(block.end);
  }
  return { body, ...parsed };
}
