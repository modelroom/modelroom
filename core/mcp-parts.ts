// modelroom — the artifact read as text
//
// `resolve_part` has to answer "which element does this promise point at, and
// what is its markup?" — without a DOM and without a dependency (rule 1: no new
// runtime dependency). This is a deliberately small HTML scanner: enough to find
// the element carrying a `data-part`, to list the parts a room marks, and to
// name the stylesheets the artifact links. It is pure, reads a string, and never
// throws. The real parse is the browser's; this only has to be honest, not
// complete.

/** An element the artifact marks with `data-part="<name>"`. */
export interface PartElement {
  /** The `data-part` name the promise points at. */
  part: string;
  /** The tag name, lowercased. */
  tag: string;
  /** `tag#id.class[data-part="<name>"]` — enough to talk about the element. */
  selector: string;
  /** The opening tag, exactly as written. */
  openTag: string;
  /** The element from its opening tag to its closing tag. */
  outerHTML: string;
  /** The markup between the tags; empty for a void element. */
  innerHTML: string;
  /** The element's text, tags stripped and entities decoded. */
  text: string;
  /** Every attribute on the opening tag; a bare attribute keeps an empty value. */
  attributes: Record<string, string>;
  /** The 1-based line the opening tag starts on. */
  line: number;
}

/** A `data-part` the artifact declares, without the full element. */
export interface PartRef {
  part: string;
  tag: string;
  selector: string;
  line: number;
}

/** A `<link rel="stylesheet">` the artifact carries. */
export interface StylesheetLink {
  /** The `href`, exactly as written — relative to the room. */
  href: string;
  /** The `media` attribute, when there is one. */
  media: string | null;
}

interface TagToken {
  kind: 'open' | 'close';
  name: string;
  start: number;
  end: number;
  selfClosing: boolean;
  /** The raw attribute text of an opening tag. */
  attrs: string;
}

const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/** Elements whose content is not markup, so the scanner must not look inside. */
const RAW_TEXT = new Set(['script', 'style']);

/**
 * Every tag in the document, in order, ignoring comments and the content of
 * `<script>` / `<style>`. This is the one pass `findPartElement` and `listParts`
 * share; nothing here interprets HTML semantics beyond nesting.
 */
function scanTags(html: string): TagToken[] {
  const tokens: TagToken[] = [];
  const n = html.length;
  let i = 0;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) break;
    const next = html[lt + 1];

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    // `<!doctype …>` and `<?…?>` carry no element.
    if (next === '!' || next === '?') {
      const end = html.indexOf('>', lt);
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (next === '/') {
      const end = html.indexOf('>', lt);
      if (end === -1) break;
      tokens.push({
        kind: 'close',
        name: html
          .slice(lt + 2, end)
          .trim()
          .toLowerCase(),
        start: lt,
        end: end + 1,
        selfClosing: false,
        attrs: '',
      });
      i = end + 1;
      continue;
    }
    // A `<` that does not start a tag is text: step past it.
    if (!next || !/[a-zA-Z]/.test(next)) {
      i = lt + 1;
      continue;
    }

    let j = lt + 1;
    while (j < n && !/[\s/>]/.test(html[j] as string)) j++;
    const name = html.slice(lt + 1, j).toLowerCase();

    let k = j;
    let quote: string | null = null;
    while (k < n) {
      const ch = html[k] as string;
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '>') {
        break;
      }
      k++;
    }
    const end = k; // the index of `>`, or past the end when unterminated
    const raw = html.slice(j, end);
    const selfClosing = /\/\s*$/.test(raw);
    tokens.push({
      kind: 'open',
      name,
      start: lt,
      end: Math.min(end + 1, n),
      selfClosing,
      attrs: raw.replace(/\/\s*$/, ''),
    });
    i = Math.min(end + 1, n);

    // Raw text: jump to the closing tag and record it, so nesting stays balanced.
    if (RAW_TEXT.has(name) && !selfClosing) {
      const closeStart = html.toLowerCase().indexOf(`</${name}`, i);
      if (closeStart === -1) break;
      const closeEnd = html.indexOf('>', closeStart);
      if (closeEnd === -1) break;
      tokens.push({
        kind: 'close',
        name,
        start: closeStart,
        end: closeEnd + 1,
        selfClosing: false,
        attrs: '',
      });
      i = closeEnd + 1;
    }
  }
  return tokens;
}

