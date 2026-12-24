/**
 * Pure, deterministic Wordle rules, duplicate-aware Hard Mode validator,
 * candidate filter, and Shannon entropy hint engine matching `shared-rules/contract.json`.
 */

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;
export const PATTERN_WEIGHTS = [81, 27, 9, 3, 1] as const;
export const CODE_TO_LABEL = ['absent', 'present', 'correct'] as const;
export const CODE_TO_CHAR = ['B', 'Y', 'G'] as const;
export const WIN_PATTERN_ID = 242;
export const ENTROPY_TOLERANCE = 1e-12;

export type TileCode = 0 | 1 | 2;
export type TileLabel = 'absent' | 'present' | 'correct';
export type KeyState = 'unused' | TileLabel;

export interface GuessEvaluation {
  guess: string;
  target: string;
  pattern: [TileCode, TileCode, TileCode, TileCode, TileCode];
  labels: [TileLabel, TileLabel, TileLabel, TileLabel, TileLabel];
  patternString: string;
  patternId: number;
  isWin: boolean;
}

export interface HistoryTurn {
  guess: string;
  labels: readonly TileLabel[];
}

export type HardModeValidationResult =
  | { valid: true }
  | {
      valid: false;
      code: 'MISSING_GREEN';
      index: number;
      letter: string;
      message: string;
    }
  | {
      valid: false;
      code: 'MISSING_REVEALED_LETTER';
      letter: string;
      requiredCount: number;
      actualCount: number;
      message: string;
    };

export interface EntropyHint {
  word: string;
  entropyBits: number;
  isCandidate: boolean;
}

const WORD_REGEX = /^[A-Z]{5}$/;

const KEY_PRECEDENCE: Record<KeyState, number> = {
  unused: 0,
  absent: 1,
  present: 2,
  correct: 3,
};

export function normalizeWord(raw: string): string {
  if (typeof raw !== 'string') {
    throw new RangeError(`Expected a string word, received ${typeof raw}`);
  }
  const normalized = raw.trim().toUpperCase();
  if (!WORD_REGEX.test(normalized)) {
    throw new RangeError(
      `Word must be exactly ${WORD_LENGTH} ASCII letters (A-Z); received "${raw}"`
    );
  }
  return normalized;
}

export function encodePatternId(pattern: readonly number[]): number {
  if (!Array.isArray(pattern) || pattern.length !== WORD_LENGTH) {
    throw new RangeError(`Pattern must be an array of length ${WORD_LENGTH}`);
  }
  let id = 0;
  for (let i = 0; i < WORD_LENGTH; i++) {
    const code = pattern[i];
    if (code !== 0 && code !== 1 && code !== 2) {
      throw new RangeError(
        `Pattern code at index ${i} must be 0, 1, or 2; received ${String(code)}`
      );
    }
    id += code * PATTERN_WEIGHTS[i];
  }
  return id;
}

export function evaluateGuess(rawGuess: string, rawTarget: string): GuessEvaluation {
  const guess = normalizeWord(rawGuess);
  const target = normalizeWord(rawTarget);

  const pattern: [TileCode, TileCode, TileCode, TileCode, TileCode] = [0, 0, 0, 0, 0];
  const remaining: Record<string, number> = Object.create(null);

  for (let i = 0; i < WORD_LENGTH; i++) {
    const g = guess[i];
    const t = target[i];
    if (g === t) {
      pattern[i] = 2;
    } else {
      remaining[t] = (remaining[t] ?? 0) + 1;
    }
  }

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (pattern[i] === 2) continue;
    const g = guess[i];
    if ((remaining[g] ?? 0) > 0) {
      pattern[i] = 1;
      remaining[g] -= 1;
    }
  }

  const labels: [TileLabel, TileLabel, TileLabel, TileLabel, TileLabel] = [
    CODE_TO_LABEL[pattern[0]],
    CODE_TO_LABEL[pattern[1]],
    CODE_TO_LABEL[pattern[2]],
    CODE_TO_LABEL[pattern[3]],
    CODE_TO_LABEL[pattern[4]],
  ];
  const patternString = pattern.map((code) => CODE_TO_CHAR[code]).join('');
  const patternId = encodePatternId(pattern);
  const isWin = patternId === WIN_PATTERN_ID;

  return {
    guess,
    target,
    pattern,
    labels,
    patternString,
    patternId,
    isWin,
  };
}

