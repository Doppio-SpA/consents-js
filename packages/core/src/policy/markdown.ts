/**
 * Conversor mínimo para lo que produce el editor de la plataforma: títulos, párrafos, listas,
 * tablas, negrita, cursiva y enlaces. Construye nodos y nunca interpreta HTML: lo que no reconoce
 * queda como texto.
 */
import { element, safeUrl } from '../ui/element';

const INLINE =
  /\\([\\`*_{}[\]()#+\-.!|<>])|\[((?:\\.|[^\]\\])*)\]\(\s*<?((?:[^\s()<>]|\([^\s()]*\))+)>?(?:\s+"[^"]*")?\s*\)|(\*\*|(?<![\p{L}\p{N}])__)(?=\S)([\s\S]*?\S)\4|(\*|(?<![\p{L}\p{N}])_)(?=\S)([\s\S]*?\S)\6/u;
const HEADING = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])(\s+)(.*)$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const LINKS = ['http:', 'https:', 'mailto:', 'tel:'];

function inline(text: string): (Node | string)[] {
  const match = INLINE.exec(text);
  if (!match) return [text];

  const [found, escaped, label, href, strong, strongText, emphasis, emphasisText] = match;
  let node: Node | string;
  if (escaped !== undefined) {
    node = escaped;
  } else if (href !== undefined) {
    const url = safeUrl(href, LINKS);
    const children = inline(label ?? '');
    node = url ? element('a', { href: url }, ...children) : element('span', {}, ...children);
  } else if (strong !== undefined) {
    node = element('strong', {}, ...inline(strongText ?? ''));
  } else if (emphasis !== undefined) {
    node = element('em', {}, ...inline(emphasisText ?? ''));
  } else {
    node = found;
  }

  return [text.slice(0, match.index), node, ...inline(text.slice(match.index + found.length))];
}

const cells = (row: string): string[] =>
  row
    .trim()
    .replace(/^\||(?<!\\)\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());

const isTable = (lines: string[], index: number): boolean =>
  !!lines[index]?.includes('|') &&
  !!lines[index + 1]?.includes('-') &&
  TABLE_RULE.test(lines[index + 1] ?? '');

const startsBlock = (lines: string[], index: number): boolean =>
  HEADING.test(lines[index] ?? '') || ITEM.test(lines[index] ?? '') || isTable(lines, index);

function table(lines: string[], start: number): [Node, number] {
  const row = (tag: 'th' | 'td', line: string) =>
    element('tr', {}, ...cells(line).map((cell) => element(tag, {}, ...inline(cell))));
  let index = start + 2;
  const rows: Node[] = [];
  while (lines[index]?.includes('|')) rows.push(row('td', lines[index++] ?? ''));

  const node = element(
    'table',
    {},
    element('thead', {}, row('th', lines[start] ?? '')),
    element('tbody', {}, ...rows),
  );
  // Las tablas anchas se desplazan dentro de su caja; `tabindex` permite hacerlo con teclado.
  return [element('div', { class: 'table', tabindex: '0' }, node), index];
}

function list(lines: string[], start: number, shift: number): [Node, number] {
  const ordered = /\d/.test(ITEM.exec(lines[start] ?? '')?.[2] ?? '');
  const items: Node[] = [];
  let index = start;

  for (;;) {
    const match = ITEM.exec(lines[index] ?? '');
    if (!match || /\d/.test(match[2] ?? '') !== ordered) break;

    const [, indent = '', marker = '', space = '', first = ''] = match;
    const width = indent.length + marker.length + space.length;
    const content = [first];
    // Las líneas con sangría pertenecen al elemento, incluidas las sublistas.
    for (index++; index < lines.length; index++) {
      const line = lines[index] ?? '';
      const nested = /^\s{2,}\S/.test(line);
      const gap = !line.trim() && /^\s{2,}\S/.test(lines[index + 1] ?? '');
      if (!nested && !gap) break;
      content.push(line.replace(new RegExp(`^\\s{0,${width}}`), ''));
    }

    const children = blocks(content, shift);
    const only = children.length === 1 && children[0] instanceof HTMLParagraphElement;
    items.push(element('li', {}, ...(only ? Array.from(children[0]?.childNodes ?? []) : children)));
    // Una línea en blanco entre elementos no corta la lista.
    if (!lines[index]?.trim() && ITEM.test(lines[index + 1] ?? '')) index++;
  }

  return [element(ordered ? 'ol' : 'ul', {}, ...items), index];
}

function blocks(lines: string[], shift: number): Node[] {
  const result: Node[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    const heading = HEADING.exec(line);

    if (!line.trim()) {
      index++;
    } else if (heading) {
      const level = Math.min((heading[1]?.length ?? 1) + shift, 6) as 2 | 3 | 4 | 5 | 6;
      result.push(element(`h${level}`, {}, ...inline(heading[2] ?? '')));
      index++;
    } else if (isTable(lines, index) || ITEM.test(line)) {
      const [node, next] = isTable(lines, index) ? table(lines, index) : list(lines, index, shift);
      result.push(node);
      index = next;
    } else {
      const children: (Node | string)[] = [];
      let text = '';
      do {
        const current = lines[index++] ?? '';
        const breaks = /( {2,}|\\)$/.test(current);
        text += current.replace(/\\$/, '').trim();
        if (breaks) {
          children.push(...inline(text), element('br'));
          text = '';
        } else {
          text += ' ';
        }
      } while (lines[index]?.trim() && !startsBlock(lines, index));
      result.push(element('p', {}, ...children, ...inline(text.trim())));
    }
  }

  return result;
}

export function renderMarkdown(source: string): Node[] {
  // El título principal de la página es del sitio: el de mayor jerarquía del texto queda en `h2`.
  const levels = (source.match(/^#{1,6}(?=\s)/gm) ?? []).map((marks) => marks.length);
  return blocks(source.split(/\r\n?|\n/), 2 - Math.min(6, ...levels));
}

export const PROSE_STYLES = `
.prose { overflow-wrap: break-word; }
.prose > * + *, .prose li > * + * { margin-top: .75em; }
.prose h2, .prose h3, .prose h4, .prose h5, .prose h6 { line-height: 1.3; margin-top: 1.25em; font-size: 1.15em; }
.prose h2 { font-size: 1.35em; }
.prose ul, .prose ol { padding-left: 1.5em; }
.prose a { color: inherit; text-decoration: underline; }
.prose .table { overflow-x: auto; }
.prose table { border-collapse: collapse; width: 100%; }
.prose th, .prose td { border: 1px solid #9ca3af; padding: .4em .6em; text-align: left; vertical-align: top; }
`;
