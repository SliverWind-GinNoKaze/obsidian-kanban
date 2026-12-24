import type { EditorView } from '@codemirror/view';
import { useState } from 'preact/hooks';

import { Icon } from '../Icon/Icon';

export function CardTools({ editor }: { editor: { current: EditorView } }) {
  const [panel, set] = useState('');
  function run(kind: string, left = '', right = left) {
    const cm = editor.current;
    if (!cm) return;
    const { doc, selection } = cm.state;
    const { from, to } = selection.main;
    if (kind === 'format') {
      const value = doc.sliceString(from, to);
      const wrapped =
        from >= left.length &&
        doc.sliceString(from - left.length, from) === left &&
        doc.sliceString(to, to + right.length) === right;
      const start = wrapped ? from - left.length : from + left.length;
      cm.dispatch({
        changes: wrapped
          ? [
              { from: start, to: from },
              { from: to, to: to + right.length },
            ]
          : { from, to, insert: left + value + right },
        selection: { anchor: start, head: start + value.length },
        scrollIntoView: true,
      });
    } else {
      const first = doc.lineAt(from).number,
        last = doc.lineAt(Math.max(from, to - 1)).number;
      const lines = Array.from({ length: last - first + 1 }, (_, i) => doc.line(first + i));
      const parsed = lines.map(
        (line) =>
          line.text.match(/^(\s*)((?:[-+*]|\d+[.)])\s+)?(\[[^\]]\]\s+)?/) ?? ['', '', '', '']
      );
      const remove = parsed.every((m) =>
        kind === 'task'
          ? !!m[3]
          : !m[3] && (kind === 'bullet' ? /^[-+*]/.test(m[2] || '') : /^\d/.test(m[2] || ''))
      );
      const changes = lines.map((line, i) => {
        const [prefix, indent, , task] = parsed[i];
        if (kind === 'in') return { from: line.from, insert: '\t' };
        if (kind === 'out')
          return {
            from: line.from,
            to: line.from + (indent.match(/^(\t| {1,4})/)?.[0].length || 0),
            insert: '',
          };
        const mark = remove
          ? ''
          : kind === 'task'
            ? '- ' + (task || '[ ] ')
            : kind === 'bullet'
              ? '- '
              : String(i + 1) + '. ';
        return { from: line.from + indent.length, to: line.from + prefix.length, insert: mark };
      });
      const update = cm.state.changes(changes);
      cm.dispatch({
        changes: update,
        selection: { anchor: update.mapPos(from, 1), head: update.mapPos(to, 1) },
        scrollIntoView: true,
      });
    }
    set('');
    cm.focus();
  }
  const tools: [string, string, () => void][] = [
    ['复选框', 'check-square', () => run('task')],
    ['无序列表', 'list', () => run('bullet')],
    ['有序列表', 'list-ordered', () => run('number')],
    ['列表层级', 'indent', () => set(panel === 'level' ? '' : 'level')],
    ['文本格式', 'type', () => set(panel === 'format' ? '' : 'format')],
    ['双链', 'link', () => run('format', '[[', ']]')],
  ];
  return (
    <div
      className="kb-tools"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
    >
      <div>
        {tools.map(([label, icon, action]) => (
          <button
            type="button"
            className="clickable-icon"
            key={label}
            aria-label={label}
            onClick={action}
          >
            <Icon name={icon} />
          </button>
        ))}
      </div>
      {panel === 'level' && (
        <div>
          <button onClick={() => run('out')}>减少缩进</button>
          <button onClick={() => run('in')}>增加缩进</button>
        </div>
      )}
      {panel === 'format' && (
        <div>
          <button onClick={() => run('format', '**')}>加粗</button>
          <button onClick={() => run('format', '*')}>斜体</button>
          <button onClick={() => run('format', '<u>', '</u>')}>下划线</button>
          <button onClick={() => run('format', '==')}>高亮</button>
          {Object.entries({
            red: '红',
            orange: '橙',
            yellow: '黄',
            green: '绿',
            blue: '蓝',
            purple: '紫',
          }).map(([color, name]) => (
            <button
              key={color}
              aria-label={name + '色高亮'}
              onClick={() =>
                run(
                  'format',
                  '<mark style="background-color:rgba(var(--color-' + color + '-rgb),0.32)">',
                  '</mark>'
                )
              }
            >
              <i style={{ background: 'var(--color-' + color + ')' }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