/** Fast integer-only pattern ID for entropy sweeps (assumes uppercase 5-letter inputs). */
export function evaluatePatternIdFast(guess: string, target: string): number {
  let c0 = 0;
  let c1 = 0;
  let c2 = 0;
  let c3 = 0;
  let c4 = 0;
  const rem = new Int8Array(26);

  const g0 = guess.charCodeAt(0) - 65;
  const g1 = guess.charCodeAt(1) - 65;
  const g2 = guess.charCodeAt(2) - 65;
  const g3 = guess.charCodeAt(3) - 65;
  const g4 = guess.charCodeAt(4) - 65;

  const t0 = target.charCodeAt(0) - 65;
  const t1 = target.charCodeAt(1) - 65;
  const t2 = target.charCodeAt(2) - 65;
  const t3 = target.charCodeAt(3) - 65;
  const t4 = target.charCodeAt(4) - 65;

  if (g0 === t0) c0 = 2;
  else rem[t0] += 1;
  if (g1 === t1) c1 = 2;
  else rem[t1] += 1;
  if (g2 === t2) c2 = 2;
  else rem[t2] += 1;
  if (g3 === t3) c3 = 2;
  else rem[t3] += 1;
  if (g4 === t4) c4 = 2;
  else rem[t4] += 1;

  if (c0 === 0 && rem[g0] > 0) {
    c0 = 1;
    rem[g0] -= 1;
  }
  if (c1 === 0 && rem[g1] > 0) {
    c1 = 1;
    rem[g1] -= 1;
  }
  if (c2 === 0 && rem[g2] > 0) {
    c2 = 1;
    rem[g2] -= 1;
  }
  if (c3 === 0 && rem[g3] > 0) {
    c3 = 1;
    rem[g3] -= 1;
  }
  if (c4 === 0 && rem[g4] > 0) {
    c4 = 1;
    rem[g4] -= 1;
  }

  return c0 * 81 + c1 * 27 + c2 * 9 + c3 * 3 + c4;
}

export function deriveKeyboardState(history: readonly HistoryTurn[]): Record<string, KeyState> {
  const state: Record<string, KeyState> = Object.create(null);
  for (let code = 65; code <= 90; code++) {
    state[String.fromCharCode(code)] = 'unused';
  }

  for (const turn of history) {
    for (let i = 0; i < WORD_LENGTH; i++) {
      const letter = turn.guess[i];
      const next = turn.labels[i];
      if (KEY_PRECEDENCE[next] > KEY_PRECEDENCE[state[letter]]) {
        state[letter] = next;
      }
    }
  }

  return state;
}

/**
 * Duplicate-aware Wordle Hard Mode validator matching `shared-rules/contract.json`:
 * 1. Green positional locks checked in ascending index order (0..4).
 * 2. Minimum revealed (green + yellow) letter counts checked in ascending ASCII order (A..Z).
 * 3. Absent letters and yellow same-position reuse are permitted per NYT Hard Mode rules.
 */
