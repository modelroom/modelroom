// modelroom — the artifact scanner behind `resolve_part`.
//
// It exists so an agent can ask "which element does this promise point at?" with
// no DOM and no dependency. It is a scanner, not a parser: these checks pin the
// behaviour that matters — nesting, void elements, attributes, and the honest
// null when the room marks nothing.

import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  cssFences,
  cssTokens,
  findPartElement,
  inlineStyles,
  linkedStylesheets,
  listParts,
  parseAttributes,
} from '../../core/mcp-parts.ts';

test('finds a marked element and reports its markup', () => {
  const html = [
    '<main>',
    '  <input id="password" data-part="password" type="password">',
    '  <button data-part="submit" class="primary">Sign in</button>',
    '</main>',
  ].join('\n');
  const button = findPartElement(html, 'submit');
  assert.equal(button.tag, 'button');
  assert.equal(button.selector, 'button.primary[data-part="submit"]');
  assert.equal(button.openTag, '<button data-part="submit" class="primary">');
  assert.equal(button.outerHTML, '<button data-part="submit" class="primary">Sign in</button>');
  assert.equal(button.innerHTML, 'Sign in');
  assert.equal(button.text, 'Sign in');
  assert.equal(button.attributes.class, 'primary');
  assert.equal(button.line, 3);

  const input = findPartElement(html, 'password');
  assert.equal(input.tag, 'input');
  assert.equal(input.selector, 'input#password[data-part="password"]');
  // A void element has no children.
  assert.equal(input.outerHTML, '<input id="password" data-part="password" type="password">');
  assert.equal(input.innerHTML, '');
});

test('nesting of the same tag does not end the element early', () => {
  const html = '<div data-part="card"><div>inner</div><div>more</div></div><p>after</p>';
  const card = findPartElement(html, 'card');
  assert.equal(card.outerHTML, '<div data-part="card"><div>inner</div><div>more</div></div>');
  assert.equal(card.innerHTML, '<div>inner</div><div>more</div>');
  assert.equal(card.text, 'inner more');
});

test('a self-closing mark is its own element', () => {
  const el = findPartElement('<img data-part="hero" src="x.png" />', 'hero');
  assert.equal(el.tag, 'img');
  assert.equal(el.outerHTML, '<img data-part="hero" src="x.png" />');
  assert.equal(el.innerHTML, '');
});

test('comments and script contents are not read as tags', () => {
  const html = [
    '<!-- <button data-part="ghost">no</button> -->',
    '<script>const x = "</div>";</script>',
    '<button data-part="real">yes</button>',
  ].join('\n');
  assert.equal(findPartElement(html, 'ghost'), null);
  assert.equal(findPartElement(html, 'real').text, 'yes');
  assert.deepEqual(
    listParts(html).map((p) => p.part),
    ['real'],
  );
});

test('entities are decoded and whitespace collapsed in the text', () => {
  const el = findPartElement('<span data-part="x">a &amp; b\n   c &lt;d&gt;</span>', 'x');
  assert.equal(el.text, 'a & b c <d>');
});

test('a missing part is null, and listParts reports every mark, duplicates included', () => {
  const html = '<button data-part="a">1</button><button data-part="b">2</button>';
  assert.equal(findPartElement(html, 'nope'), null);
  assert.deepEqual(
    listParts(html).map((p) => p.part),
    ['a', 'b'],
  );
  assert.equal(listParts('<i data-part="x"></i><i data-part="x"></i>').length, 2);
  assert.deepEqual(listParts(''), []);
});

test('parseAttributes handles quoting, bare and unquoted values', () => {
  const attrs = parseAttributes(` id="a b" data-part='submit' disabled type=text`);
  assert.deepEqual(attrs, { id: 'a b', 'data-part': 'submit', disabled: '', type: 'text' });
});

test('linked stylesheets keep order, href and media', () => {
  const html = [
    '<link rel="stylesheet" href="../../design.css">',
    '<link rel="preload" href="x.js">',
    '<link rel="stylesheet" media="print" href="../../vendor/acme/acme.css">',
  ].join('\n');
  assert.deepEqual(linkedStylesheets(html), [
    { href: '../../design.css', media: null },
    { href: '../../vendor/acme/acme.css', media: 'print' },
  ]);
});

test('inline styles come back in order', () => {
  assert.deepEqual(inlineStyles('<style>:root { --a: 1 }</style><p></p><style>.b{}</style>'), [
    ':root { --a: 1 }',
    '.b{}',
  ]);
});

test('cssTokens reads custom properties, and cssFences reads ```css blocks', () => {
  assert.deepEqual(cssTokens(':root { --color-bg: #fff; --space-1: 4px } .a { color: red }'), {
    '--color-bg': '#fff',
    '--space-1': '4px',
  });
  assert.deepEqual(cssFences('text\n```css\n:root { --a: 1 }\n```\nmore'), [':root { --a: 1 }\n']);
  assert.deepEqual(cssFences('no fence'), []);
});
