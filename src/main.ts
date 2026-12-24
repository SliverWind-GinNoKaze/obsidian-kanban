import type { EditorConstructor } from './components/Editor/MarkdownEditor';
import { around } from 'monkey-around';
import {
  App,
  Command,
  MarkdownView,
  Notice,
  Platform,
  Plugin,
  TFile,
  TFolder,
  ViewState,
  WorkspaceLeaf,
  debounce,
} from 'obsidian';
import { render, unmountComponentAtNode, useEffect, useState } from 'preact/compat';

import { createApp } from './DragDropApp';
import { KanbanView, kanbanIcon, kanbanViewType } from './KanbanView';
import { KanbanSettings, KanbanSettingsTab } from './Settings';
import { StateManager } from './StateManager';
import { DateSuggest, TimeSuggest } from './components/Editor/suggest';
import { getParentWindow } from './dnd/util/getWindow';
import { getKanbanFormat, hasFrontmatterKey, hasFrontmatterKeyRaw } from './helpers';
import { archiveViewIcon, registerKanbanIcons } from './icons';
import { t } from './lang/helpers';
import { basicFrontmatter, frontmatterKey } from './parsers/common';

declare module 'obsidian' {
  interface WorkspaceLeaf { id: string; }
  interface MetadataCache {
    on(name: 'dataview:metadata-change', callback: (type: string, file: TFile) => void): import('obsidian').EventRef;
    on(name: 'dataview:api-ready', callback: () => void): import('obsidian').EventRef;
  }
}
interface WindowRegistry {
  viewMap: Map<string, KanbanView>;
  viewStateReceivers: Array<(views: KanbanView[]) => void>;
  appRoot: HTMLElement;
}

type MarkdownEmbed = import('obsidian').Component & {
  editable: boolean;
  editMode: object;
  showEditor(): void;
}
interface EditorRegistry {
  embedByExtension: {md(options: {app: App;containerEl: HTMLElement;state: object}, file: TFile | null, subpath: string): MarkdownEmbed};
}

function getEditorClass(app: App): EditorConstructor {
  const md = (app as App & { embedRegistry: EditorRegistry }).embedRegistry.embedByExtension.md(
    { app: app, containerEl: createDiv(), state: {} },
    null,
    ''
  );

  md.load();
  md.editable = true;
  md.showEditor();

  const base = Reflect.getPrototypeOf(Reflect.getPrototypeOf(md.editMode));
  const MarkdownEditor = base.constructor as EditorConstructor;

  md.unload();

  return MarkdownEditor;
}

export default class KanbanPlugin extends Plugin {
  settingsTab: KanbanSettingsTab;
  settings: KanbanSettings = {};

  // leafid => view mode
  kanbanFileModes: Record<string, string> = {};
  stateManagers: Map<TFile, StateManager> = new Map();

  windowRegistry: Map<Window, WindowRegistry> = new Map();
  markdownActions = new Map<MarkdownView, HTMLElement[]>();

  _loaded: boolean = false;

  isShiftPressed: boolean = false;

