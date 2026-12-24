import type { Literal } from 'mdast';
import { CompileContext } from 'mdast-util-from-markdown';

export function getSelf(stack: CompileContext['stack']) {
  return stack[stack.length - 1];
}

export type WrappedName = 'date' | 'dateLink' | 'time' | 'embedWikilink' | 'wikilink';
type MarkerName = WrappedName | 'blockid' | 'hashtag';
type MarkerToken = `${MarkerName}${'' | 'Marker' | 'Target' | 'Data'}`
  | 'taskListCheck' | 'taskListCheckMarker' | 'taskListCheckValueChecked' | 'taskListCheckValueUnchecked';
type MarkerRegistry = { [K in MarkerToken]: K };

declare module 'micromark-util-types' {
  // 附加一个占位键以满足模块扩展的空接口规则。 / Placeholder key satisfies module-augmentation lint rules.
  interface TokenTypeMap extends MarkerRegistry {
    kanbanMarker: 'kanbanMarker';
  }
}
declare module 'mdast' {
  interface StaticPhrasingContentMap {
    kanbanMarker: KanbanMarker;
  }
  interface ListItem { checkChar?: string; }
}
export interface KanbanMarker extends Literal {
  type: MarkerName;
  value: string;
  date?: string;
  time?: string;
  fileAccessor?: import('../helpers/parser').FileAccessor;
  fileMetadata?: import('../../components/types').FileMetadata;
  fileMetadataOrder?: string[];
}
