// modelroom — end-to-end checks
//
// Starts the server on a free port against this repo's config, then exercises the
// promises that matter: rooms are discovered, pages render, the served artifact is
// byte-identical, writes are restricted, and changes stream over SSE.

import { test, expect } from 'vitest';
import { createServer } from 'node:http';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createModelroom } from '../server/http.ts';

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function freePort() {
  return new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });
}

test('the server keeps its promises', async () => {
  const results = [];
  const check = (ok, label, extra = '') => {
    results.push({ ok: Boolean(ok), label, extra });
  };

  const port = await freePort();
  // Local state is a real file the server writes to; the checks below exercise
  // that write, so put the file back the way we found it when they are done.
  const statePath = join(pkgDir, '.modelroom', 'state.json');
  const stateBefore = await readFile(statePath, 'utf8').catch(() => null);
  // The update check is off for these runs: the tests never reach the network,
  // and the check's own test holds it to a stub.
  const app = await createModelroom({
    cwd: pkgDir,
    port,
    host: '127.0.0.1',
    checkForUpdates: false,
  });
  app.startWatching();
  const { url } = await app.listen();
  const room = 'sign-in';
  const base = url;

  try {
    const health = await fetch(`${base}/health`);
    check(health.status === 200 && (await health.text()) === 'ok', 'GET /health returns ok');

    const meta = await (await fetch(`${base}/api/meta`)).json();
    check(
      meta.lang === 'en' && meta.config?.lang === 'en',
      'GET /api/meta tells the UI which language to speak',
    );
    // The update notice is a note on this build's own version, and this run has
    // the check off — so it says nothing, and says so honestly.
    const pkg = JSON.parse(await readFile(join(pkgDir, 'package.json'), 'utf8'));
    check(
      meta.update?.current === pkg.version && meta.update.available === false,
      'the meta carries this build’s version and no invented update',
    );
    check(
      meta.update?.enabled === false && typeof meta.update.command === 'string',
      'a switched-off check says so, and still names how this project would update',
    );

    const rooms = await (await fetch(`${base}/api/rooms`)).json();
    check(
      rooms.count >= 1 && rooms.rooms.some((r) => r.name === room),
      `GET /api/rooms finds "${room}"`,
    );
    check(
      typeof rooms.update?.command === 'string' && rooms.update.command.includes('modelroom'),
      'the room list carries the update notice, in this project’s own manager',
    );
    const info = rooms.rooms.find((r) => r.name === room);
    check(info?.status === 'draft', 'room status is read from the BRIEF.md frontmatter');
    check(
      Array.isArray(info?.behaviours) && info.behaviours.length >= 2,
      'the room carries its parsed behaviours',
    );
    check(
      info.behaviours.every(
        (b) => typeof b.id === 'string' && 'part' in b && 'callout' in b && 'scenario' in b,
      ),
      'every behaviour names its part and callout',
    );
    check(!('bodyText' in info), 'the public room payload does not ship the body');
    check(
      rooms.rooms.every((r) => !('running' in r)),
      'the room list carries no running flag any more',
    );
    check(
      Array.isArray(rooms.facets) && rooms.facets.some((f) => f.key === 'tags'),
      'the API derives facets from the records',
    );
    check(
      rooms.facets.every((f) => ['radio', 'select', 'checkboxes'].includes(f.control)),
      'every facet has a control',
    );

    const search = await (
      await fetch(`${base}/api/search?q=${encodeURIComponent('front door')}`)
    ).json();
    const hit = search.hits?.find((h) => h.name === room);
    check(
      Boolean(hit) && hit.snippets.length > 0,
      'GET /api/search finds the room and returns a snippet',
    );
    check(typeof hit?.snippets[0]?.line === 'number', 'the snippet carries a line number');

    const miss = await (await fetch(`${base}/api/search?q=zzzz-no-such-room`)).json();
    check(miss.hits.length === 0, 'GET /api/search returns nothing for a missing term');

    const dash = await fetch(`${base}/`);
    const dashHtml = await dash.text();
    check(
      dash.status === 200 && dashHtml.includes('data-app="dashboard"'),
      'GET / serves the dashboard shell',
    );

    const roomPage = await fetch(`${base}/rooms/${room}`);
    const roomHtml = await roomPage.text();
    check(
      roomPage.status === 200 &&
        roomHtml.includes('id="root"') &&
        roomHtml.includes('/web/assets/app.js'),
      'GET /rooms/<name> serves the workspace shell',
    );

    const oldRoomPage = await fetch(`${base}/room/${room}`, { redirect: 'manual' });
    check(
      oldRoomPage.status === 302 && oldRoomPage.headers.get('location') === `/rooms/${room}`,
      'GET /room/<name> redirects to /rooms/<name>',
    );

    const bundle = await fetch(`${base}/web/assets/app.js`);
    check(
      bundle.status === 200 && (bundle.headers.get('content-type') ?? '').includes('javascript'),
      'the room UI bundle is served as JavaScript',
    );

    const settings = await fetch(`${base}/settings`);
    check(settings.status === 404, 'GET /settings is a 404 — there is no settings page');

    const raw = await fetch(`${base}/files/${rooms.config.rooms}/${room}/${rooms.config.artifact}`);
    const disk = await readFile(join(pkgDir, rooms.config.rooms, room, rooms.config.artifact));
    const served = Buffer.from(await raw.arrayBuffer());
    check(
      raw.status === 200 && Buffer.compare(served, disk) === 0,
      'served artifact is byte-identical to disk',
    );

    const traversal = await fetch(`${base}/files/..%2f..%2f..%2fetc%2fpasswd`);
    check(traversal.status === 403, 'path traversal outside root is refused');

    const escape = await fetch(`${base}/files/%2e%2e%2fpackage.json`);
    check(escape.status === 403, 'escaping above the root is refused');

    const dotfile = await fetch(`${base}/files/.env`);
    check(dotfile.status === 403, 'dotfiles (secrets, .git, .modelroom) are not served');

    const docGet = await fetch(`${base}/api/doc?room=${room}&name=BRIEF.md`);
    const docBody = await docGet.json();
    check(
      docGet.status === 200 && typeof docBody.text === 'string' && docBody.text.includes('Sign in'),
      'GET /api/doc returns a room doc',
    );

    check(
      typeof docBody.hash === 'string' && docBody.hash.length > 0,
      'GET /api/doc returns a content hash',
    );

    // There is no write route any more: the browser never writes a room.
    const noWrite = await fetch(`${base}/api/doc`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ room, name: 'BRIEF.md', text: 'nope' }),
    });
    check(noWrite.status === 405 || noWrite.status === 404, 'PUT /api/doc is gone (405/404)');

    // SSE: a room file change must stream to connected clients
    const briefPath = join(pkgDir, rooms.config.rooms, room, 'BRIEF.md');
    const seen = await new Promise((resolveEvents) => {
      const controller = new AbortController();
      const events = [];
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        try {
          controller.abort();
        } catch {
          /* already gone */
        }
        resolveEvents(events.join(''));
      };
      const timer = setTimeout(finish, 5000);
      void (async () => {
        try {
          const stream = await fetch(`${base}/events`, { signal: controller.signal });
          const reader = stream.body.getReader();
          const decoder = new TextDecoder();
          setTimeout(async () => {
            try {
              await writeFile(briefPath, await readFile(briefPath));
            } catch {
              /* ignore */
            }
          }, 400);
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            events.push(decoder.decode(value));
            if (/event: change/.test(events.join(''))) {
              clearTimeout(timer);
              return finish();
            }
          }
        } catch {
          /* aborted */
        }
        clearTimeout(timer);
        finish();
      })();
    });
    check(/event: change/.test(seen), 'a room file change streams over SSE');
    check(/event: hello/.test(seen), 'SSE greets on connect');

    // The room API no longer carries a session, and the chat/session/settings
    // routes are gone with the agent runtime.
    const roomApi = await (await fetch(`${base}/api/room?room=${room}`)).json();
    check(!('session' in roomApi), 'GET /api/room does not carry a session');
    const chat = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ room, prompt: 'hi' }),
    });
    check(chat.status === 404, 'POST /api/chat is gone (404)');
    const session = await fetch(`${base}/api/session?room=${room}`);
    check(session.status === 404, 'GET /api/session is gone (404)');
    const settingsPost = await fetch(`${base}/api/settings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'x' }),
    });
    check(settingsPost.status === 404, 'POST /api/settings is gone (404)');
  } finally {
    await app.close();
    if (stateBefore !== null) await writeFile(statePath, stateBefore);
    else await rm(statePath, { force: true });
  }

  for (const r of results) {
    expect(r.ok, `${r.label}${r.extra ? ' — ' + r.extra : ''}`).toBe(true);
  }
});
