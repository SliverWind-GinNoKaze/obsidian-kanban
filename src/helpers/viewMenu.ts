import { Menu } from 'obsidian';
import type { KanbanView } from 'src/KanbanView';

interface ActiveMenu {
  owner: KanbanView;
  trigger: HTMLElement;
  menu: Menu;
}

const activeMenus = new WeakMap<Document, ActiveMenu>();
const suppressedClicks = new WeakSet<MouseEvent>();

export function hideWindowMenu(doc: Document) {
  activeMenus.get(doc)?.menu.hide();
}

export function hideViewMenu(view: KanbanView) {
  const active = activeMenus.get(view.containerEl.ownerDocument);
  if (active?.owner === view) active.menu.hide();
}

export function toggleViewMenu(view: KanbanView, event: MouseEvent, createMenu: () => Menu) {
  const doc = view.containerEl.ownerDocument;
  const trigger = (event.currentTarget ?? event.target) as HTMLElement;
  const previous = activeMenus.get(doc);
  if (suppressedClicks.has(event)) return;
  if (previous) {
    previous.menu.hide();
    if (previous.trigger === trigger && event.type === 'click') return;
  }

  doc.dispatchEvent(new doc.defaultView.Event('kanban-menu-open'));
  // 每个窗口只保留一个看板菜单，按需创建，避免空闲组件预先注册菜单。
  // Keep one board menu per window and construct it on demand, never during idle rendering.
  const menu = createMenu();
  const active = { owner: view, trigger, menu };
  activeMenus.set(doc, active);
  trigger.setAttribute('aria-expanded', 'true');
  const onPointerDown = (pointer: PointerEvent) => {
    if (!trigger.contains(pointer.target as Node)) return;
    // 原生菜单可能在 click 前关闭，记住这次点击以免重新打开。
    // Native dismissal can precede click; suppress that click so the trigger stays closed.
    doc.addEventListener(
      'click',
      (click) => {
        if (trigger.contains(click.target as Node)) suppressedClicks.add(click);
      },
      { capture: true, once: true }
    );
    menu.hide();
  };
  doc.addEventListener('pointerdown', onPointerDown, true);
  menu.onHide(() => {
    doc.removeEventListener('pointerdown', onPointerDown, true);
    if (activeMenus.get(doc) === active) {
      activeMenus.delete(doc);
      trigger.setAttribute('aria-expanded', 'false');
    }
  });
  if (event.clientX === 0 && event.clientY === 0) {
    const rect = trigger.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom });
  } else {
    menu.showAtMouseEvent(event);
  }
}
