type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], 'style'>> & { data?: Record<string, string> };

/** Creates an element. Text is always inserted as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Props<K> = {}, ...children: (Node | string | null)[]
): HTMLElementTagNameMap[K] {
  const { data, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (data) Object.assign(node.dataset, data);
  node.append(...children.filter((child) => child !== null));
  return node;
}

/** The name of a key, drawn as a key. */
export const keycap = (name: string) => el('kbd', {}, name);

export interface Screen { element: HTMLElement; focus?: HTMLElement; onEscape?: () => void; }
