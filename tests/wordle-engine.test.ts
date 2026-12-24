import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import {
  computeGuessEntropy,
  deriveKeyboardState,
  evaluateGuess,
  evaluatePatternIdFast,
  filterCandidates,
  rankEntropyHints,
  validateHardMode,
  type TileLabel,
} from '../src/lib/wordle-engine.ts';

const parityPath = resolve(
  process.cwd(),
  'public/projects/wordle-mcm2023/parity-vectors.json'
);
const parity = JSON.parse(readFileSync(parityPath, 'utf8')) as {
  evaluateGuess: Array<{
    name: string;
    guess: string;
    target: string;
    pattern: number[];
    labels: TileLabel[];
    patternString: string;
    patternId: number;
    isWin: boolean;
  }>;
  deriveKeyboardState: Array<{
    name: string;
    history: Array<{ guess: string; labels: TileLabel[] }>;
    expectedSubset: Record<string, string>;
  }>;
  validateHardMode: Array<{
    name: string;
    history: Array<{ guess: string; labels: TileLabel[] }>;
    guess: string;
    expected: {
      valid: boolean;
      code?: string;
      index?: number;
      letter?: string;
      requiredCount?: number;
      actualCount?: number;
    };
  }>;
  filterCandidates: Array<{
    name: string;
    candidates: string[];
    history: Array<{ guess: string; labels: TileLabel[] }>;
    expected: string[];
  }>;
  entropy: Array<{
    name: string;
    candidates: string[];
    guess: string;
    expectedEntropyBits: number;
  }>;
};

test('Wordle parity: evaluateGuess & evaluatePatternIdFast match all 13 contract vectors', () => {
  assert.equal(parity.evaluateGuess.length, 13);
  for (const v of parity.evaluateGuess) {
    const res = evaluateGuess(v.guess, v.target);
    assert.deepEqual(res.pattern, v.pattern, `${v.name} pattern`);
    assert.deepEqual(res.labels, v.labels, `${v.name} labels`);
    assert.equal(res.patternString, v.patternString, `${v.name} patternString`);
    assert.equal(res.patternId, v.patternId, `${v.name} patternId`);
    assert.equal(res.isWin, v.isWin, `${v.name} isWin`);
    assert.equal(
      evaluatePatternIdFast(v.guess, v.target),
      v.patternId,
      `${v.name} fast patternId`
    );
  }
});

test('Wordle parity: deriveKeyboardState matches monotonic precedence vectors', () => {
  for (const v of parity.deriveKeyboardState) {
    const state = deriveKeyboardState(v.history);
    for (const [letter, expected] of Object.entries(v.expectedSubset)) {
      assert.equal(state[letter], expected, `${v.name}: key ${letter}`);
    }
  }
});

test('Wordle parity: validateHardMode enforces green locks and duplicate min-counts', () => {
  for (const v of parity.validateHardMode) {
    const got = validateHardMode(v.guess, v.history);
    assert.equal(got.valid, v.expected.valid, `${v.name} valid`);
    if (!v.expected.valid) {
      assert.equal(got.valid, false);
      if (!got.valid) {
        assert.equal(got.code, v.expected.code, `${v.name} code`);
        if (got.code === 'MISSING_GREEN') {
          assert.equal(got.index, v.expected.index, `${v.name} index`);
          assert.equal(got.letter, v.expected.letter, `${v.name} letter`);
        } else {
          assert.equal(got.letter, v.expected.letter, `${v.name} letter`);
          assert.equal(got.requiredCount, v.expected.requiredCount, `${v.name} requiredCount`);
          assert.equal(got.actualCount, v.expected.actualCount, `${v.name} actualCount`);
        }
      }
    }
  }
});

test('Wordle parity: filterCandidates and Shannon entropy match contract vectors', () => {
  for (const v of parity.filterCandidates) {
    assert.deepEqual(filterCandidates(v.candidates, v.history), v.expected, v.name);
  }

  for (const v of parity.entropy) {
    const bits = computeGuessEntropy(v.guess, v.candidates);
    assert.ok(
      Math.abs(bits - v.expectedEntropyBits) < 1e-12,
      `${v.name}: expected ${v.expectedEntropyBits}, got ${bits}`
    );
  }

  // Tie-break test: candidate wins over non-candidate at identical entropy
  const ranked = rankEntropyHints(['CRANE', 'SLATE', 'BLIMP'], ['CRANE', 'SLATE'], 3);
  assert.equal(ranked[0].word, 'CRANE');
  assert.equal(ranked[0].isCandidate, true);
  assert.equal(ranked[1].word, 'SLATE');
});
