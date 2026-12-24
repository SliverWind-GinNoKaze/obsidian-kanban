import type { KanbanMarker } from './helpers';
import { CompileContext, Token } from 'mdast-util-from-markdown';

export function internalMarkdownLinks(
  process: (node: Pick<KanbanMarker, 'fileMetadata' | 'fileAccessor' | 'fileMetadataOrder'> & { url: string; type: string }, isEmbed: boolean) => void
) {
  function exitLink(this: CompileContext, token: Token) {
    const node = this.stack[this.stack.length - 1];
    if (node.type === 'link' || node.type === 'image') process(node, false);
    this.exit(token);
  }

  function exitImage(this: CompileContext, token: Token) {
    const node = this.stack[this.stack.length - 1];
    if (node.type === 'link' || node.type === 'image') process(node, true);
    this.exit(token);
  }

  return {
    exit: {
      link: exitLink,
      image: exitImage,
    },
  };
}
