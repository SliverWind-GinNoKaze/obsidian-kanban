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

// 只解析独立成行的边界，格式冲突时阻止回写，避免覆盖手工编辑。
// Require standalone markers and reject ambiguous edits before rewriting the board.
export function readBenchmark(md: string): { body: string; rules?: Rules; onlySelected?: boolean } {
  const open = /^<!-- kanban:benchmark -->[ \t]*\r?$/m.exec(md);
  if (!open) {
    if (/^<!-- \/kanban:benchmark -->[ \t]*\r?$/m.test(md))
      throw new Error('状态标注区域缺少开始标记');
    return { body: md };
  }
  const tail = md.slice(open.index + open[0].length);
  const close = /^<!-- \/kanban:benchmark -->[ \t]*\r?$/m.exec(tail);
  if (!close || tail.slice(close.index).includes('\n' + start))
    throw new Error('状态标注区域边界不完整或重复');
  const rules: Rules = {};
  let onlySelected = false;
  let group = -1;
  let current: Rules[string] | undefined;
  let descriptions: string[] = [];
  for (const line of tail.slice(0, close.index).split(/\r?\n/)) {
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
    if (current && /^(?:\t| {4})/.test(line)) {
      const raw = line.replace(/^(?:\t| {4})/, '');
      const field = /^\[description:: ?(.*)\]\s*$/i.exec(raw);
      descriptions.push(field ? field[1].replace(/\\([\\[\]])/g, '$1') : raw);
      current.description = descriptions.join('\n');
      continue;
    }
    throw new Error('无法识别状态标注行 ' + line);
  }
  // 保留后续节点的原文偏移。 / Preserve source offsets for subsequent nodes.
  const stop = md.length - tail.length + close.index + close[0].length;
  return {
    body:
      md.slice(0, open.index) +
      md.slice(open.index, stop).replace(/[^\r\n]/g, ' ') +
      md.slice(stop),
    rules,
    onlySelected,
  };
}