const ATTR = /([^\s=/>]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

/** Attributes of an opening tag, lowercased keys; a bare attribute has no value. */
export function parseAttributes(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR.exec(raw))) {
    const key = (m[1] ?? '').toLowerCase();
    if (!key) continue;
    out[key] = m[3] ?? m[4] ?? m[5] ?? '';
  }
  return out;
}

function selectorFor(tag: string, attrs: Record<string, string>): string {
  let s = tag;
  if (attrs.id) {
    s += `#${attrs.id}`;
  } else if (attrs.class) {
    for (const cls of attrs.class.split(/\s+/).filter(Boolean)) s += `.${cls}`;
  }
  return `${s}[data-part="${attrs['data-part'] ?? ''}"]`;
}

const lineAt = (html: string, at: number): number => html.slice(0, at).split('\n').length;

const ENTITIES: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&nbsp;': ' ',
  '&amp;': '&',
};

function textOf(inner: string): string {
  return inner
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:lt|gt|quot|#39|#x27|nbsp|amp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The element carrying `data-part="<part>"`, or `null`. The first match wins —
 * `modelroom check` is what reports a duplicate. Handles nesting of the same
 * tag, void elements and self-closing tags.
 */
export function findPartElement(html: string, part: string): PartElement | null {
  const tokens = scanTags(html);
  for (let idx = 0; idx < tokens.length; idx++) {
    const token = tokens[idx];
    if (!token || token.kind !== 'open') continue;
    const attrs = parseAttributes(token.attrs);
    if (attrs['data-part'] !== part) continue;

    const empty = VOID.has(token.name) || token.selfClosing;
    let end = token.end;
    let closeStart = token.end;
    if (!empty) {
      let depth = 1;
      for (let k = idx + 1; k < tokens.length; k++) {
        const tk = tokens[k];
        if (!tk || tk.name !== token.name) continue;
        if (tk.kind === 'open') depth++;
        else depth--;
        if (depth === 0) {
          closeStart = tk.start;
          end = tk.end;
          break;
        }
      }
    }
    const inner = empty ? '' : html.slice(token.end, closeStart);
    return {
      part,
      tag: token.name,
      selector: selectorFor(token.name, attrs),
      openTag: html.slice(token.start, token.end),
      outerHTML: html.slice(token.start, end),
      innerHTML: inner,
      text: textOf(inner),
      attributes: attrs,
      line: lineAt(html, token.start),
    };
  }
  return null;
}

/** Every `data-part` the artifact declares, in order, duplicates included. */
export function listParts(html: string): PartRef[] {
  const out: PartRef[] = [];
  for (const token of scanTags(html)) {
    if (token.kind !== 'open') continue;
    const attrs = parseAttributes(token.attrs);
    const part = attrs['data-part'];
    if (!part) continue;
    out.push({
      part,
      tag: token.name,
      selector: selectorFor(token.name, attrs),
      line: lineAt(html, token.start),
    });
  }
  return out;
}

/** The stylesheets the artifact links, in document order. */
export function linkedStylesheets(html: string): StylesheetLink[] {
  const out: StylesheetLink[] = [];
  for (const token of scanTags(html)) {
    if (token.kind !== 'open' || token.name !== 'link') continue;
    const attrs = parseAttributes(token.attrs);
    const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
    if (!rel.includes('stylesheet') || !attrs.href) continue;
    out.push({ href: attrs.href, media: attrs.media ?? null });
  }
  return out;
}

/** The contents of every `<style>` block in the artifact, in order. */
export function inlineStyles(html: string): string[] {
  const out: string[] = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push(m[1] ?? '');
  return out;
}

/**
 * CSS custom properties as a map. Deliberately not a CSS parser: it reads the
 * `--name: value` declarations that tokens are written as, which is all the
 * layer promises, and stops at the next `;` or `}`.
 */
export function cssTokens(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    const name = m[1];
    const value = m[2];
    if (name && value !== undefined) out[name] = value.trim();
  }
  return out;
}

/** The contents of every fenced ```css block in a markdown doc. */
export function cssFences(markdown: string): string[] {
  const out: string[] = [];
  const re = /```(?:css|CSS)[ \t]*\r?\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown))) out.push(m[1] ?? '');
  return out;
}
