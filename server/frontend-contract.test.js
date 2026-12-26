import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const inlineScripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)]
  .filter((match) => !/\\bsrc\\s*=/.test(match[1]))
  .map((match) => match[2]);
const ids = [...html.matchAll(/\\bid=["']([^"']+)["']/g)].map((match) => match[1]);

test('frontend contains an executable inline game script', () => {
  assert.ok(inlineScripts.length > 0, 'Expected at least one inline game script');
  for (const [index, source] of inlineScripts.entries()) {
    assert.doesNotThrow(
      () => new Script(source, { filename: `index.html:inline-script-${index + 1}` }),
      `Inline script ${index + 1} must parse as JavaScript`
    );
  }
});

test('frontend HTML does not contain duplicate element IDs', () => {
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], []);
});

test('all established Legends of the Arena characters remain represented', () => {
  const requiredCharacters = [
    'backu', 'goldenBacku', 'lorenzo', 'michelus', 'sahur',
    'wojciech', 'hussein', 'timo', 'mischa', 'goonmil',
    'basile', 'meienberger', 'siegenthaler', 'hagrid'
  ];
  const source = html.toLowerCase();
  for (const character of requiredCharacters) {
    assert.ok(source.includes(character.toLowerCase()), `Missing character reference: ${character}`);
  }
});