  async loadSettings() {
    this.settings = Object.assign({}, (await this.loadData()) as KanbanSettings | undefined);
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  unload(): void {
    super.unload();
    void Promise.all(
      this.app.workspace.getLeavesOfType(kanbanViewType).map((leaf) => {
        this.kanbanFileModes[leaf.id] = 'markdown';
        return void this.setMarkdownView(leaf);
      })
    );
  }

  onunload() {
    this.updateMarkdownActions.cancel();
    this.markdownActions.forEach((buttons) => buttons.forEach((button) => button.remove()));
    this.markdownActions.clear();
    this.MarkdownEditor = null;
    this.windowRegistry.forEach((reg, win) => {
      reg.viewStateReceivers.forEach((fn) => fn([]));
      this.unmount(win);
    });

    this.unmount(window);

    this.stateManagers.clear();
    this.windowRegistry.clear();
    this.kanbanFileModes = {};
  }

  MarkdownEditor: EditorConstructor;

  async onload() {
    registerKanbanIcons();
    await this.loadSettings();

    this.MarkdownEditor = getEditorClass(this.app);

    this.registerEditorSuggest(new TimeSuggest(this.app, this));
    this.registerEditorSuggest(new DateSuggest(this.app, this));

    this.registerEvent(
      this.app.workspace.on('window-open', (_, win: Window) => {
        this.mount(win);
      })
    );

    this.registerEvent(
      this.app.workspace.on('window-close', (_, win: Window) => {
        this.unmount(win);
      })
    );

    this.settingsTab = new KanbanSettingsTab(this, {
      onSettingsChange: (newSettings) => { void (async () => {
        this.settings = newSettings;
        await this.saveSettings();

        // Force a complete re-render when settings change
        this.stateManagers.forEach((stateManager) => {
          stateManager.forceRefresh();
        });
      })(); },
    });

    this.addSettingTab(this.settingsTab);

    this.registerView(kanbanViewType, (leaf) => new KanbanView(leaf, this));
    this.registerMonkeyPatches();
    this.registerCommands();
    this.registerEvents();
    this.registerEvent(
      this.app.workspace.on('layout-change', () => {
        this.updateMarkdownActions();
      })
    );
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', () => {
        this.updateMarkdownActions();
      })
    );
    this.registerEvent(
      this.app.workspace.on('editor-change', () => {
        this.updateMarkdownActions();
      })
    );
    this.registerEvent(
      this.app.metadataCache.on('changed', () => {
        this.updateMarkdownActions();
      })
    );
    this.app.workspace.onLayoutReady(() => {
      this.updateMarkdownActions();
    });

    // Mount an empty component to start; views will be added as we go
    this.mount(window);

    (this.app.workspace as App['workspace'] & { floatingSplit?: { children: { win: Window }[] } }).floatingSplit?.children?.forEach((c) => {
      this.mount(c.win);
    });

    this.registerDomEvent(window, 'keydown', this.handleShift);
    this.registerDomEvent(window, 'keyup', this.handleShift);

    this.addRibbonIcon(kanbanIcon, t('Create new board'), () => {
      void this.newKanban();
    });
  }

  handleShift = (e: KeyboardEvent) => {
    this.isShiftPressed = e.shiftKey;
  };

  getKanbanViews(win: Window) {
    const reg = this.windowRegistry.get(win);

    if (reg) {
      return Array.from(reg.viewMap.values());
    }

    return [];
  }

  getKanbanView(id: string, win: Window) {
    const reg = this.windowRegistry.get(win);

    if (reg?.viewMap.has(id)) {
      return reg.viewMap.get(id);
    }

    for (const reg of this.windowRegistry.values()) {
      if (reg.viewMap.has(id)) {
        return reg.viewMap.get(id);
      }
    }

    return null;
  }

  getStateManager(file: TFile) {
    return this.stateManagers.get(file);
  }

  getStateManagerFromViewID(id: string, win: Window) {
    const view = this.getKanbanView(id, win);

    if (!view) {
      return null;
    }

    return this.stateManagers.get(view.file);
  }

  useKanbanViews(win: Window): KanbanView[] {
    const [state, setState] = useState(this.getKanbanViews(win));

    useEffect(() => {
      const reg = this.windowRegistry.get(win);

      reg?.viewStateReceivers.push(setState);
      // 补上首次渲染与订阅之间新增的视图，避免快速加载时显示空白。
      // Reconcile views added between initial render and subscription to avoid a blank board.
      setState(this.getKanbanViews(win));

      return () => {
        reg?.viewStateReceivers.remove(setState);
      };
    }, [win]);

    return state;
  }

  addView(view: KanbanView, data: string, shouldParseData: boolean) {
    const win = view.getWindow();
    const reg = this.windowRegistry.get(win);

    if (!reg) return;
    if (!reg.viewMap.has(view.id)) {
      reg.viewMap.set(view.id, view);
    }

    const file = view.file;

    if (this.stateManagers.has(file)) {
      void this.stateManagers.get(file).registerView(view, data, shouldParseData);
    } else {
      this.stateManagers.set(
        file,
        new StateManager(
          this.app,
          view,
          data,
          () => this.stateManagers.delete(file),
          () => this.settings
        )
      );
    }

    reg.viewStateReceivers.forEach((fn) => fn(this.getKanbanViews(win)));
  }

  removeView(view: KanbanView) {
    const entry = Array.from(this.windowRegistry.entries()).find(([, reg]) => {
      return reg.viewMap.has(view.id);
    }, []);

    if (!entry) return;

    const [win, reg] = entry;
    const file = view.file;

    if (reg.viewMap.has(view.id)) {
      reg.viewMap.delete(view.id);
    }

    if (this.stateManagers.has(file)) {
      this.stateManagers.get(file).unregisterView(view);
      reg.viewStateReceivers.forEach((fn) => fn(this.getKanbanViews(win)));
    }
  }

  handleViewFileRename(view: KanbanView, oldPath: string) {
    const win = view.getWindow();
    if (!this.windowRegistry.has(win)) {
      return;
    }

    const reg = this.windowRegistry.get(win);
    const oldId = `${view.leaf.id}:::${oldPath}`;

    if (reg.viewMap.has(oldId)) {
      reg.viewMap.delete(oldId);
    }

    if (!reg.viewMap.has(view.id)) {
      reg.viewMap.set(view.id, view);
    }

    if (view.isPrimary) {
      this.getStateManager(view.file).softRefresh();
    }
  }

  mount(win: Window) {
    if (this.windowRegistry.has(win)) {
      return;
    }

    const el = win.document.body.createDiv();

    this.windowRegistry.set(win, {
      viewMap: new Map(),
      viewStateReceivers: [],
      appRoot: el,
    });

    render(createApp(win, this), el);
  }

  unmount(win: Window) {
    if (!this.windowRegistry.has(win)) {
      return;
    }

    const reg = this.windowRegistry.get(win);

    for (const view of reg.viewMap.values()) {
      this.removeView(view);
    }

    unmountComponentAtNode(reg.appRoot);

    reg.appRoot.remove();
    reg.viewMap.clear();
    reg.viewStateReceivers.length = 0;
    reg.appRoot = null;

    this.windowRegistry.delete(win);
  }

  async setMarkdownView(leaf: WorkspaceLeaf, focus: boolean = true) {
    const state = leaf.view.getState() as {file?: string};
    this.kanbanFileModes[leaf.id || state.file] = 'markdown';
    await leaf.setViewState(
      {
        type: 'markdown',
        state,
        popstate: true,
      } as ViewState,
      { focus }
    );
  }

  async setKanbanView(leaf: WorkspaceLeaf) {
    const state = leaf.view.getState() as {file?: string};
    this.kanbanFileModes[leaf.id || state.file] = kanbanViewType;
    await leaf.setViewState({
      type: kanbanViewType,
      state,
      popstate: true,
    } as ViewState);
  }

  async openMarkdownAsKanban(view: MarkdownView, showArchive = false) {
    if (!view.file || !hasFrontmatterKeyRaw(view.getViewData())) return;
    try {
      // 保存当前编辑再切换，不等待元数据缓存追上 frontmatter 的修改。
      // Save live edits before switching without waiting for the frontmatter cache.
      await view.save();
      await this.setKanbanView(view.leaf);
      if (showArchive && view.leaf.view instanceof KanbanView) {
        view.leaf.view.setArchiveView(true);
      }
    } catch (error) {
      console.error('[obsidian-kanban] Failed to open board', error);
      new Notice(t('Something went wrong'));
    }
  }

  updateMarkdownActions = debounce(
    () => {
      if (!this._loaded) return;
      // 页头按钮使用原生 addAction，跟随文件资格及视图生命周期清理。
      // Native header actions follow note eligibility and are removed with their views.
      const eligible = new Set<MarkdownView>();
      this.app.workspace.getLeavesOfType('markdown').forEach((leaf) => {
        const view = leaf.view;
        if (view instanceof MarkdownView && view.file && hasFrontmatterKeyRaw(view.getViewData())) {
          eligible.add(view);
        }
      });
      this.markdownActions.forEach((buttons, view) => {
        if (!eligible.has(view)) {
          buttons.forEach((button) => button.remove());
          this.markdownActions.delete(view);
        }
      });
      eligible.forEach((view) => {
        if (this.markdownActions.has(view)) return;
        this.markdownActions.set(view, [
          view.addAction(kanbanIcon, t('Open as kanban board'), () => {
            void this.openMarkdownAsKanban(view);
          }),
          view.addAction(archiveViewIcon, t('View archive'), () => {
            void this.openMarkdownAsKanban(view, true);
          }),
        ]);
      });
    },
    50,
    true
  );

  async newKanban(folder?: TFolder) {
    const targetFolder = folder
      ? folder
      : this.app.fileManager.getNewFileParent(this.app.workspace.getActiveFile()?.path || '');

    try {
      const kanban: TFile = await (this.app.fileManager as App['fileManager'] & {createNewMarkdownFile(folder: TFolder, name: string): Promise<TFile>}).createNewMarkdownFile(
        targetFolder,
        t('Untitled Kanban')
      );

      await this.app.vault.modify(kanban, basicFrontmatter);
      await this.app.workspace.getLeaf().setViewState({
        type: kanbanViewType,
        state: { file: kanban.path },
      });
    } catch (e) {
      console.error('Error creating kanban board:', e);
    }
  }

  registerEvents() {
    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file, source, leaf) => {
        if (source === 'link-context-menu') return;

        const fileIsFile = file instanceof TFile;
        const fileIsFolder = file instanceof TFolder;
        const leafIsMarkdown = leaf?.view instanceof MarkdownView;
        const leafIsKanban = leaf?.view instanceof KanbanView;

        // Add a menu item to the folder context menu to create a board
        if (fileIsFolder) {
          menu.addItem((item) => {
            item
              .setSection('action-primary')
              .setTitle(t('New kanban board'))
              .setIcon(kanbanIcon)
              .onClick(() => this.newKanban(file));
          });
          return;
        }

        if (
          !Platform.isMobile &&
          fileIsFile &&
          leaf &&
          source === 'sidebar-context-menu' &&
          hasFrontmatterKey(file)
        ) {
          const views = this.getKanbanViews(getParentWindow(leaf.view.containerEl));
          let haveKanbanView = false;

          for (const view of views) {
            if (view.file === file) {
              view.onPaneMenu(menu, 'more-options', false);
              haveKanbanView = true;
              break;
            }
          }

          if (!haveKanbanView) {
            menu.addItem((item) => {
              item
                .setTitle(t('Open as kanban board'))
                .setIcon(kanbanIcon)
                .setSection('view-actions')
                .onClick(() => {
                  this.kanbanFileModes[leaf.id || file.path] = kanbanViewType;
                  void this.setKanbanView(leaf);
                });
            });

            return;
          }
        }

        // 菜单事件可能不带 leaf；只匹配该文件的 Markdown 视图。
        // Menu events can omit leaf; resolve only a Markdown view of this file.
        const markdownLeaf = leafIsMarkdown
          ? leaf
          : this.app.workspace.getLeavesOfType('markdown').find((candidate) => {
              return candidate.view instanceof MarkdownView && candidate.view.file === file;
            });
        const markdownView = markdownLeaf?.view;
        if (
          fileIsFile &&
          markdownView instanceof MarkdownView &&
          markdownView.file === file &&
          hasFrontmatterKeyRaw(markdownView.getViewData())
        ) {
          menu.addItem((item) => {
            item
              .setTitle(t('Open as kanban board'))
              .setIcon(kanbanIcon)
              .setSection('view-actions')
              .onClick(() => {
                void this.openMarkdownAsKanban(markdownView);
              });
          });
          menu.addItem((item) =>
            item
              .setTitle(t('View archive'))
              .setIcon(archiveViewIcon)
              .setSection('view-actions')
              .onClick(() => {
                void this.openMarkdownAsKanban(markdownView, true);
              })
          );
        } else if (fileIsFile) {
          const boardLeaf = leafIsKanban
            ? leaf
            : this.app.workspace
                .getLeavesOfType(kanbanViewType)
                .find(
                  (candidate) =>
                    candidate.view instanceof KanbanView && candidate.view.file === file
                );
          if (boardLeaf?.view instanceof KanbanView) boardLeaf.view.addArchiveMenuItem(menu);
        }

        if (fileIsFile && leafIsKanban) {
          if (['pane-more-options', 'tab-header'].includes(source)) {
            menu.addItem((item) => {
              item
                .setTitle(t('Open as markdown'))
                .setIcon(kanbanIcon)
                .setSection('pane')
                .onClick(() => {
                  this.kanbanFileModes[leaf.id || file.path] = 'markdown';
                  void this.setMarkdownView(leaf);
                });
            });
          }

          if (Platform.isMobile) {
            const stateManager = this.stateManagers.get(file);
            const kanbanView = leaf.view as KanbanView;

            menu
              .addItem((item) => {
                item
                  .setTitle(t('Add a list'))
                  .setIcon('lucide-plus-circle')
                  .setSection('pane')
                  .onClick(() => {
                    kanbanView.emitter.emit('showLaneForm', undefined);
                  });
              })
              .addItem((item) => {
                item
                  .setTitle(t('Archive completed cards'))
                  .setIcon('lucide-archive')
                  .setSection('pane')
                  .onClick(() => {
                    void stateManager.archiveCompletedCards();
                  });
              })
              .addItem((item) =>
                item
                  .setTitle(t('Open board settings'))
                  .setSection('pane')
                  .setIcon('lucide-settings')
                  .onClick(() => kanbanView.getBoardSettings())
              );
            kanbanView.addViewMenuItems(menu, false);
          }
        }
      })
    );

    this.registerEvent(
      this.app.vault.on('rename', (file, oldPath) => {
        const kanbanLeaves = this.app.workspace.getLeavesOfType(kanbanViewType);

        kanbanLeaves.forEach((leaf) => {
          (leaf.view as KanbanView).handleRename(file.path, oldPath);
        });
      })
    );

    const notifyFileChange = debounce(
      (file: TFile) => {
        this.stateManagers.forEach((manager) => {
          if (manager.file !== file) {
            manager.onFileMetadataChange();
          }
        });
      },
      2000,
      true
    );

    this.registerEvent(
      this.app.vault.on('modify', (file) => {
        if (file instanceof TFile) {
          notifyFileChange(file);
        }
      })
    );

    this.registerEvent(
      this.app.metadataCache.on('changed', (file) => {
        notifyFileChange(file);
      })
    );

    this.registerEvent(
      this.app.metadataCache.on('dataview:metadata-change', (_, file: TFile) => {
        notifyFileChange(file);
      })
    );

    this.registerEvent(
      this.app.metadataCache.on('dataview:api-ready', () => {
        this.stateManagers.forEach((manager) => {
          manager.forceRefresh();
        });
      })
    );

    this.registerHoverLinkSource(frontmatterKey, {
      display: 'Kanban',
      defaultMod: true,
    });
  }

  registerCommands() {
    this.addCommand({
      id: 'view-archive',
      name: t('View archive'),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(KanbanView);
        if (!view) return false;
        if (!checking) view.setArchiveView(true);
        return true;
      },
    });
    this.addCommand({
      id: 'open-as-kanban-board',
      name: t('Open as kanban board'),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view?.file || !hasFrontmatterKeyRaw(view.getViewData())) return false;
        if (!checking) void this.openMarkdownAsKanban(view);
        return true;
      },
    });

    this.addCommand({
      id: 'create-new-kanban-board',
      name: t('Create new board'),
      callback: () => this.newKanban(),
    });

    this.addCommand({
      id: 'archive-completed-cards',
      name: t('Archive completed cards in active board'),
      checkCallback: (checking) => {
        const activeView = this.app.workspace.getActiveViewOfType(KanbanView);

        if (!activeView) return false;
        if (checking) return true;

        void this.stateManagers.get(activeView.file).archiveCompletedCards();
      },
    });

    this.addCommand({
      id: 'toggle-kanban-view',
      name: t('Toggle between Kanban and markdown mode'),
      checkCallback: (checking) => {
        const board = this.app.workspace.getActiveViewOfType(KanbanView);
        const markdown = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!board && (!markdown?.file || !hasFrontmatterKeyRaw(markdown.getViewData())))
          return false;
        if (checking) return true;
        if (board) {
          void this.setMarkdownView(board.leaf).catch((error) => {
            console.error('[obsidian-kanban] Failed to open Markdown', error);
            new Notice(t('Something went wrong'));
          });
        } else if (markdown) {
          void this.openMarkdownAsKanban(markdown);
        }
        return true;
      },
    });

    this.addCommand({
      id: 'convert-to-kanban',
      name: t('Convert empty note to Kanban'),
      checkCallback: (checking) => {
        const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);

        if (!activeView) return false;

        const isFileEmpty = activeView.file.stat.size === 0;

        if (checking) return isFileEmpty;
        if (isFileEmpty) {
          this.app.vault
            .modify(activeView.file, basicFrontmatter)
            .then(() => {
              void this.setKanbanView(activeView.leaf);
            })
            .catch((e) => console.error(e));
        }
      },
    });

    this.addCommand({
      id: 'add-kanban-lane',
      name: t('Add a list'),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(KanbanView);

        if (checking) {
          return view && view instanceof KanbanView;
        }

        if (view && view instanceof KanbanView) {
          view.emitter.emit('showLaneForm', undefined);
        }
      },
    });

    this.addCommand({
      id: 'view-board',
      name: t('View as board'),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(KanbanView);

        if (checking) {
          return view && view instanceof KanbanView;
        }

        if (view && view instanceof KanbanView) {
          view.setView('board');
        }
      },
    });

    this.addCommand({
      id: 'view-table',
      name: t('View as table'),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(KanbanView);

        if (checking) {
          return view && view instanceof KanbanView;
        }

        if (view && view instanceof KanbanView) {
          view.setView('table');
        }
      },
    });

    this.addCommand({
      id: 'view-list',
      name: t('View as list'),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(KanbanView);

        if (checking) {
          return view && view instanceof KanbanView;
        }

        if (view && view instanceof KanbanView) {
          view.setView('list');
        }
      },
    });

    this.addCommand({
      id: 'open-board-settings',
      name: t('Open board settings'),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(KanbanView);

        if (!view) return false;
        if (checking) return true;

        view.getBoardSettings();
      },
    });
  }

  registerMonkeyPatches(plugin: KanbanPlugin = this) {
    
    plugin.app.workspace.onLayoutReady(() => {
      plugin.register(
        around((this.app as App & {commands:{executeCommand(command:Command): boolean}}).commands, {
          executeCommand(next) {
            return function (this: unknown, command: Command) {
              const view = plugin.app.workspace.getActiveViewOfType(KanbanView);

              if (view && command?.id) {
                view.emitter.emit('hotkey', { commandId: command.id });
              }

              return next.call(this, command) as boolean;
            };
          },
        })
      );
    });

    plugin.register(
      around(plugin.app.workspace, {
        // @ts-expect-error -- The workspace wrapper forwards both setActiveLeaf overloads.
        setActiveLeaf(next) {
          return function (this: App['workspace'], ...args) {
            next.apply(this, args);
            const view = this.getActiveViewOfType(KanbanView);
            if (view?.activeEditor) {
              this.activeEditor = view.activeEditor;
            }
          };
        },
      })
    );

    // Monkey patch WorkspaceLeaf to open Kanbans with KanbanView by default
    plugin.register(
      around(WorkspaceLeaf.prototype, {
        // Kanbans can be viewed as markdown or kanban, and we keep track of the mode
        // while the file is open. When the file closes, we no longer need to keep track of it.
        detach(next) {
          return function (this: WorkspaceLeaf) {
            const state = this.view?.getState() as {file?: string};

            if (state?.file && plugin.kanbanFileModes[this.id || state.file]) {
              delete plugin.kanbanFileModes[this.id || state.file];
            }

            return next.apply(this) as void;
          };
        },

        setViewState(next) {
          return function (this: WorkspaceLeaf, state: ViewState, ...rest: [Parameters<WorkspaceLeaf['setViewState']>[1]?]) {
            const file: unknown = (state.state as Record<string, unknown> | undefined)?.file;
            if (
              // Don't force kanban mode during shutdown
              plugin._loaded &&
              // If we have a markdown file
              state.type === 'markdown' &&
              typeof file === 'string' && file &&
              // And the current mode of the file is not set to markdown
              plugin.kanbanFileModes[this.id || file] !== 'markdown'
            ) {
              // Then check for the kanban frontMatterKey
              const cache = plugin.app.metadataCache.getCache(file);

              if (getKanbanFormat(cache?.frontmatter?.[frontmatterKey])) {
                // If we have it, force the view type to kanban
                const newState = {
                  ...state,
                  type: kanbanViewType,
                };

                plugin.kanbanFileModes[file] = kanbanViewType;

                return next.apply(this, [newState, ...rest]) as Promise<void>;
              }
            }

            return next.apply(this, [state, ...rest]) as Promise<void>;
          };
        },
      })
    );
  }
}
