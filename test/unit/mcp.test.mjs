// modelroom — the MCP server model and its stdio transport.
//
// The point of the lane is that an agent asks for element ↔ promise ↔ style
// instead of re-deriving it from markdown. These checks drive the server exactly
// as a client would — method calls, then the wire — against a throwaway layer.

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { createMcpServer } from '../../core/mcp.ts';
import { serveMcp } from '../../server/mcp.ts';

const BRIEF = `---
title: Sign in
status: draft
tags: [auth, form]
summary: A boring front door.
---
# Sign in
`;

const BEHAVIOUR = `# sign-in — behaviour

\`\`\`gherkin
Feature: sign in

  @sign-in-1 part=submit "Checks the details and signs in"
  Scenario: correct credentials
    Given the sign-in screen is open

  @sign-in-2 part=password "Explains in one sentence why not"
  Scenario: wrong credentials
\`\`\`
`;

const INDEX = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="../../design.css">
  <style>.card { padding: 24px; }</style>
</head>
<body>
  <main class="card">
    <input id="password" data-part="password" type="password">
    <button data-part="submit" class="primary">Sign in</button>
  </main>
</body>
</html>
`;

const DESIGN = `# DESIGN.md

\`\`\`css
:root {
  --color-bg: #ffffff;
  --color-accent: #2563eb;
  --radius: 8px;
}
\`\`\`
`;

async function layer({ withCss = false, withVendor = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'mr-mcp-'));
  await writeFile(
    join(dir, 'modelroom.json'),
    JSON.stringify(
      {
        root: '.',
        rooms: 'rooms',
        artifact: 'index.html',
        docs: ['BRIEF.md', 'SPEC.md', 'BEHAVIOUR.md'],
      },
      null,
      2,
    ) + '\n',
  );
  await writeFile(join(dir, 'DESIGN.md'), DESIGN);
  if (withCss)
    await writeFile(join(dir, 'design.css'), ':root { --color-bg: #eee; --space-1: 4px; }');

  const signIn = join(dir, 'rooms', 'sign-in');
  await mkdir(signIn, { recursive: true });
  await writeFile(join(signIn, 'BRIEF.md'), BRIEF);
  await writeFile(join(signIn, 'SPEC.md'), '# Spec\n');
  await writeFile(join(signIn, 'BEHAVIOUR.md'), BEHAVIOUR);
  await writeFile(join(signIn, 'index.html'), INDEX);

  const plain = join(dir, 'rooms', 'plain');
  await mkdir(plain, { recursive: true });
  await writeFile(join(plain, 'BRIEF.md'), '---\ntitle: Plain\n---\n# Plain\n');
  await writeFile(join(plain, 'index.html'), '<h1>Plain — no promise is anchored here</h1>\n');

  if (withVendor) {
    const manifest = join(dir, 'vendor', 'acme');
    await mkdir(manifest, { recursive: true });
    await writeFile(join(manifest, 'MANIFEST.json'), JSON.stringify({ version: '5.3.8' }));
  }
  return dir;
}

/** One JSON-RPC round trip; returns the `result`, or throws the `error`. */
async function call(server, id, method, params) {
  const response = await server.handle({ jsonrpc: '2.0', id, method, params });
  assert.ok(response, `${method} should answer`);
  if (response.error)
    throw new Error(`${method}: ${response.error.code} ${response.error.message}`);
  return response.result;
}

/** A tool result's parsed payload, or its plain error text. */
async function tool(server, name, args) {
  const result = await call(server, 1, 'tools/call', { name, arguments: args });
  if (result.isError) return { isError: true, text: result.content[0].text };
  return result.structuredContent;
}

