export type TaskGroup = 'completed' | 'inProgress' | 'abandoned' | 'planned' | 'notStarted';

// 内置状态目录同时驱动菜单、复选框与进度条。 / One catalog drives the menu, checkbox and progress.
export const taskStates = [
  { symbol: ' ', label: 'To do', icon: 'square', group: 'notStarted' },
  { symbol: '/', label: 'In progress', icon: 'square-dashed', group: 'inProgress' },
  { symbol: 'x', label: 'Completed', icon: 'square-check', group: 'completed' },
  { symbol: '-', label: 'Cancelled', icon: 'square-x', group: 'abandoned' },
  { symbol: '>', label: 'Scheduled', icon: 'calendar', group: 'planned' },
  { symbol: '<', label: 'Rescheduled', icon: 'calendar-clock', group: 'planned' },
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
  { symbol: '~', label: 'Postponed', icon: 'pause', group: 'inProgress' },
  { symbol: '#', label: 'Blocked', icon: 'ban', group: 'inProgress' },
] as const;

export function getTaskState(symbol: string) {
  return (
    taskStates.find((state) => state.symbol === symbol) ??
    (symbol === 'X'
      ? taskStates[2]
      : { symbol, label: 'To do' as const, icon: 'square', group: 'notStarted' as const })
  );
}

export function getNextTaskState(symbol: string) {
  const cycle = [' ', '/', 'x', '-'];
  return cycle[(cycle.indexOf(symbol) + 1) % cycle.length];
}