export function validateHardMode(
  rawGuess: string,
  history: readonly HistoryTurn[]
): HardModeValidationResult {
  const guess = normalizeWord(rawGuess);
  if (history.length === 0) {
    return { valid: true };
  }

  const greenLocks: Array<string | null> = [null, null, null, null, null];
  const minCounts: Record<string, number> = Object.create(null);

  for (const turn of history) {
    const turnWord = normalizeWord(turn.guess);
    const turnCounts: Record<string, number> = Object.create(null);

    for (let i = 0; i < WORD_LENGTH; i++) {
      const ch = turnWord[i];
      const label = turn.labels[i];
      if (label === 'correct') {
        greenLocks[i] = ch;
        turnCounts[ch] = (turnCounts[ch] ?? 0) + 1;
      } else if (label === 'present') {
        turnCounts[ch] = (turnCounts[ch] ?? 0) + 1;
      }
    }

    for (const [ch, cnt] of Object.entries(turnCounts)) {
      if (cnt > (minCounts[ch] ?? 0)) {
        minCounts[ch] = cnt;
      }
    }
  }

  for (let i = 0; i < WORD_LENGTH; i++) {
    const required = greenLocks[i];
    if (required !== null && guess[i] !== required) {
      return {
        valid: false,
        code: 'MISSING_GREEN',
        index: i,
        letter: required,
        message: `Hard Mode: position ${i + 1} must be "${required}"`,
      };
    }
  }

  const guessCounts: Record<string, number> = Object.create(null);
  for (let i = 0; i < WORD_LENGTH; i++) {
    const ch = guess[i];
    guessCounts[ch] = (guessCounts[ch] ?? 0) + 1;
  }

  const sortedLetters = Object.keys(minCounts).sort();
  for (const letter of sortedLetters) {
    const requiredCount = minCounts[letter];
    const actualCount = guessCounts[letter] ?? 0;
    if (actualCount < requiredCount) {
      return {
        valid: false,
        code: 'MISSING_REVEALED_LETTER',
        letter,
        requiredCount,
        actualCount,
        message:
          requiredCount === 1
            ? `Hard Mode: guess must contain revealed letter "${letter}"`
            : `Hard Mode: guess must contain at least ${requiredCount} "${letter}"s (found ${actualCount})`,
      };
    }
  }

  return { valid: true };
}

function labelsToPatternId(labels: readonly TileLabel[]): number {
  let id = 0;
  for (let i = 0; i < WORD_LENGTH; i++) {
    const code = labels[i] === 'correct' ? 2 : labels[i] === 'present' ? 1 : 0;
    id += code * PATTERN_WEIGHTS[i];
  }
  return id;
}

/**
 * Exact candidate filter: retains every candidate `c` that reproduces the exact
 * feedback pattern for every turn in `history` (naturally handling duplicate-gray upper bounds).
 */
export function filterCandidates(
  candidates: readonly string[],
  history: readonly HistoryTurn[]
): string[] {
  if (history.length === 0) {
    return [...candidates];
  }

  const expected = history.map((turn) => ({
    guess: normalizeWord(turn.guess),
    patternId: labelsToPatternId(turn.labels),
  }));

  return candidates.filter((candidate) => {
    const norm = normalizeWord(candidate);
    for (const turn of expected) {
      if (evaluatePatternIdFast(turn.guess, norm) !== turn.patternId) {
        return false;
      }
    }
    return true;
  });
}

/** Shannon entropy H(G) in bits for a guess against a uniform distribution over `candidates`. */
export function computeGuessEntropy(rawGuess: string, candidates: readonly string[]): number {
  const n = candidates.length;
  if (n <= 1) return 0;

  const guess = normalizeWord(rawGuess);
  const counts = new Int32Array(243);
  for (let i = 0; i < n; i++) {
    const pid = evaluatePatternIdFast(guess, candidates[i]);
    counts[pid] += 1;
  }

  let entropy = 0;
  for (let p = 0; p < 243; p++) {
    const c = counts[p];
    if (c > 0) {
      const prob = c / n;
      entropy -= prob * Math.log2(prob);
    }
  }
  return entropy;
}

/**
 * Ranks guesses by expected information gain (Shannon entropy in bits) with exact
 * `contract.json` tie-breaking: entropy desc (tol 1e-12) -> isCandidate true first -> ASCII asc.
 */
export function rankEntropyHints(
  guesses: readonly string[],
  candidates: readonly string[],
  topK = 5
): EntropyHint[] {
  if (candidates.length === 0) return [];
  const candSet = new Set(candidates);

  const scored: EntropyHint[] = guesses.map((word) => ({
    word,
    entropyBits: computeGuessEntropy(word, candidates),
    isCandidate: candSet.has(word),
  }));

  scored.sort((a, b) => {
    const diff = b.entropyBits - a.entropyBits;
    if (Math.abs(diff) > ENTROPY_TOLERANCE) {
      return diff;
    }
    if (a.isCandidate !== b.isCandidate) {
      return a.isCandidate ? -1 : 1;
    }
    return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
  });

  return scored.slice(0, topK);
}
