// modelroom — browser verification for the tool UI.
//
// Starts the server against this repo's config, drives the four pages in
// Chromium, and answers the questions a build cannot:
//
//   · does every page load with an empty console (regression)
//   · does axe find any critical or serious violation (accessibility)
//   · does the filter narrow 1000 candidates promptly, and can it be driven
//     with the keyboard alone (the migration's acceptance criteria)
//
// Screenshots land in `.modelroom/verify/` (git-ignored, local only).
//
//   node scripts/verify-ui.mjs [--headed]

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { readFile } from 'node:fs/promises';
import { createModelroom } from '../server/http.ts';
import { captureReadmeShots } from './readme-shots.mjs';

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(pkgDir, '.modelroom', 'verify');
const axeSource = await readFile(join(pkgDir, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');

const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });

const report = { pages: [], filter: {}, failures: [] };
const results = [];
const check = (ok, label, extra = '') => {
  results.push({ ok: Boolean(ok), label, extra });
  if (!ok) report.failures.push(label);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? ` — ${extra}` : ''}`);
};

/** `rgb(…)` / `rgba(…)` → [r, g, b], or null when it is not a colour. */
const parseRgb = (value) => {
  const parts = /rgba?\(([^)]+)\)/.exec(value ?? '');
  if (!parts) return null;
  const channels = parts[1]
    .split(/[,\s/]+/)
    .slice(0, 3)
    .map(Number);
  return channels.length === 3 && channels.every(Number.isFinite) ? channels : null;
};

/** WCAG relative luminance. */
const luminance = ([r, g, b]) => {
  const channel = (value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

/** The WCAG contrast ratio of two colours, or 0 when one of them is unreadable. */
const contrastRatio = (a, b) => {
  const [first, second] = [parseRgb(a), parseRgb(b)];
  if (!first || !second) return 0;
  const [hi, lo] = [luminance(first), luminance(second)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// A browser action that never returns, or a socket that will not close, must
// fail the pass rather than hang CI. The timer fires only if the process is
// still alive at the deadline; a normal run reaches `process.exit` first.
const watchdog = setTimeout(
  () => {
    console.error('verify-ui: timed out after 8 minutes');
    process.exit(1);
  },
  8 * 60 * 1000,
);
watchdog.unref();

const port = await freePort();
// The update check is off: this pass is about the pixels and the console, and it
// must not depend on the registry being reachable.
const app = await createModelroom({
  cwd: pkgDir,
  port,
  host: '127.0.0.1',
  checkForUpdates: false,
});
app.startWatching();
const { url } = await app.listen();
await mkdir(outDir, { recursive: true });

const { chromium } = await import('playwright');
const browser = await chromium.launch({ headless: !process.argv.includes('--headed') });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: 'light',
});

const PAGES = [
  { name: 'dashboard', path: '/' },
  { name: 'room', path: '/rooms/sign-in' },
  { name: 'kit', path: '/web/kit.html' },
];

try {
  for (const entry of PAGES) {
    const page = await context.newPage();
    const consoleErrors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(String(error)));

    await page.goto(`${url}${entry.path}`, { waitUntil: 'networkidle' });
    // The shells render React on the client; wait for the app, not just the HTML.
    await page.waitForTimeout(400);

    await page.screenshot({ path: join(outDir, `${entry.name}.png`), fullPage: false });

    await page.addScriptTag({ content: axeSource });
    const axe = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        resultTypes: ['violations'],
      });
      return result.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        nodes: violation.nodes.length,
      }));
    });
    const serious = axe.filter((v) => v.impact === 'critical' || v.impact === 'serious');

    report.pages.push({
      name: entry.name,
      path: entry.path,
      consoleErrors,
      violations: axe,
      serious: serious.length,
    });

    check(consoleErrors.length === 0, `${entry.name}: console is clean`, consoleErrors.join(' | '));
    check(
      serious.length === 0,
      `${entry.name}: axe has no critical/serious violations`,
      serious.map((v) => `${v.id}(${v.impact}×${v.nodes})`).join(', ') ||
        `${axe.length} minor violation(s)`,
    );
    await page.close();
  }

  // ── the theme switch ──────────────────────────────────────────────────────
  const themePage = await context.newPage();
  const themeErrors = [];
  themePage.on('console', (message) => {
    if (message.type() === 'error') themeErrors.push(message.text());
  });
  themePage.on('pageerror', (error) => themeErrors.push(String(error)));
  await themePage.goto(`${url}/`, { waitUntil: 'networkidle' });
  await themePage.waitForTimeout(300);

  const scheme = () =>
    themePage.evaluate(() => document.documentElement.getAttribute('data-mantine-color-scheme'));

  const lightScheme = await scheme();
  await themePage.getByRole('button', { name: 'Dark theme' }).click();
  await themePage.waitForTimeout(250);
  const darkScheme = await scheme();
  await themePage.screenshot({ path: join(outDir, 'dashboard-dark.png') });
  check(
    lightScheme === 'light' && darkScheme === 'dark',
    `theme: the switch flips the colour scheme (${lightScheme} → ${darkScheme})`,
  );

  await themePage.reload({ waitUntil: 'networkidle' });
  const afterReload = await scheme();
  check(afterReload === 'dark', 'theme: the choice survives a reload', String(afterReload));
  check(
    themeErrors.length === 0,
    'theme: console is clean across the switch',
    themeErrors.join(' | '),
  );
  await themePage.close();

  // ── the artifact panel: maximise, and Escape to leave ─────────────────────
  const artifactPage = await context.newPage();
  const artifactErrors = [];
  artifactPage.on('console', (message) => {
    if (message.type() === 'error') artifactErrors.push(message.text());
  });
  artifactPage.on('pageerror', (error) => artifactErrors.push(String(error)));
  await artifactPage.goto(`${url}/rooms/sign-in`, { waitUntil: 'networkidle' });
  await artifactPage.waitForTimeout(600);

  const stagePosition = () =>
    artifactPage.evaluate(() =>
      [...document.querySelectorAll('.mr-scroll')].some(
        (el) => getComputedStyle(el).position === 'fixed',
      ),
    );

  check(!(await stagePosition()), 'artifact: the stage starts in the layout');
  await artifactPage.getByRole('button', { name: 'Maximize' }).click();
  await artifactPage.waitForTimeout(300);
  check(await stagePosition(), 'artifact: maximise fills the view');
  await artifactPage.screenshot({ path: join(outDir, 'artifact-maximized.png') });

  await artifactPage.keyboard.press('Escape');
  await artifactPage.waitForTimeout(300);
  check(!(await stagePosition()), 'artifact: Escape leaves the maximised view');

  // The room is one surface now: a framed mock with callouts, and a rail. There
  // is no chat and no tabs.
  check((await artifactPage.locator('.mr-frame').count()) >= 1, 'room: a device frame is drawn');
  check(
    (await artifactPage.locator('.mr-marker').count()) >= 1,
    'room: the behaviour markers render over the artifact',
  );
  check((await artifactPage.getByRole('tab').count()) === 0, 'room: there are no tabs any more');
  check(
    (await artifactPage.locator('.mr-rail').count()) === 1,
    'room: the brief · spec · behaviour rail is present',
  );

  const specScrolls = await artifactPage
    .locator('.mr-spec-box')
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return style.overflowY === 'auto' || style.overflowY === 'scroll';
    });
  check(specScrolls, 'room: the spec box scrolls in its own box');

  // Pointing at a marker lights its row in the rail, and the other way round.
  await artifactPage.locator('.mr-marker-dot').first().hover();
  await artifactPage.waitForTimeout(200);
  check(
    (await artifactPage.locator('.mr-behaviour-row-lit').count()) >= 1,
    'room: hovering a marker lights its rail row',
  );
  await artifactPage.locator('.mr-behaviour-row').first().hover();
  await artifactPage.waitForTimeout(200);
  check(
    (await artifactPage.locator('.mr-marker-lit').count()) >= 1,
    'room: hovering a rail row lights its marker',
  );

  // The view mode: `spec` shows the behaviour, `mock` is the screen alone.
  await artifactPage.locator('[aria-label="View"]').getByText('Mock', { exact: true }).click();
  await artifactPage.waitForTimeout(300);
  check(
    (await artifactPage.locator('.mr-marker').count()) === 0,
    'room: Mock mode hides the behaviour markers',
  );
  await artifactPage.locator('[aria-label="View"]').getByText('Spec', { exact: true }).click();
  await artifactPage.waitForTimeout(300);
  check(
    (await artifactPage.locator('.mr-marker').count()) >= 1,
    'room: Spec mode brings them back',
  );

  // The device picker switches the frame. The registry is seven devices now, so
  // the picker is a Select rather than a segmented control: open it, then choose.
  const frameKind = () => artifactPage.locator('.mr-frame').first().getAttribute('data-frame');
  const beforeFrame = await frameKind();
  await artifactPage.getByRole('combobox', { name: 'Device' }).click();
  await artifactPage.getByRole('option', { name: 'sp 390×844', exact: true }).click();
  await artifactPage.waitForTimeout(300);
  const afterFrame = await frameKind();
  check(
    beforeFrame !== afterFrame && afterFrame === 'phone',
    `room: the device picker switches the frame (${beforeFrame} → ${afterFrame})`,
  );
  await artifactPage.screenshot({ path: join(outDir, 'room-surface.png') });

  // ── the callouts: names, focus, contrast, and a clean Mock ────────────────
  // The marker over the artifact is a labelled button; its rail row is a button
  // named by its content. The two announce the same name. The lit line and marker
  // are the danger colour, held against the panel they are drawn on — the same
  // 3:1 shape as the flow-wire check above. axe then runs over the room with the
  // callouts in hand, in both modes and both colour schemes.
  const names = await artifactPage.evaluate(() => ({
    markers: [...document.querySelectorAll('.mr-marker-dot')].map((el) => ({
      tag: el.tagName,
      label: el.getAttribute('aria-label'),
    })),
    rows: document.querySelectorAll('.mr-behaviour-row').length,
  }));

  check(
    names.markers.length >= 1 && names.markers.every((m) => m.tag === 'BUTTON' && m.label),
    `callouts: every marker is a labelled button (${names.markers.length})`,
  );

  // The rail row is named by its own content; the marker carries that same name.
  // Ask the browser for the row's accessible name and hold it against the label.
  const rowsNamed = await Promise.all(
    names.markers.map((m) =>
      artifactPage.locator('.mr-rail').getByRole('button', { name: m.label, exact: true }).count(),
    ),
  );
  check(
    names.rows >= 1 && rowsNamed.every((count) => count >= 1),
    'callouts: a marker and its rail row are announced as the same thing',
    names.markers.map((m) => m.label).join(' | '),
  );

  const focusable = await artifactPage.evaluate(() => {
    const marker = document.querySelector('.mr-marker-dot');
    const row = document.querySelector('.mr-behaviour-row');
    const out = { marker: false, row: false };
    if (marker) {
      marker.focus();
      out.marker = document.activeElement === marker && marker.tabIndex >= 0;
    }
    if (row) {
      row.focus();
      out.row = document.activeElement === row && row.tabIndex >= 0;
    }
    return out;
  });
  check(
    focusable.marker && focusable.row,
    'callouts: the marker and the rail row both take keyboard focus',
  );

  // The lit line and marker, and the panel behind them. `--mr-page` is what both
  // the stage and the rail are painted with, so it is the panel to hold them to.
  const calloutColours = () =>
    artifactPage.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--mr-page)';
      document.body.appendChild(probe);
      const panel = getComputedStyle(probe).color;
      probe.remove();
      const line = document.querySelector('.mr-connector-lit');
      const marker = document.querySelector('.mr-marker-lit .mr-marker-dot');
      return {
        panel,
        line: line ? getComputedStyle(line).stroke : null,
        marker: marker ? getComputedStyle(marker).backgroundColor : null,
      };
    });

  // The theme choice is remembered per browser, so a page opened after the theme
  // check above may already be dark: set the scheme rather than assuming it.
  const setScheme = async (name) => {
    const current = await artifactPage.evaluate(() =>
      document.documentElement.getAttribute('data-mantine-color-scheme'),
    );
    if (current !== name) {
      await artifactPage
        .getByRole('button', { name: name === 'dark' ? 'Dark theme' : 'Light theme' })
        .click();
      await artifactPage.waitForTimeout(250);
    }
  };

  const litCallouts = async (schemeName) => {
    await setScheme(schemeName);
    await artifactPage.locator('.mr-marker-dot').first().hover();
    await artifactPage.waitForTimeout(300);
    const colours = await calloutColours();
    const line = contrastRatio(colours.line, colours.panel);
    const marker = contrastRatio(colours.marker, colours.panel);
    check(
      line >= 3,
      `callouts: the lit line clears 3:1 on the panel (${schemeName}, ${line.toFixed(2)}:1)`,
      `${colours.line} on ${colours.panel}`,
    );
    check(
      marker >= 3,
      `callouts: the lit marker clears 3:1 on the panel (${schemeName}, ${marker.toFixed(2)}:1)`,
      `${colours.marker} on ${colours.panel}`,
    );
  };

  await artifactPage.locator('.mr-marker-dot').first().hover();
  await artifactPage.waitForTimeout(300);
  check(
    (await artifactPage.locator('.mr-connector').count()) >= 1 &&
      (await artifactPage.locator('.mr-connectors').first().getAttribute('aria-hidden')) === 'true',
    'callouts: the leader lines are decorative (aria-hidden)',
  );

  await litCallouts('light');
  await litCallouts('dark');
  await setScheme('light');

  await artifactPage.addScriptTag({ content: axeSource });
  const axeRoom = () =>
    artifactPage.evaluate(async () => {
      const result = await window.axe.run(document, { resultTypes: ['violations'] });
      return result.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.length,
      }));
    });

  for (const schemeName of ['light', 'dark']) {
    await setScheme(schemeName);
    for (const mode of ['Spec', 'Mock']) {
      await artifactPage.locator('[aria-label="View"]').getByText(mode, { exact: true }).click();
      await artifactPage.waitForTimeout(300);
      const violations = await axeRoom();
      const serious = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
      check(
        serious.length === 0,
        `callouts: the room passes axe with callouts ${mode.toLowerCase()} (${schemeName})`,
        serious.map((v) => `${v.id}(${v.impact}×${v.nodes})`).join(', ') ||
          `${violations.length} minor violation(s)`,
      );
    }
  }

  // Mock must leave a clean document: no marker or line left behind to focus.
  await artifactPage.locator('[aria-label="View"]').getByText('Mock', { exact: true }).click();
  await artifactPage.waitForTimeout(300);
  const mockLeftovers = await artifactPage.evaluate(() => ({
    markers: document.querySelectorAll('.mr-marker').length,
    dots: document.querySelectorAll('.mr-marker-dot').length,
    connectors: document.querySelectorAll('.mr-connector').length,
  }));
  check(
    mockLeftovers.markers === 0 && mockLeftovers.dots === 0 && mockLeftovers.connectors === 0,
    'callouts: Mock leaves no hidden-but-focusable marker behind',
    JSON.stringify(mockLeftovers),
  );

  check(
    artifactErrors.length === 0,
    'artifact panel: console is clean',
    artifactErrors.join(' | '),
  );
  await artifactPage.close();

  // ── the filter, on the workshop's 1000 candidates ─────────────────────────
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  await page.goto(`${url}/web/kit.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  const input = page.locator('input[aria-label="component filter"]');
  check((await input.count()) === 1, 'filter: the virtualised control is on the page');

  check(
    (await input.getAttribute('role')) === 'combobox',
    'filter: the target is role=combobox',
    String(await input.getAttribute('role')),
  );

  await input.click();
  await page.waitForTimeout(150);
  check(
    (await input.getAttribute('aria-expanded')) === 'true',
    'filter: aria-expanded is true while open',
  );
  await page.screenshot({ path: join(outDir, 'filter-open.png') });

  // One character in, measured from the input event to the next paint — the
  // acceptance criterion is "reflected within 200ms".
  await page.evaluate(() => {
    const el = document.querySelector('input[aria-label="component filter"]');
    el.addEventListener(
      'input',
      () => {
        window.filterInputAt = performance.now();
      },
      { once: true, capture: true },
    );
  });

  await input.press('4');

  const narrowMs = await page.evaluate(async () => {
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    return Math.round(performance.now() - window.filterInputAt);
  });
  report.filter.narrowMs = narrowMs;
  check(narrowMs < 200, `filter: 1 character narrows 1000 candidates in ${narrowMs}ms`, '< 200ms');

  // Narrow to a single candidate, the same way a person would finish typing.
  await input.fill('0042');
  await page.waitForTimeout(120);

  const optionCount = await input.evaluate((field) => {
    const listId = field.getAttribute('aria-controls');
    const list = listId ? document.getElementById(listId) : null;
    return list ? list.querySelectorAll('[role="option"]').length : -1;
  });
  check(optionCount === 1, `filter: only matching options are rendered (${optionCount})`);

  // Keyboard: ↓ moves, Enter selects, and the chip list follows.
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(50);
  const active = await input.getAttribute('aria-activedescendant');
  check(Boolean(active), 'filter: ArrowDown sets aria-activedescendant', String(active));

  await page.keyboard.press('Enter');
  await page.waitForTimeout(120);
  const chip = page.getByText('component-0042', { exact: true });
  check((await chip.count()) >= 1, 'filter: Enter selects the option and a chip appears');
  await page.screenshot({ path: join(outDir, 'filter-selected.png') });

  // Backspace on an empty search removes the last chip.
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(120);
  check(
    (await page.getByText('component-0042', { exact: true }).count()) === 0,
    'filter: Backspace on an empty search removes the chip',
  );

  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  check(
    (await input.getAttribute('aria-expanded')) === 'false',
    'filter: Escape closes the dropdown',
  );

  check(consoleErrors.length === 0, 'filter: console is clean', consoleErrors.join(' | '));

  await page.screenshot({ path: join(outDir, 'filter-closed.png') });
  await page.close();
  // ── a filter survives a reload ────────────────────────────────────────────
  const urlPage = await context.newPage();
  const urlErrors = [];
  urlPage.on('console', (message) => {
    if (message.type() === 'error') urlErrors.push(message.text());
  });
  urlPage.on('pageerror', (error) => urlErrors.push(String(error)));
  await urlPage.goto(`${url}/`, { waitUntil: 'networkidle' });
  await urlPage.waitForTimeout(400);

  // Pick a value through the facet control, then look at the address bar.
  await urlPage.getByLabel('tags').click();
  await urlPage.waitForTimeout(200);
  await urlPage.getByRole('option', { name: /^auth/ }).click();
  await urlPage.waitForTimeout(250);

  const query = urlPage.url().replace(url, '');
  check(query.includes('f.tags=auth'), `filter: the choice lands in the URL`, query);

  await urlPage.reload({ waitUntil: 'networkidle' });
  await urlPage.waitForTimeout(400);
  check(
    (await urlPage.getByText('tags: auth').count()) >= 1,
    'filter: the choice is re-applied after a reload',
  );
  check(urlErrors.length === 0, 'filter on the dashboard: console is clean', urlErrors.join(' | '));
  await urlPage.close();

  // ── the app tabs, the flow view, sort, and a filter that survives a trip ───
  // A throwaway project with several apps and a `next` chain: the repo's own
  // example is a single room, so this is where the derived views get exercised.
  const fixture = await mkdtemp(join(tmpdir(), 'mr-verify-'));
  let flowApp = null;
  try {
    await writeFile(
      join(fixture, 'modelroom.json'),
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
    const writeRoom = async (name, fields) => {
      const dir = join(fixture, 'rooms', name);
      await mkdir(dir, { recursive: true });
      const fm = Object.entries(fields)
        .map(([key, value]) =>
          Array.isArray(value) ? `${key}: [${value.join(', ')}]` : `${key}: ${value}`,
        )
        .join('\n');
      await writeFile(join(dir, 'BRIEF.md'), `---\n${fm}\n---\n# ${name}\n`);
    };
    await writeRoom('login', {
      title: 'Login',
      app: 'user',
      next: 'top',
      frame: 'phone',
      tags: ['auth'],
    });
    await writeRoom('top', { title: 'Top', app: 'user', next: 'detail', tags: ['auth', 'form'] });
    await writeRoom('detail', { title: 'Detail', app: 'user' });
    await writeRoom('admin-home', { title: 'Admin home', app: 'admin', next: 'reports' });
    await writeRoom('reports', { title: 'Reports', app: 'admin' });
    await writeRoom('legacy', { title: 'Legacy', app: 'user-legacy', updated_at: '2030-01-01' });
    await writeRoom('orphan', { title: 'Orphan' });

    flowApp = await createModelroom({
      cwd: fixture,
      port: await freePort(),
      host: '127.0.0.1',
      checkForUpdates: false,
    });
    // The doc diff waits on the file watcher's `change` event.
    flowApp.startWatching();
    const flowUrl = (await flowApp.listen()).url;

    const flowPage = await context.newPage();
    const flowErrors = [];
    flowPage.on('console', (message) => {
      if (message.type() === 'error') flowErrors.push(message.text());
    });
    flowPage.on('pageerror', (error) => flowErrors.push(String(error)));
    await flowPage.goto(`${flowUrl}/`, { waitUntil: 'networkidle' });
    await flowPage.waitForTimeout(500);
    await flowPage.screenshot({ path: join(outDir, 'flow-dashboard.png') });

    // The app tabs: name order, with All first.
    check(
      (await flowPage.getByRole('tab', { name: 'user', exact: true }).count()) === 1,
      'app tabs: the user tab is present',
    );
    check(
      (await flowPage.getByRole('tab', { name: 'admin', exact: true }).count()) === 1,
      'app tabs: the admin tab is present',
    );
    check(
      (await flowPage.getByRole('tab', { name: 'user-legacy', exact: true }).count()) === 1,
      'app tabs: the user-legacy tab is present',
    );

    await flowPage.getByRole('tab', { name: 'user', exact: true }).click();
    await flowPage.waitForTimeout(300);
    check(
      (await flowPage.getByText('rooms/login', { exact: true }).count()) >= 1,
      'app tabs: the user tab shows its rooms',
    );
    check(
      (await flowPage.getByText('rooms/reports', { exact: true }).count()) === 0,
      'app tabs: another app’s room is hidden',
    );
    check(
      flowPage.url().includes('app=user'),
      'app tabs: the choice lands in the URL',
      flowPage.url(),
    );

    // The flow view: React Flow draws the user app's three screens and two edges.
    await flowPage.getByText('Flow', { exact: true }).click();
    await flowPage.waitForTimeout(500);
    check((await flowPage.locator('.react-flow').count()) >= 1, 'flow: the canvas is rendered');
    const userNodes = await flowPage.locator('.react-flow__node').count();
    const userEdges = await flowPage.locator('.react-flow__edge').count();
    check(userNodes === 3, `flow: the user app draws its 3 screens (${userNodes})`);
    check(userEdges === 2, `flow: the user app draws its 2 transitions (${userEdges})`);
    check(
      (await flowPage.locator('.react-flow__arrowhead polyline.arrowclosed').count()) >= 1,
      'flow: the transitions are drawn with an arrowhead',
    );
    await flowPage.screenshot({ path: join(outDir, 'flow-user.png') });

    // The wires have to read as lines, in both schemes. `--xy-edge-stroke` is a
    // custom property pointing at `--mr-flow-edge`, so ask a probe element which
    // colour it resolves to and hold it against the canvas it is drawn on: 3:1
    // is the non-text contrast floor, and this is the check that fails when the
    // edges are painted in the card border again.
    const wireOnPanel = () =>
      flowPage.evaluate(() => {
        const flow = document.querySelector('.mr-flow');
        const probe = document.createElement('span');
        probe.style.color = 'var(--xy-edge-stroke)';
        flow.appendChild(probe);
        const edge = getComputedStyle(probe).color;
        probe.remove();
        const canvas = flow.querySelector('.react-flow');
        const path = flow.querySelector('.react-flow__edge-path');
        return {
          edge,
          panel: getComputedStyle(canvas).backgroundColor,
          width: path ? getComputedStyle(path).strokeWidth : '0px',
        };
      });

    const lightWire = await wireOnPanel();
    const lightRatio = contrastRatio(lightWire.edge, lightWire.panel);
    check(
      lightRatio >= 3,
      `flow: the wires clear 3:1 on the panel (light, ${lightRatio.toFixed(2)}:1)`,
      `${lightWire.edge} on ${lightWire.panel}`,
    );
    check(
      Number.parseFloat(lightWire.width) >= 2,
      `flow: the wires are drawn at 2px or more (${lightWire.width})`,
    );

    await flowPage.getByRole('button', { name: 'Dark theme' }).click();
    await flowPage.waitForTimeout(300);
    await flowPage.screenshot({ path: join(outDir, 'flow-user-dark.png') });
    const darkWire = await wireOnPanel();
    const darkRatio = contrastRatio(darkWire.edge, darkWire.panel);
    check(
      darkRatio >= 3,
      `flow: the wires clear 3:1 on the panel (dark, ${darkRatio.toFixed(2)}:1)`,
      `${darkWire.edge} on ${darkWire.panel}`,
    );
    await flowPage.getByRole('button', { name: 'Light theme' }).click();
    await flowPage.waitForTimeout(200);

    // A flow node previews the room without leaving the graph; the drawer's own
    // button is the way through to the room.
    await flowPage.locator('.react-flow__node', { hasText: 'Login' }).first().click();
    await flowPage.waitForTimeout(600);
    const flowDrawer = flowPage.getByRole('dialog');
    check((await flowDrawer.count()) === 1, 'flow: clicking a node opens the preview');
    check(
      new URL(flowPage.url()).pathname === '/',
      'flow: the preview does not navigate',
      flowPage.url(),
    );
    check(
      (await flowDrawer.getByRole('link', { name: 'Open room' }).count()) === 1,
      'flow: the preview links to the room',
    );
    check(
      (await flowDrawer.locator('.mr-rail').count()) >= 1,
      'flow: the preview shows the room rail',
    );
    await flowPage.screenshot({ path: join(outDir, 'preview-open.png') });
    await flowPage.keyboard.press('Escape');
    await flowPage.waitForTimeout(400);
    check((await flowDrawer.count()) === 0, 'flow: Escape closes the preview');

    // "All" stacks every app: 7 screens, 3 transitions.
    await flowPage.getByRole('tab', { name: 'All' }).click();
    await flowPage.waitForTimeout(500);
    const allNodes = await flowPage.locator('.react-flow__node').count();
    const allEdges = await flowPage.locator('.react-flow__edge').count();
    check(allNodes === 7, `flow: "all" draws every app’s screens (${allNodes})`);
    check(allEdges === 3, `flow: "all" draws every transition (${allEdges})`);

    // Back to the grid; the sort choice lands in the URL and orders the cards.
    await flowPage.getByText('Grid', { exact: true }).click();
    await flowPage.waitForTimeout(300);
    const firstCard = () =>
      flowPage.locator('main a[href^="/rooms/"]').first().getAttribute('href');

    await flowPage.getByText('Name', { exact: true }).click();
    await flowPage.waitForTimeout(300);
    check(
      flowPage.url().includes('sort=name'),
      'sort: the choice lands in the URL',
      flowPage.url(),
    );
    const nameFirst = await firstCard();
    check(nameFirst === '/rooms/admin-home', 'sort: name orders the cards', String(nameFirst));

    await flowPage.getByText('Updated', { exact: true }).click();
    await flowPage.waitForTimeout(300);
    const updatedFirst = await firstCard();
    check(
      updatedFirst === '/rooms/legacy',
      'sort: updated puts the newest first (updated_at)',
      String(updatedFirst),
    );

    // A card previews the room beside the list; the drawer's own button is the way
    // in, and the list is still there when the drawer closes.
    await flowPage.locator('main a[href="/rooms/login"]').first().click();
    await flowPage.waitForTimeout(600);
    const gridDrawer = flowPage.getByRole('dialog');
    check((await gridDrawer.count()) === 1, 'grid: clicking a card opens the preview');
    check(
      new URL(flowPage.url()).pathname === '/',
      'grid: the preview does not navigate',
      flowPage.url(),
    );
    check(
      (await gridDrawer.locator('.mr-rail').count()) >= 1,
      'grid: the preview shows the room rail',
    );
    await flowPage.keyboard.press('Escape');
    await flowPage.waitForTimeout(400);
    check((await gridDrawer.count()) === 0, 'grid: Escape closes the preview');

    // The app tab and a tag filter both survive a room → back trip.
    await flowPage.getByRole('tab', { name: 'user', exact: true }).click();
    await flowPage.waitForTimeout(300);
    check(
      flowPage.url().includes('app=user'),
      'persist: the app tab is in the URL',
      flowPage.url(),
    );

    await flowPage.getByLabel('tags').click();
    await flowPage.waitForTimeout(200);
    await flowPage.getByRole('option', { name: /^auth/ }).click();
    await flowPage.waitForTimeout(250);
    check(
      flowPage.url().includes('f.tags=auth'),
      'persist: the tag filter is in the URL',
      flowPage.url(),
    );

    await flowPage.locator('a[href="/rooms/login"][aria-label="Open room"]').click();
    await flowPage.waitForURL(/\/rooms\/login/);
    await flowPage.waitForTimeout(400);
    await flowPage.getByRole('link', { name: 'Rooms' }).click();
    await flowPage.waitForURL((u) => new URL(u).pathname === '/');
    await flowPage.waitForTimeout(500);
    check(
      (await flowPage.getByText('tags: auth').count()) >= 1,
      'persist: the tag filter survives room → back',
    );
    check(
      flowPage.url().includes('app=user'),
      'persist: the app tab survives room → back',
      flowPage.url(),
    );
    check(
      (await flowPage
        .getByRole('tab', { name: 'user', exact: true })
        .getAttribute('aria-selected')) === 'true',
      'persist: the user tab is still selected',
    );

    // The walk: a link inside the mock, the next affordance, the crumb back, the
    // room's own state, and the way out of the walk. The address, the header, the
    // rail and the callouts all follow the screen on view.
    await writeFile(
      join(fixture, 'rooms', 'login', 'index.html'),
      `<main>
        <button data-part="submit">Sign in</button>
        <a href="../top/index.html">Next</a>
        <a href="index-error.html">Error state</a>
        <a href="notes.txt">Notes</a>
      </main>\n`,
    );
    await writeFile(
      join(fixture, 'rooms', 'login', 'index-error.html'),
      '<main><p>Error state</p><button data-part="submit">Sign in</button></main>\n',
    );
    await writeFile(join(fixture, 'rooms', 'login', 'notes.txt'), 'The notes.\n');
    await writeFile(
      join(fixture, 'rooms', 'login', 'BEHAVIOUR.md'),
      `# login — behaviour

\`\`\`gherkin
Feature: login

  @login-1 part=submit "Signs in"
  Scenario: valid credentials
    Given the login screen
    When the person signs in
    Then the top screen follows
\`\`\`
`,
    );
    await writeFile(join(fixture, 'rooms', 'top', 'index.html'), '<h1>Top</h1>\n');
    await writeFile(join(fixture, 'rooms', 'detail', 'index.html'), '<h1>Detail</h1>\n');

    const frameUrl = () =>
      String(
        flowPage
          .frames()
          .find((f) => f !== flowPage.mainFrame())
          ?.url() ?? '',
      );
    const title = () => flowPage.title();
    const rail = () => flowPage.locator('.mr-rail').innerText();
    const markers = () => flowPage.locator('.mr-marker').count();

    await flowPage.goto(`${flowUrl}/rooms/login`, { waitUntil: 'networkidle' });
    await flowPage.waitForTimeout(700);

    check(
      String(await flowPage.locator('.mr-frame').first().getAttribute('data-frame')) === 'phone',
      'frame: a room’s frontmatter frame reaches the drawn frame',
    );
    check((await markers()) >= 1, 'walk: the login screen draws its callouts');

    // The artifact's own link walks to the next room, and the whole room follows.
    await flowPage.frameLocator('iframe').getByText('Next', { exact: true }).click();
    await flowPage.waitForURL('**/rooms/top', { timeout: 10000 }).catch(() => {});
    await flowPage.waitForTimeout(900);
    check(
      frameUrl().includes('/files/rooms/top/index.html'),
      'walk: a link inside the mock walks to the next room’s screen',
      frameUrl(),
    );
    check(
      flowPage.url().includes('/rooms/top'),
      'walk: the room follows the link (address)',
      flowPage.url(),
    );
    check(
      (await title()).toLowerCase().includes('top'),
      'walk: the header follows the link',
      await title(),
    );
    check(
      (await rail()).toLowerCase().includes('top'),
      'walk: the rail follows the link',
      await rail(),
    );
    check((await markers()) === 0, 'walk: the callouts follow the link');

    // The next affordance is the room's own frontmatter, not a link in the mock.
    await flowPage.getByRole('button', { name: 'Next: detail' }).click();
    await flowPage.waitForURL('**/rooms/detail', { timeout: 10000 }).catch(() => {});
    await flowPage.waitForTimeout(700);
    check(
      flowPage.url().includes('/rooms/detail'),
      'walk: the next affordance walks the room’s next',
      flowPage.url(),
    );
    check(
      (await title()).toLowerCase().includes('detail'),
      'walk: the next affordance keeps the header in step',
      await title(),
    );

    // The crumb walks back beyond the browser's own back, and the browser's back
    // still works on top of it.
    await flowPage.getByRole('button', { name: 'login', exact: true }).click();
    await flowPage.waitForTimeout(700);
    check(
      flowPage.url().includes('/rooms/login'),
      'walk: a crumb walks back to the screen it names',
      flowPage.url(),
    );
    check(
      (await title()).toLowerCase().includes('login'),
      'walk: the crumb keeps the header in step',
      await title(),
    );
    await flowPage.goBack();
    await flowPage.waitForTimeout(700);
    check(
      flowPage.url().includes('/rooms/detail'),
      'walk: the browser’s back still works after a crumb',
      flowPage.url(),
    );

    // A room's own state is a screen on the same room: the address gains the
    // state, the header and the rail stay the room's.
    await flowPage.getByRole('button', { name: 'login', exact: true }).click();
    await flowPage.waitForTimeout(700);
    await flowPage.frameLocator('iframe').getByText('Error state', { exact: true }).click();
    await flowPage.waitForTimeout(900);
    check(
      flowPage.url().includes('state=index-error.html'),
      'walk: a link to a state stays on the room (address)',
      flowPage.url(),
    );
    check(
      frameUrl().includes('/files/rooms/login/index-error.html'),
      'walk: a link to a state shows that state',
      frameUrl(),
    );
    check(
      (await title()).toLowerCase().includes('login'),
      'walk: a state keeps the room’s header',
      await title(),
    );
    check(
      (await rail()).toLowerCase().includes('login'),
      'walk: a state keeps the room’s rail',
      await rail(),
    );
    check((await markers()) >= 1, 'walk: a state draws the room’s callouts');

    // A link that is not a screen is outside the walk: the address stays on the
    // room, and the way back to the room's own screen is offered.
    await flowPage.getByRole('button', { name: 'login', exact: true }).click();
    await flowPage.waitForTimeout(700);
    await flowPage.frameLocator('iframe').getByText('Notes', { exact: true }).click();
    await flowPage.waitForTimeout(700);
    check(
      flowPage.url().includes('/rooms/login') && !flowPage.url().includes('state='),
      'walk: a link outside the rooms stays on the room',
      flowPage.url(),
    );
    const back = flowPage.getByRole('button', { name: 'Back to this room' });
    check((await back.count()) === 1, 'walk: a link outside the rooms offers the way back');
    await back.click();
    await flowPage.waitForTimeout(700);
    check(
      frameUrl().includes('/files/rooms/login/index.html'),
      'walk: the way back returns to the room’s own screen',
      frameUrl(),
    );

    check(flowErrors.length === 0, 'flow dashboard: console is clean', flowErrors.join(' | '));
    await flowPage.close();
  } finally {
    if (flowApp) await flowApp.close();
    await rm(fixture, { recursive: true, force: true });
  }

  // ── the README's pictures ─────────────────────────────────────────────────
  // The dashboard and the flow only say anything with several rooms in them, so
  // this builds its own demo project (a shop and its admin console) and
  // photographs the surfaces the README names. It reuses this browser; the
  // images land in `docs/images/` and are committed. Run this pass when the
  // tool's UI moves, and commit the new pictures.
  await captureReadmeShots(browser);
} finally {
  await browser.close();
  await app.close();
}

report.checks = results;
await writeFile(join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`\nscreenshots → ${outDir}`);
console.log(
  `\n${results.filter((r) => r.ok).length}/${results.length} checks passed` +
    (report.failures.length ? `\nfailed: ${report.failures.join(', ')}` : ''),
);
clearTimeout(watchdog);
process.exit(report.failures.length ? 1 : 0);
