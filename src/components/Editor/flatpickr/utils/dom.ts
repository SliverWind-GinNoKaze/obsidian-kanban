export function toggleClass(elem: HTMLElement, className: string, bool: boolean) {
  if (bool === true) return elem.classList.add(className);
  elem.classList.remove(className);
}

export function createElement<T extends HTMLElement>(
  doc: Document,
  tag: keyof HTMLElementTagNameMap,
  className: string,
  content?: string
): T {
  return doc.createEl(tag, { cls: className || '', text: content ?? '' }) as T;
}

export function createDocumentFragment(doc: Document): DocumentFragment {
  return doc.createEl('template').content;
}

export function clearNode(node: HTMLElement) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function findParent(node: Element, condition: (n: Element) => boolean): Element | undefined {
  if (condition(node)) return node;
  else if (node.parentNode) return findParent(node.parentNode as Element, condition);

  return undefined; // nothing found
}

export function createNumberInput(
  doc: Document,
  inputClassName: string,
  opts?: Record<string, string>
) {
  const wrapper = createElement<HTMLDivElement>(doc, 'div', 'numInputWrapper'),
    numInput = createElement<HTMLInputElement>(doc, 'input', 'numInput ' + inputClassName),
    arrowUp = createElement<HTMLSpanElement>(doc, 'span', 'arrowUp'),
    arrowDown = createElement<HTMLSpanElement>(doc, 'span', 'arrowDown');

  numInput.type = 'number';

  if (opts !== undefined) for (const key in opts) numInput.setAttribute(key, opts[key]);

  wrapper.appendChild(numInput);
  wrapper.appendChild(arrowUp);
  wrapper.appendChild(arrowDown);

  return wrapper;
}

export function getEventTarget(event: Event): EventTarget | null {
  try {
    if (typeof event.composedPath === 'function') {
      const path = event.composedPath();
      return path[0];
    }
    return event.target;
  } catch {
    return event.target;
  }
}
