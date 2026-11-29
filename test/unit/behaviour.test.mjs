// modelroom — the BEHAVIOUR.md parser.
//
// The callout feature rests on this: a tag line carries an id, an optional
// `part=` and an optional quoted callout, and the `Scenario:` line that follows
// is the title. It must never throw, and it must keep the promises in order.

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { parseBehaviour } from '../../core/behaviour.ts';

test('a tag with a part and a callout', () => {
  const promises = parseBehaviour(
    `# behaviour\n\n  @sign-in-1 part=submit "Checks the details and signs in"\n  Scenario: correct credentials\n`,
  );
  assert.deepEqual(promises, [
    {
      id: 'sign-in-1',
      part: 'submit',
      callout: 'Checks the details and signs in',
      scenario: 'correct credentials',
    },
  ]);
});

test('a tag with neither a part nor a callout is still a promise', () => {
  const promises = parseBehaviour('@save-1\nScenario: it saves\n');
  assert.deepEqual(promises, [{ id: 'save-1', part: null, callout: null, scenario: 'it saves' }]);
});

test('single and double quotes both carry a callout', () => {
  assert.equal(parseBehaviour(`@a-1 'single'`)[0].callout, 'single');
  assert.equal(parseBehaviour('@a-1 "double"')[0].callout, 'double');
});

test('several promises keep their order, and each scenario is its own', () => {
  const text = [
    '@a-1 part=one "first"',
    'Scenario: the first',
    '  Given x',
    '@a-2 part=two',
    'Scenario: the second',
    '@a-3',
  ].join('\n');
  const promises = parseBehaviour(text);
  assert.deepEqual(
    promises.map((p) => [p.id, p.part, p.callout, p.scenario]),
    [
      ['a-1', 'one', 'first', 'the first'],
      ['a-2', 'two', null, 'the second'],
      ['a-3', null, null, null],
    ],
  );
});

test('a line that is not a tag is not a promise', () => {
  assert.deepEqual(parseBehaviour('# heading\nScenario: no id\n@notanid\n@save\n'), []);
});

test('a tag with no scenario line has no title', () => {
  assert.deepEqual(parseBehaviour('@a-1 part=x "call"')[0].scenario, null);
});

test('empty and null input give an empty list, never a throw', () => {
  assert.deepEqual(parseBehaviour(''), []);
  assert.deepEqual(parseBehaviour(null), []);
  assert.deepEqual(parseBehaviour(undefined), []);
});

test('the part is read wherever it sits on the tag line', () => {
  const promise = parseBehaviour('@a-1 "call" part=later')[0];
  assert.equal(promise.part, 'later');
  assert.equal(promise.callout, 'call');
});