test('initialize, ping and the tool list', async () => {
  const dir = await layer();
  try {
    const server = await createMcpServer({ cwd: dir, version: '9.9.9' });
    const init = await call(server, 1, 'initialize', { protocolVersion: '2024-11-05' });
    assert.equal(init.protocolVersion, '2024-11-05'); // echo the client's version
    assert.equal(init.serverInfo.name, 'modelroom');
    assert.equal(init.serverInfo.version, '9.9.9');
    assert.deepEqual(init.capabilities.tools, { listChanged: false });

    assert.deepEqual(await call(server, 2, 'ping', {}), {});

    const { tools } = await call(server, 3, 'tools/list', {});
    assert.deepEqual(
      tools.map((t) => t.name),
      [
        'list_rooms',
        'get_room',
        'list_behaviours',
        'resolve_part',
        'get_doc',
        'get_design',
        'render_room',
      ],
    );
    assert.equal(
      tools.every((t) => typeof t.description === 'string' && t.inputSchema.type === 'object'),
      true,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('list_rooms, get_room and a room that marks no part', async () => {
  const dir = await layer();
  try {
    const server = await createMcpServer({ cwd: dir });

    const rooms = await tool(server, 'list_rooms', {});
    assert.equal(rooms.count, 2);
    assert.equal(rooms.kind, 'mock');
    const signIn = rooms.rooms.find((r) => r.name === 'sign-in');
    assert.equal(signIn.title, 'Sign in');
    assert.equal(signIn.status, 'draft');
    assert.deepEqual(signIn.tags, ['auth', 'form']);
    assert.equal(signIn.behaviours, 2);

    const detail = await tool(server, 'get_room', { room: 'sign-in' });
    assert.deepEqual(
      detail.parts.map((p) => p.part),
      ['password', 'submit'],
    );
    assert.equal(detail.docs.length, 3);
    assert.deepEqual(detail.notes, []);

    // No `data-part`: the room says so plainly, in the record and the tool.
    const plain = await tool(server, 'get_room', { room: 'plain' });
    assert.deepEqual(plain.parts, []);
    assert.match(plain.notes.join(' '), /marks no data-part/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('list_behaviours carries each promise with its anchor', async () => {
  const dir = await layer();
  try {
    const server = await createMcpServer({ cwd: dir });
    const result = await tool(server, 'list_behaviours', { room: 'sign-in' });
    assert.equal(result.count, 2);
    assert.deepEqual(result.behaviours, [
      {
        id: 'sign-in-1',
        part: 'submit',
        callout: 'Checks the details and signs in',
        scenario: 'correct credentials',
      },
      {
        id: 'sign-in-2',
        part: 'password',
        callout: 'Explains in one sentence why not',
        scenario: 'wrong credentials',
      },
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('resolve_part returns the element and the static styles contract', async () => {
  const dir = await layer();
  try {
    const server = await createMcpServer({ cwd: dir });
    const result = await tool(server, 'resolve_part', { room: 'sign-in', part: 'submit' });

    assert.equal(result.found, true);
    assert.equal(result.element.tag, 'button');
    assert.equal(result.element.selector, 'button.primary[data-part="submit"]');
    assert.equal(result.element.text, 'Sign in');

    // The contract: static, never a computed value.
    assert.equal(result.styles.mode, 'static');
    assert.equal(result.styles.computed, false);
    assert.equal(typeof result.styles.note, 'string');

    // The layer's tokens come from DESIGN.md when there is no design.css.
    assert.equal(result.styles.layer.source, 'DESIGN.md');
    assert.equal(result.styles.layer.tokens['--color-accent'], '#2563eb');

    // The stylesheets the room links, resolved against the room.
    assert.deepEqual(result.styles.stylesheets, [
      { href: '../../design.css', media: null, path: 'design.css', exists: false, tokens: {} },
    ]);
    assert.equal(result.styles.inline.length, 1);

    // An unknown part says what is there instead.
    const missing = await tool(server, 'resolve_part', { room: 'sign-in', part: 'nope' });
    assert.equal(missing.found, false);
    assert.equal(missing.element, null);
    assert.match(missing.note, /data-part="nope"/);
    assert.deepEqual(missing.availableParts, ['password', 'submit']);

    // A room with no mark at all.
    const plain = await tool(server, 'resolve_part', { room: 'plain', part: 'submit' });
    assert.equal(plain.found, false);
    assert.deepEqual(plain.availableParts, []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('design.css is preferred, and the vendor manifest is named', async () => {
  const dir = await layer({ withCss: true, withVendor: true });
  try {
    const server = await createMcpServer({ cwd: dir });
    const design = await tool(server, 'get_design', {});
    assert.equal(design.exists, true);
    assert.equal(design.tokenSource, 'design.css');
    assert.equal(design.tokens['--space-1'], '4px');
    assert.deepEqual(design.vendor, [{ name: 'acme', version: '5.3.8' }]);

    const part = await tool(server, 'resolve_part', { room: 'sign-in', part: 'submit' });
    assert.equal(part.styles.layer.source, 'design.css');
    assert.equal(part.styles.stylesheets[0].exists, true);
    assert.equal(part.styles.stylesheets[0].tokens['--space-1'], '4px');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('get_doc splits frontmatter; render_room is read-only', async () => {
  const dir = await layer();
  try {
    const server = await createMcpServer({ cwd: dir });
    const doc = await tool(server, 'get_doc', { room: 'sign-in', name: 'BRIEF.md' });
    assert.equal(doc.exists, true);
    assert.equal(doc.frontmatter.title, 'Sign in');
    assert.match(doc.body, /^# Sign in/);
    assert.match(doc.text, /status: draft/);

    const render = await tool(server, 'render_room', { room: 'sign-in' });
    assert.equal(render.stale, true); // no png yet, so it is behind
    assert.match(render.command, /render sign-in$/);
    assert.match(render.note, /read-only/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('resources: list, templates, read', async () => {
  const dir = await layer();
  try {
    const server = await createMcpServer({ cwd: dir });
    const { resources } = await call(server, 1, 'resources/list', {});
    const uris = new Set(resources.map((r) => r.uri));
    assert.ok(uris.has('modelroom://rooms'));
    assert.ok(uris.has('modelroom://design'));
    assert.ok(uris.has('modelroom://rooms/sign-in'));
    assert.ok(uris.has('modelroom://rooms/sign-in/behaviour'));

    const { resourceTemplates } = await call(server, 2, 'resources/templates/list', {});
    assert.deepEqual(
      resourceTemplates.map((t) => t.uriTemplate),
      ['modelroom://rooms/{room}', 'modelroom://rooms/{room}/behaviour'],
    );

    const rooms = await call(server, 3, 'resources/read', { uri: 'modelroom://rooms' });
    assert.equal(JSON.parse(rooms.contents[0].text).count, 2);
    assert.equal(rooms.contents[0].mimeType, 'application/json');

    const behaviour = await call(server, 4, 'resources/read', {
      uri: 'modelroom://rooms/sign-in/behaviour',
    });
    assert.equal(JSON.parse(behaviour.contents[0].text).count, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('errors are JSON-RPC errors where they belong and tool errors where they belong', async () => {
  const dir = await layer();
  try {
    const server = await createMcpServer({ cwd: dir });

    const bad = await server.handle('not an object');
    assert.equal(bad.error.code, -32600);

    const unknownMethod = await server.handle({ jsonrpc: '2.0', id: 1, method: 'nope' });
    assert.equal(unknownMethod.error.code, -32601);

    const unknownTool = await server.handle({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'nope', arguments: {} },
    });
    assert.equal(unknownTool.error.code, -32602);

    const unknownResource = await server.handle({
      jsonrpc: '2.0',
      id: 3,
      method: 'resources/read',
      params: { uri: 'modelroom://nope' },
    });
    assert.equal(unknownResource.error.code, -32602);

    // A domain failure is a tool result, not a protocol error.
    const missingRoom = await tool(server, 'get_room', { room: 'ghost' });
    assert.equal(missingRoom.isError, true);
    assert.match(missingRoom.text, /no such room: ghost/);

    const missingDoc = await tool(server, 'get_doc', { room: 'sign-in', name: 'NOPE.md' });
    assert.equal(missingDoc.isError, true);

    const noPart = await tool(server, 'resolve_part', { room: 'sign-in' });
    assert.equal(noPart.isError, true);
    assert.match(noPart.text, /missing required parameter: part/);

    // Notifications are acknowledged by silence.
    assert.equal(
      await server.handle({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      null,
    );
    assert.equal(await server.handle({ jsonrpc: '2.0', method: 'ping' }), null);
    assert.deepEqual(await call(server, 4, 'prompts/list', {}), { prompts: [] });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a layer without DESIGN.md, and a room without an artifact, say so', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mr-mcp-bare-'));
  try {
    await writeFile(
      join(dir, 'modelroom.json'),
      JSON.stringify({ root: '.', rooms: 'rooms', artifact: 'index.html', docs: ['BRIEF.md'] }) +
        '\n',
    );
    const bare = join(dir, 'rooms', 'bare');
    await mkdir(bare, { recursive: true });
    await writeFile(join(bare, 'BRIEF.md'), '---\ntitle: Bare\n---\n# Bare\n');
    const server = await createMcpServer({ cwd: dir });

    // No DESIGN.md: the design tool is honest about the gap, not empty.
    const design = await tool(server, 'get_design', {});
    assert.equal(design.exists, false);
    assert.equal(design.tokenSource, null);
    assert.match(design.note, /No DESIGN.md/);

    // No artifact: nothing to resolve, and the room record says why.
    const detail = await tool(server, 'get_room', { room: 'bare' });
    assert.match(detail.notes.join(' '), /no index.html/);
    const part = await tool(server, 'resolve_part', { room: 'bare', part: 'submit' });
    assert.equal(part.found, false);
    assert.deepEqual(part.styles.inline, []);
    assert.deepEqual(part.styles.stylesheets, []);

    // `initialize` without a version answers with the server's own.
    const init = await call(server, 1, 'initialize', {});
    assert.equal(typeof init.protocolVersion, 'string');

    // A notification for an unknown method is still silent, not an error line.
    assert.equal(await server.handle({ jsonrpc: '2.0', method: 'nope' }), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the stdio transport frames JSON-RPC lines and answers in kind', async () => {
  const dir = await layer();
  try {
    const input = new PassThrough();
    const output = new PassThrough();
    const chunks = [];
    output.on('data', (chunk) => chunks.push(String(chunk)));

    const done = serveMcp({ cwd: dir, input, output });
    input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n`);
    input.write('this is not json\n');
    input.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    input.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_rooms', arguments: {} } })}\n`,
    );
    input.end();
    await done;

    const replies = chunks
      .join('')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    // The notification produced no reply; the parse error and the two requests did.
    assert.equal(replies.length, 3);
    assert.equal(replies.find((r) => r.id === 1).result.serverInfo.name, 'modelroom');
    assert.equal(replies.find((r) => r.id === 2).result.structuredContent.count, 2);
    assert.equal(replies.find((r) => r.error?.code === -32700).id, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
