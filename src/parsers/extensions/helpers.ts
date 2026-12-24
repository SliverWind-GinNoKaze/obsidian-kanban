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
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- module augmentation requires interface
  interface TokenTypeMap extends MarkerRegistry {}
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
