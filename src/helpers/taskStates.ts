export type TaskGroup =
  | 'completed'
  | 'inProgress'
  | 'abandoned'
  | 'planned'
  | 'notStarted'
  | 'followUp'
  | 'paused'
  | 'review';

// 内置状态目录同时驱动菜单、复选框与进度条。 / One catalog drives the menu, checkbox and progress.
export const commonStates = [
  { symbol: ' ', label: 'Not started', icon: 'square', group: 'notStarted' },
  { symbol: '>', label: 'Scheduled', icon: 'square-arrow-right', group: 'planned' },
  { symbol: '/', label: 'In progress', icon: 'square-dashed', group: 'inProgress' },
  { symbol: 'x', label: 'Completed', icon: 'square-check', group: 'completed' },
  { symbol: 'r', label: 'Follow up', icon: 'repeat', group: 'followUp' },
  { symbol: 'v', label: 'Pending review', icon: 'clipboard-list', group: 'review' },
  { symbol: '~', label: 'Paused', icon: 'pause', group: 'paused' },
  { symbol: '-', label: 'Cancelled', icon: 'square-x', group: 'abandoned' },
] as const;

// 进度条固定从完成到未开始，保留标注的分组索引。 / Keep stored group indices independent of bar order.
const barOrder: TaskGroup[] = [
  'completed', 'review', 'followUp', 'inProgress', 'planned', 'paused', 'abandoned', 'notStarted',
];
export const progressSegments = commonStates
  .map(({ group, label }, index) => ({ key: group, label, index }))
  .sort((a, b) => barOrder.indexOf(a.key) - barOrder.indexOf(b.key));

export const taskStates = [
  ...commonStates,
  { symbol: '<', label: 'Rescheduled', icon: 'square-arrow-left', group: 'planned' },
  { symbol: '?', label: 'Question', icon: 'circle-help', group: 'notStarted' },
  { symbol: '!', label: 'Important', icon: 'circle-alert', group: 'notStarted' },
  { symbol: '*', label: 'Star', icon: 'star', group: 'inProgress' },
  { symbol: '"', label: 'Quote', icon: 'quote', group: 'notStarted' },
  { symbol: 'l', label: 'Location', icon: 'map-pin', group: 'notStarted' },
  { symbol: 'b', label: 'Bookmark', icon: 'bookmark', group: 'notStarted' },
  { symbol: 'i', label: 'Information', icon: 'info', group: 'notStarted' },
  { symbol: 'S', label: 'Savings', icon: 'dollar-sign', group: 'notStarted' },
  { symbol: 'I', label: 'Idea', icon: 'lightbulb', group: 'notStarted' },
  { symbol: 'p', label: 'Pros', icon: 'thumbs-up', group: 'notStarted' },
  { symbol: 'c', label: 'Cons', icon: 'thumbs-down', group: 'notStarted' },
  { symbol: 'f', label: 'Fire', icon: 'flame', group: 'notStarted' },
  { symbol: 'k', label: 'Key', icon: 'key', group: 'notStarted' },
  { symbol: 'w', label: 'Win', icon: 'trophy', group: 'notStarted' },
  { symbol: 'u', label: 'Up', icon: 'arrow-up', group: 'notStarted' },
  { symbol: 'd', label: 'Down', icon: 'arrow-down', group: 'notStarted' },
  { symbol: '#', label: 'Blocked', icon: 'ban', group: 'paused' },
] as const;

export function getTaskState(symbol: string) {
  return (
    taskStates.find((state) => state.symbol === (symbol === 'X' ? 'x' : symbol)) ?? {
      symbol,
      label: 'Not started' as const,
      icon: 'square',
      group: 'notStarted' as const,
    }
  );
}

export function getNextTaskState(symbol: string) {
  const cycle = [' ', '/', 'x', '-'];
  return cycle[(cycle.indexOf(symbol) + 1) % cycle.length];
}
