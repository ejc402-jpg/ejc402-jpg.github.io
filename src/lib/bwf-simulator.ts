export type ScoringFormatKey = '3x21' | '3x15';

export interface ScoringRules {
  key: ScoringFormatKey;
  target: number;
  cap: number;
  label: string;
  shortLabel: string;
}

export const SCORING_FORMATS: Record<ScoringFormatKey, ScoringRules> = {
  '3x21': {
    key: '3x21',
    target: 21,
    cap: 30,
    label: '3×21 (Historical, cap 30)',
    shortLabel: '3×21',
  },
  '3x15': {
    key: '3x15',
    target: 15,
    cap: 21,
    label: '3×15 (2027 BWF Rules, cap 21)',
    shortLabel: '3×15',
  },
};

export interface ModelParams {
  feature_names: readonly string[];
  weights_raw: readonly number[];
  temperature_2024: number;
  kappa_h2h: number;
  ema_decay: number;
  beta: number;
  sigma_max: number;
  sigma_min: number;
  tau_drift: number;
  tier_prior_scale: number;
  tier_group: Record<string, string>;
  tier_debut_offsets: Record<string, number>;
  host_country_to_associations: Record<string, string[]>;
}

export interface PlayerState {
  mu: number;
  sigma: number;
  recent_ps: number;
  age: number | null;
  n_matches: number;
  last_day: number;
}

export interface PlayerRecord extends PlayerState {
  id: number;
  name: string;
  assoc: string;
  rank: number | null;
}

export type H2HMap = Record<string, [number, number]>;

export interface DrawSlot {
  slot: number;
  id: number;
  name: string;
  seed: number | null;
  assoc: string;
  rank: number | null;
}

export interface PresetDraw {
  draw_id: string;
  name: string;
  tier: string;
  country: string;
  date: string;
  cutoff_date: string;
  draw_size: number;
  scoring_format: ScoringFormatKey;
  stage_labels: string[];
  slots: Array<DrawSlot | null>;
  actual_finishes: Record<string, number>;
  pre_tournament_states: Record<string, PlayerState>;
  pre_tournament_h2h: H2HMap;
}

export interface GoldenMatchupCheck {
  id: string;
  type: 'matchup';
  player_a_id: number;
  player_a_name: string;
  player_b_id: number;
  player_b_name: string;
  h2h: [number, number];
  scoring: ScoringFormatKey;
  cold_start_tag: 'established' | 'partial_cold_start' | 'full_cold_start';
  feature_vector: FeatureVector;
  p_rally: number;
  p_win: number;
  p_win_ci_low: number;
  p_win_ci_high: number;
  p_2_0: number;
  p_2_1: number;
  p_1_2: number;
  p_0_2: number;
  p_three_sets: number;
  expected_rallies: number;
}

export interface GoldenMarkovCheck {
  id: string;
  type: 'markov';
  p_rally: number;
  '3x21': {
    p_game: number;
    p_win: number;
    p_2_0: number;
    p_2_1: number;
    p_three_sets: number;
    expected_game_rallies: number;
    expected_rallies: number;
  };
  '3x15': {
    p_game: number;
    p_win: number;
    p_2_0: number;
    p_2_1: number;
    p_three_sets: number;
    expected_game_rallies: number;
    expected_rallies: number;
  };
}

export type GoldenCheck = GoldenMatchupCheck | GoldenMarkovCheck;

export interface SimulatorBundle {
  metadata: {
    schema_version: string;
    dataset: string;
    cutoffs: Record<string, string>;
    scoring_presets: Record<ScoringFormatKey, [number, number]>;
    n_players: number;
    n_h2h_pairs: number;
  };
  model: ModelParams;
  golden_checks: GoldenCheck[];
  players: PlayerRecord[];
  h2h: H2HMap;
  preset_draws: Record<string, PresetDraw>;
}

export interface FeatureVector {
  z_skill: number;
  mu_diff: number;
  recent_point_share_diff: number;
  h2h_shrunk_diff: number;
  fatigue_7d_diff: number;
  rest_log_diff: number;
  age_diff: number;
  home_adv_diff: number;
}

export interface MatchOutcomeProbs {
  p_game: number;
  p_win: number;
  p_2_0: number;
  p_2_1: number;
  p_1_2: number;
  p_0_2: number;
  p_three_sets: number;
  expected_game_rallies: number;
  expected_rallies: number;
}

export interface MatchupPrediction extends MatchOutcomeProbs {
  p_rally: number;
  p_win_ci_low: number;
  p_win_ci_high: number;
  h2h: [number, number];
  cold_start_tag: 'established' | 'partial_cold_start' | 'full_cold_start';
  feature_vector: FeatureVector;
  sigma_diff: number;
}

export interface PredictMatchupOptions {
  model: ModelParams;
  h2hMap?: H2HMap;
  h2hOverride?: [number, number];
  scoring?: ScoringFormatKey;
  target?: number;
  cap?: number;
  hostCountry?: string | null;
  tournamentDay?: number | null;
  applyDrift?: boolean;
  includeRest?: boolean;
  fatigue7dDiff?: number;
}

export interface BracketSlotEntry {
  slot: number;
  id: number;
  name: string;
  assoc: string;
  seed: number | null;
  rank: number | null;
  mu: number;
  sigma: number;
  recent_ps: number;
  age: number | null;
  n_matches: number;
  last_day: number;
  actual_finish: number | null;
}

export interface BracketSimOptions {
  model: ModelParams;
  h2hMap: H2HMap;
  scoring?: ScoringFormatKey;
  target?: number;
  cap?: number;
  hostCountry?: string | null;
  tournamentDay?: number | null;
  applyDrift?: boolean;
  includeRest?: boolean;
  stageLabels?: string[];
  nSims?: number;
  seed?: number;
}

export interface BracketPlayerResult {
  slot: number;
  id: number;
  name: string;
  assoc: string;
  seed: number | null;
  rank: number | null;
  mu: number;
  sigma: number;
  stage_probs: number[];
  actual_finish: number | null;
}

export interface BracketSimResult {
  mode: 'dp' | 'mc';
  draw_size: number;
  stage_labels: string[];
  players: BracketPlayerResult[];
  champion_entropy_bits: number;
  expected_total_rallies: number;
  n_sims?: number;
  elapsed_ms: number;
}

export interface PickemMatch {
  round_index: number;
  round_label: string;
  match_index: number;
  player_a: BracketSlotEntry | null;
  player_b: BracketSlotEntry | null;
  winner: BracketSlotEntry | null;
  p_win_winner: number;
  p_rally_winner: number;
  expected_rallies: number;
  is_bye: boolean;
}

export interface PickemResult {
  draw_size: number;
  stage_labels: string[];
  rounds: PickemMatch[][];
  champion: BracketSlotEntry | null;
  final_match: PickemMatch | null;
  elapsed_ms: number;
}

/** 90% two-sided normal quantile Phi^{-1}(0.95) matching scipy.stats.norm.ppf(0.95). */
export const Z_90 = 1.6448536269514722;

export function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

/**
 * Exact absorbing Markov chain DP for a single badminton game played to `target`
 * (win by 2) with sudden-death cap at `cap`.
 */
export function gameStats(
  p: number,
  target: number,
  cap: number
): { pGame: number; eGame: number } {
  const clampedP = Math.min(1, Math.max(0, p));
  const q = 1 - clampedP;
  const stride = cap + 1;
  const size = stride * stride;
  const W = new Float64Array(size);
  const E = new Float64Array(size);

  for (let s = 2 * cap - 1; s >= 0; s--) {
    const aMin = Math.max(0, s - cap);
    const aMax = Math.min(cap, s);
    for (let a = aMin; a <= aMax; a++) {
      const b = s - a;
      const idx = a * stride + b;
      const aWon = a === cap || (a >= target && a - b >= 2);
      const bWon = b === cap || (b >= target && b - a >= 2);
      if (aWon) {
        W[idx] = 1;
        E[idx] = 0;
      } else if (bWon) {
        W[idx] = 0;
        E[idx] = 0;
      } else {
        const nextA = (a + 1) * stride + b;
        const nextB = a * stride + (b + 1);
        W[idx] = clampedP * W[nextA] + q * W[nextB];
        E[idx] = 1 + clampedP * E[nextA] + q * E[nextB];
      }
    }
  }

  return { pGame: W[0], eGame: E[0] };
}

export function gameWinProb(p: number, target: number, cap: number): number {
  return gameStats(p, target, cap).pGame;
}

export function expectedGameRallies(p: number, target: number, cap: number): number {
  return gameStats(p, target, cap).eGame;
}

/**
 * Exact best-of-3 match outcome probabilities and expected rallies from a per-rally
 * win probability `p` under scoring format `(target, cap)`.
 */
export function matchOutcomeProbs(
  p: number,
  target: number,
  cap: number
): MatchOutcomeProbs {
  const { pGame, eGame } = gameStats(p, target, cap);
  const qGame = 1 - pGame;
  const p_2_0 = pGame * pGame;
  const p_2_1 = 2 * pGame * pGame * qGame;
  const p_1_2 = 2 * qGame * qGame * pGame;
  const p_0_2 = qGame * qGame;
  const p_three_sets = p_2_1 + p_1_2;
  const p_win = p_2_0 + p_2_1;
  const expected_rallies = (2 + p_three_sets) * eGame;

  return {
    p_game: pGame,
    p_win,
    p_2_0,
    p_2_1,
    p_1_2,
    p_0_2,
    p_three_sets,
    expected_game_rallies: eGame,
    expected_rallies,
  };
}

// Cached 1D lookup tables for ultra-fast Monte Carlo inner loops (< 40ms for 5,000 sims of 64-draw).
const LUT_STEPS = 2000;
interface MarkovLUT {
  pWin: Float64Array;
  eRallies: Float64Array;
}
const lutCache = new Map<string, MarkovLUT>();

function getMarkovLUT(target: number, cap: number): MarkovLUT {
  const key = `${target}:${cap}`;
  const cached = lutCache.get(key);
  if (cached) return cached;

  const pWin = new Float64Array(LUT_STEPS + 1);
  const eRallies = new Float64Array(LUT_STEPS + 1);
  for (let i = 0; i <= LUT_STEPS; i++) {
    const res = matchOutcomeProbs(i / LUT_STEPS, target, cap);
    pWin[i] = res.p_win;
    eRallies[i] = res.expected_rallies;
  }
  const lut: MarkovLUT = { pWin, eRallies };
  lutCache.set(key, lut);
  return lut;
}

function fastLookup(table: Float64Array, p: number): number {
  const clamped = p <= 0 ? 0 : p >= 1 ? 1 : p;
  const scaled = clamped * LUT_STEPS;
  const idx = scaled | 0;
  if (idx >= LUT_STEPS) return table[LUT_STEPS];
  const frac = scaled - idx;
  return table[idx] + frac * (table[idx + 1] - table[idx]);
}

export function resolveScoring(
  scoring?: ScoringFormatKey,
  target?: number,
  cap?: number
): { target: number; cap: number } {
  if (target !== undefined && cap !== undefined) {
    return { target, cap };
  }
  const preset = SCORING_FORMATS[scoring ?? '3x21'];
  return { target: preset.target, cap: preset.cap };
}

export function parseIsoDay(isoDate: string): number {
  return Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / 86_400_000);
}

/**
 * Construct a synthetic cold-start debutant (`id = -1`) initialized with the
 * Tier 2 tournament-tier debut prior and maximum epistemic uncertainty `sigma_max`.
 */
export function makeColdStartPlayer(
  model: ModelParams,
  tier: string = 'S1000',
  customName?: string
): PlayerRecord {
  const group = model.tier_group[tier] ?? 'lower_tier';
  const offset = model.tier_debut_offsets[group] ?? 0;
  const mu = model.tier_prior_scale * offset;
  return {
    id: -1,
    name: customName ?? `Cold-Start ${tier} Debutant`,
    assoc: 'Unaffiliated',
    rank: null,
    mu,
    sigma: model.sigma_max,
    recent_ps: 0.5,
    age: null,
    n_matches: 0,
    last_day: 0,
  };
}

export function lookupH2H(
  h2hMap: H2HMap | undefined,
  idA: number,
  idB: number
): [number, number] {
  if (!h2hMap || idA < 0 || idB < 0 || idA === idB) {
    return [0, 0];
  }
  const key = idA < idB ? `${idA}:${idB}` : `${idB}:${idA}`;
  const raw = h2hMap[key];
  if (!raw) return [0, 0];
  return idA < idB ? [raw[0], raw[1]] : [raw[1], raw[0]];
}

export function isHomeAssociation(
  model: ModelParams,
  assoc: string | null | undefined,
  hostCountry: string | null | undefined
): number {
  if (!assoc || !hostCountry) return 0;
  if (assoc === hostCountry) return 1;
  const mapped = model.host_country_to_associations[hostCountry];
  return mapped && mapped.includes(assoc) ? 1 : 0;
}

export function effectiveSigma(
  sigma: number,
  lastDay: number,
  tournamentDay: number | null | undefined,
  model: ModelParams,
  applyDrift: boolean
): number {
  if (!applyDrift || tournamentDay == null || lastDay <= 0) {
    return sigma;
  }
  const dt = Math.max(0, tournamentDay - lastDay);
  if (dt === 0) return sigma;
  return Math.min(
    model.sigma_max,
    Math.sqrt(sigma * sigma + model.tau_drift * model.tau_drift * dt)
  );
}

function dotFeatureVector(f: FeatureVector, weights: readonly number[]): number {
  return (
    weights[0] * f.z_skill +
    weights[1] * f.mu_diff +
    weights[2] * f.recent_point_share_diff +
    weights[3] * f.h2h_shrunk_diff +
    weights[4] * f.fatigue_7d_diff +
    weights[5] * f.rest_log_diff +
    weights[6] * f.age_diff +
    weights[7] * f.home_adv_diff
  );
}

/**
 * Pure Tier 3 inference from an explicit feature vector, `sigmaDiff = sqrt(sigma_A^2 + sigma_B^2)`,
 * and `denom = sqrt(sigma_A^2 + sigma_B^2 + beta^2)`.
 */
export function predictFromFeatures(
  features: FeatureVector,
  sigmaDiff: number,
  denom: number,
  model: ModelParams,
  target: number,
  cap: number
): Omit<MatchupPrediction, 'h2h' | 'cold_start_tag' | 'feature_vector'> {
  const w = model.weights_raw;
  const T = model.temperature_2024;
  const dot = dotFeatureVector(features, w);
  const p_rally = sigmoid(dot / T);
  const outcomes = matchOutcomeProbs(p_rally, target, cap);

  // 90% credible interval: propagate +/- Z_90 * sqrt(sigma_A^2 + sigma_B^2) on latent skill difference
  const deltaMu = Z_90 * sigmaDiff;
  const slopeSkill = w[0] / denom + w[1];
  const pRallyLow = sigmoid((dot - slopeSkill * deltaMu) / T);
  const pRallyHigh = sigmoid((dot + slopeSkill * deltaMu) / T);
  const pWinLow = matchOutcomeProbs(pRallyLow, target, cap).p_win;
  const pWinHigh = matchOutcomeProbs(pRallyHigh, target, cap).p_win;

  return {
    ...outcomes,
    p_rally,
    p_win_ci_low: Math.min(pWinLow, pWinHigh),
    p_win_ci_high: Math.max(pWinLow, pWinHigh),
    sigma_diff: sigmaDiff,
  };
}

/**
 * Exact Tier 3 calibrated head-to-head matchup predictor.
 */
export function predictMatchup(
  playerA: PlayerRecord,
  playerB: PlayerRecord,
  opts: PredictMatchupOptions
): MatchupPrediction {
  const { model } = opts;
  const { target, cap } = resolveScoring(opts.scoring, opts.target, opts.cap);
  const applyDrift = opts.applyDrift ?? false;
  const includeRest = opts.includeRest ?? false;

  const sigmaA = effectiveSigma(
    playerA.sigma,
    playerA.last_day,
    opts.tournamentDay,
    model,
    applyDrift
  );
  const sigmaB = effectiveSigma(
    playerB.sigma,
    playerB.last_day,
    opts.tournamentDay,
    model,
    applyDrift
  );

  const sigmaDiff = Math.sqrt(sigmaA * sigmaA + sigmaB * sigmaB);
  const denom = Math.sqrt(sigmaA * sigmaA + sigmaB * sigmaB + model.beta * model.beta);
  const mu_diff = playerA.mu - playerB.mu;
  const z_skill = mu_diff / denom;

  const h2h: [number, number] =
    opts.h2hOverride ?? lookupH2H(opts.h2hMap, playerA.id, playerB.id);
  const [winsA, winsB] = h2h;
  const h2h_shrunk_diff = (winsA - winsB) / (winsA + winsB + model.kappa_h2h);

  const recent_point_share_diff = playerA.recent_ps - playerB.recent_ps;
  const age_diff =
    playerA.age != null && playerB.age != null ? (playerA.age - playerB.age) / 10 : 0;

  let rest_log_diff = 0;
  if (includeRest && opts.tournamentDay != null && playerA.last_day > 0 && playerB.last_day > 0) {
    const dtA = Math.max(0, opts.tournamentDay - playerA.last_day);
    const dtB = Math.max(0, opts.tournamentDay - playerB.last_day);
    rest_log_diff = Math.log1p(dtA) - Math.log1p(dtB);
  }

  const home_adv_diff =
    isHomeAssociation(model, playerA.assoc, opts.hostCountry) -
    isHomeAssociation(model, playerB.assoc, opts.hostCountry);

  const feature_vector: FeatureVector = {
    z_skill,
    mu_diff,
    recent_point_share_diff,
    h2h_shrunk_diff,
    fatigue_7d_diff: opts.fatigue7dDiff ?? 0,
    rest_log_diff,
    age_diff,
    home_adv_diff,
  };

  const aCold = playerA.id < 0 || playerA.n_matches === 0;
  const bCold = playerB.id < 0 || playerB.n_matches === 0;
  const cold_start_tag =
    aCold && bCold
      ? 'full_cold_start'
      : aCold || bCold
        ? 'partial_cold_start'
        : 'established';

  const core = predictFromFeatures(feature_vector, sigmaDiff, denom, model, target, cap);

  return {
    ...core,
    h2h,
    cold_start_tag,
    feature_vector,
  };
}

export function defaultStageLabels(drawSize: number): string[] {
  const labelsBySize: Record<number, string[]> = {
    8: ['QF', 'SF', 'Final', 'Champion'],
    16: ['R16', 'QF', 'SF', 'Final', 'Champion'],
    32: ['R32', 'R16', 'QF', 'SF', 'Final', 'Champion'],
    64: ['R64', 'R32', 'R16', 'QF', 'SF', 'Final', 'Champion'],
  };
  if (labelsBySize[drawSize]) return labelsBySize[drawSize];
  const rounds = Math.round(Math.log2(drawSize));
  const out: string[] = [];
  for (let r = 0; r < rounds; r++) {
    const rem = drawSize >> r;
    if (rem === 2) out.push('Final');
    else if (rem === 4) out.push('SF');
    else if (rem === 8) out.push('QF');
    else out.push(`R${rem}`);
  }
  out.push('Champion');
  return out;
}

/**
 * Resolve a preset draw into `BracketSlotEntry | null` array using either strictly
 * frozen pre-tournament states (zero leakage) or end-of-2025 ratings.
 */
export function buildPresetBracketEntries(
  preset: PresetDraw,
  bundle: SimulatorBundle,
  snapshot: 'pre' | 'latest'
): {
  entries: Array<BracketSlotEntry | null>;
  h2hMap: H2HMap;
  tournamentDay: number | null;
  applyDrift: boolean;
  includeRest: boolean;
} {
  const latestById = new Map<number, PlayerRecord>(
    bundle.players.map((p) => [p.id, p])
  );
  const usePre = snapshot === 'pre';

  const entries: Array<BracketSlotEntry | null> = preset.slots.map((slot) => {
    if (!slot) return null;
    const state: PlayerState | undefined = usePre
      ? preset.pre_tournament_states[String(slot.id)] ?? latestById.get(slot.id)
      : latestById.get(slot.id) ?? preset.pre_tournament_states[String(slot.id)];
    if (!state) return null;
    const actual = preset.actual_finishes[String(slot.id)];
    return {
      slot: slot.slot,
      id: slot.id,
      name: slot.name,
      assoc: slot.assoc,
      seed: slot.seed,
      rank: slot.rank,
      mu: state.mu,
      sigma: state.sigma,
      recent_ps: state.recent_ps,
      age: state.age,
      n_matches: state.n_matches,
      last_day: state.last_day,
      actual_finish: actual !== undefined ? actual : null,
    };
  });

  return {
    entries,
    h2hMap: usePre ? preset.pre_tournament_h2h : bundle.h2h,
    tournamentDay: usePre ? parseIsoDay(preset.date) : null,
    applyDrift: usePre,
    includeRest: usePre,
  };
}

/**
 * Build a custom power-of-2 bracket (e.g., 8-player mini-bracket) from PlayerRecords.
 */
export function buildCustomBracketEntries(
  players: Array<PlayerRecord | null>
): Array<BracketSlotEntry | null> {
  return players.map((p, idx) => {
    if (!p) return null;
    return {
      slot: idx,
      id: p.id,
      name: p.name,
      assoc: p.assoc,
      seed: idx < 4 ? idx + 1 : null,
      rank: p.rank,
      mu: p.mu,
      sigma: p.sigma,
      recent_ps: p.recent_ps,
      age: p.age,
      n_matches: p.n_matches,
      last_day: p.last_day,
      actual_finish: null,
    };
  });
}

function validateDrawSize(n: number): number {
  if (n < 2 || (n & (n - 1)) !== 0 || n > 64) {
    throw new Error(`Bracket draw size must be a power of 2 in {2..64}, got ${n}`);
  }
  return Math.round(Math.log2(n));
}

function computeEntropyBits(probs: number[]): number {
  let h = 0;
  for (const p of probs) {
    if (p > 1e-12) {
      h -= p * Math.log2(p);
    }
  }
  return h;
}

/**
 * Exact O(N^2) tree dynamic programming knockout bracket simulator.
 * Assumes independent match outcomes given pre-tournament point estimates.
 */
export function simulateBracketDP(
  entries: Array<BracketSlotEntry | null>,
  opts: BracketSimOptions
): BracketSimResult {
  const t0 = performance.now();
  const N = entries.length;
  const R = validateDrawSize(N);
  const { target, cap } = resolveScoring(opts.scoring, opts.target, opts.cap);
  const stageLabels = opts.stageLabels ?? defaultStageLabels(N);

  // Precompute pairwise exact match win probability & expected rallies
  const pWinMat = new Float64Array(N * N);
  const eRalliesMat = new Float64Array(N * N);

  for (let i = 0; i < N; i++) {
    const a = entries[i];
    if (!a) continue;
    for (let j = i + 1; j < N; j++) {
      const b = entries[j];
      if (!b) continue;
      const pred = predictMatchup(a, b, {
        model: opts.model,
        h2hMap: opts.h2hMap,
        target,
        cap,
        hostCountry: opts.hostCountry,
        tournamentDay: opts.tournamentDay,
        applyDrift: opts.applyDrift,
        includeRest: opts.includeRest,
      });
      pWinMat[i * N + j] = pred.p_win;
      pWinMat[j * N + i] = 1 - pred.p_win;
      eRalliesMat[i * N + j] = pred.expected_rallies;
      eRalliesMat[j * N + i] = pred.expected_rallies;
    }
  }

  // dp[r][i] = probability slot i reaches stage r (r = 0..R, where R = Champion)
  const dp: Float64Array[] = Array.from({ length: R + 1 }, () => new Float64Array(N));
  for (let i = 0; i < N; i++) {
    dp[0][i] = entries[i] ? 1 : 0;
  }

  let expectedTotalRallies = 0;

  for (let r = 0; r < R; r++) {
    const blockSize = 1 << (r + 1);
    const half = blockSize >> 1;
    const prev = dp[r];
    const next = dp[r + 1];

    for (let start = 0; start < N; start += blockSize) {
      const mid = start + half;
      const end = start + blockSize;

      // Probability the left or right subtree is completely empty (BYE advances)
      let leftMass = 0;
      for (let i = start; i < mid; i++) leftMass += prev[i];
      let rightMass = 0;
      for (let j = mid; j < end; j++) rightMass += prev[j];

      const leftByeProb = Math.max(0, 1 - leftMass);
      const rightByeProb = Math.max(0, 1 - rightMass);

      for (let i = start; i < mid; i++) {
        if (prev[i] === 0) continue;
        let winProb = rightByeProb;
        for (let j = mid; j < end; j++) {
          if (prev[j] === 0) continue;
          winProb += prev[j] * pWinMat[i * N + j];
          expectedTotalRallies += prev[i] * prev[j] * eRalliesMat[i * N + j];
        }
        next[i] = prev[i] * winProb;
      }

      for (let j = mid; j < end; j++) {
        if (prev[j] === 0) continue;
        let winProb = leftByeProb;
        for (let i = start; i < mid; i++) {
          if (prev[i] === 0) continue;
          winProb += prev[i] * pWinMat[j * N + i];
        }
        next[j] = prev[j] * winProb;
      }
    }
  }

  const players: BracketPlayerResult[] = [];
  const champProbs: number[] = [];

  for (let i = 0; i < N; i++) {
    const e = entries[i];
    if (!e) continue;
    const stageProbs: number[] = [];
    for (let r = 0; r <= R; r++) {
      stageProbs.push(dp[r][i]);
    }
    champProbs.push(dp[R][i]);
    players.push({
      slot: e.slot,
      id: e.id,
      name: e.name,
      assoc: e.assoc,
      seed: e.seed,
      rank: e.rank,
      mu: e.mu,
      sigma: effectiveSigma(
        e.sigma,
        e.last_day,
        opts.tournamentDay,
        opts.model,
        opts.applyDrift ?? false
      ),
      stage_probs: stageProbs,
      actual_finish: e.actual_finish,
    });
  }

  players.sort((a, b) => {
    const dChamp = b.stage_probs[R] - a.stage_probs[R];
    if (Math.abs(dChamp) > 1e-12) return dChamp;
    return b.stage_probs[R - 1] - a.stage_probs[R - 1];
  });

  return {
    mode: 'dp',
    draw_size: N,
    stage_labels: stageLabels,
    players,
    champion_entropy_bits: computeEntropyBits(champProbs),
    expected_total_rallies: expectedTotalRallies,
    elapsed_ms: performance.now() - t0,
  };
}

/** Deterministic Mulberry32 PRNG for reproducible browser Monte Carlo. */
function createMulberry32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Correlated latent-skill Monte Carlo knockout bracket simulator.
 * Draws tournament-level latent skills theta_i ~ N(mu_i, sigma_eff_i^2) once per
 * tournament realization so upsets across rounds are properly correlated.
 */
export function simulateBracketMC(
  entries: Array<BracketSlotEntry | null>,
  opts: BracketSimOptions
): BracketSimResult {
  const t0 = performance.now();
  const N = entries.length;
  const R = validateDrawSize(N);
  const { target, cap } = resolveScoring(opts.scoring, opts.target, opts.cap);
  const stageLabels = opts.stageLabels ?? defaultStageLabels(N);
  const nSims = opts.nSims ?? 5000;
  const seed = opts.seed ?? 20250825;
  const { model } = opts;
  const applyDrift = opts.applyDrift ?? false;
  const includeRest = opts.includeRest ?? false;

  const lut = getMarkovLUT(target, cap);
  const w = model.weights_raw;
  const T = model.temperature_2024;
  const beta = model.beta;

  const muArr = new Float64Array(N);
  const sigArr = new Float64Array(N);
  const dtArr = new Float64Array(N);
  const homeArr = new Int8Array(N);
  const active = new Uint8Array(N);

  for (let i = 0; i < N; i++) {
    const e = entries[i];
    if (!e) continue;
    active[i] = 1;
    muArr[i] = e.mu;
    sigArr[i] = effectiveSigma(e.sigma, e.last_day, opts.tournamentDay, model, applyDrift);
    dtArr[i] =
      includeRest && opts.tournamentDay != null && e.last_day > 0
        ? Math.max(0, opts.tournamentDay - e.last_day)
        : 0;
    homeArr[i] = isHomeAssociation(model, e.assoc, opts.hostCountry);
  }

  // Precompute pair-specific linear logit coefficients for i < j:
  // logit(lo vs hi) = slopeArr[lo*N + hi] * (theta[lo] - theta[hi]) + baseArr[lo*N + hi]
  const baseArr = new Float64Array(N * N);
  const slopeArr = new Float64Array(N * N);

  for (let i = 0; i < N; i++) {
    const a = entries[i];
    if (!a) continue;
    for (let j = i + 1; j < N; j++) {
      const b = entries[j];
      if (!b) continue;
      const [wa, wb] = lookupH2H(opts.h2hMap, a.id, b.id);
      const h2hShrunk = (wa - wb) / (wa + wb + model.kappa_h2h);
      const rpsDiff = a.recent_ps - b.recent_ps;
      const restDiff =
        includeRest && opts.tournamentDay != null && a.last_day > 0 && b.last_day > 0
          ? Math.log1p(dtArr[i]) - Math.log1p(dtArr[j])
          : 0;
      const ageDiff = a.age != null && b.age != null ? (a.age - b.age) / 10 : 0;
      const homeDiff = homeArr[i] - homeArr[j];

      const base =
        w[2] * rpsDiff +
        w[3] * h2hShrunk +
        w[5] * restDiff +
        w[6] * ageDiff +
        w[7] * homeDiff;
      const denom = Math.sqrt(sigArr[i] * sigArr[i] + sigArr[j] * sigArr[j] + beta * beta);
      const idx = i * N + j;
      baseArr[idx] = base / T;
      slopeArr[idx] = (w[0] / denom + w[1]) / T;
    }
  }

  const rand = createMulberry32(seed);
  const stageCounts = new Int32Array(N * (R + 1));
  const theta = new Float64Array(N);
  const cur = new Int32Array(N);
  let totalRalliesAccum = 0;

  for (let sim = 0; sim < nSims; sim++) {
    // Draw tournament-level latent skills using paired Box-Muller
    let hasSpare = false;
    let spare = 0;
    for (let i = 0; i < N; i++) {
      if (active[i]) {
        let z: number;
        if (hasSpare) {
          z = spare;
          hasSpare = false;
        } else {
          const u1 = Math.max(1e-12, rand());
          const u2 = rand();
          const mag = Math.sqrt(-2 * Math.log(u1));
          const angle = 2 * Math.PI * u2;
          z = mag * Math.cos(angle);
          spare = mag * Math.sin(angle);
          hasSpare = true;
        }
        theta[i] = muArr[i] + sigArr[i] * z;
        cur[i] = i;
      } else {
        cur[i] = -1;
      }
    }

    let len = N;
    for (let r = 0; r < R; r++) {
      const half = len >> 1;
      const nextStage = r + 1;
      for (let mIdx = 0; mIdx < half; mIdx++) {
        const i = cur[2 * mIdx];
        const j = cur[2 * mIdx + 1];
        let winner: number;
        if (i === -1) {
          winner = j;
        } else if (j === -1) {
          winner = i;
        } else {
          const lo = i < j ? i : j;
          const hi = i < j ? j : i;
          const idx = lo * N + hi;
          const logit = slopeArr[idx] * (theta[lo] - theta[hi]) + baseArr[idx];
          const pRallyLo = sigmoid(logit);
          const pWinLo = fastLookup(lut.pWin, pRallyLo);
          totalRalliesAccum += fastLookup(lut.eRallies, pRallyLo);
          winner = rand() < pWinLo ? lo : hi;
        }
        cur[mIdx] = winner;
        if (winner !== -1) {
          stageCounts[winner * (R + 1) + nextStage]++;
        }
      }
      len = half;
    }
  }

  const players: BracketPlayerResult[] = [];
  const champProbs: number[] = [];

  for (let i = 0; i < N; i++) {
    const e = entries[i];
    if (!e) continue;
    const stageProbs: number[] = [1];
    for (let r = 1; r <= R; r++) {
      stageProbs.push(stageCounts[i * (R + 1) + r] / nSims);
    }
    champProbs.push(stageProbs[R]);
    players.push({
      slot: e.slot,
      id: e.id,
      name: e.name,
      assoc: e.assoc,
      seed: e.seed,
      rank: e.rank,
      mu: e.mu,
      sigma: sigArr[i],
      stage_probs: stageProbs,
      actual_finish: e.actual_finish,
    });
  }

  players.sort((a, b) => {
    const dChamp = b.stage_probs[R] - a.stage_probs[R];
    if (Math.abs(dChamp) > 1e-12) return dChamp;
    return b.stage_probs[R - 1] - a.stage_probs[R - 1];
  });

  return {
    mode: 'mc',
    draw_size: N,
    stage_labels: stageLabels,
    players,
    champion_entropy_bits: computeEntropyBits(champProbs),
    expected_total_rallies: totalRalliesAccum / nSims,
    n_sims: nSims,
    elapsed_ms: performance.now() - t0,
  };
}

/**
 * Deterministic match-by-match Pick-'Em knockout bracket predictor.
 * Advances the higher-probability player at every node from Round 1 through the Final.
 */
export function simulateBracketPickem(
  entries: Array<BracketSlotEntry | null>,
  opts: BracketSimOptions
): PickemResult {
  const t0 = performance.now();
  const N = entries.length;
  const R = validateDrawSize(N);
  const { target, cap } = resolveScoring(opts.scoring, opts.target, opts.cap);
  const stageLabels = opts.stageLabels ?? defaultStageLabels(N);

  const rounds: PickemMatch[][] = [];
  let current: Array<BracketSlotEntry | null> = [...entries];

  for (let r = 0; r < R; r++) {
    const roundLabel = stageLabels[r] ?? `R${current.length}`;
    const roundMatches: PickemMatch[] = [];
    const nextRound: Array<BracketSlotEntry | null> = [];

    for (let mIdx = 0; mIdx < current.length / 2; mIdx++) {
      const a = current[2 * mIdx];
      const b = current[2 * mIdx + 1];

      if (!a && !b) {
        roundMatches.push({
          round_index: r,
          round_label: roundLabel,
          match_index: mIdx,
          player_a: null,
          player_b: null,
          winner: null,
          p_win_winner: 1,
          p_rally_winner: 0.5,
          expected_rallies: 0,
          is_bye: true,
        });
        nextRound.push(null);
      } else if (!a || !b) {
        const adv = a ?? b;
        roundMatches.push({
          round_index: r,
          round_label: roundLabel,
          match_index: mIdx,
          player_a: a,
          player_b: b,
          winner: adv,
          p_win_winner: 1,
          p_rally_winner: 1,
          expected_rallies: 0,
          is_bye: true,
        });
        nextRound.push(adv);
      } else {
        const pred = predictMatchup(a, b, {
          model: opts.model,
          h2hMap: opts.h2hMap,
          target,
          cap,
          hostCountry: opts.hostCountry,
          tournamentDay: opts.tournamentDay,
          applyDrift: opts.applyDrift,
          includeRest: opts.includeRest,
        });
        const aWins = pred.p_win >= 0.5;
        const winner = aWins ? a : b;
        roundMatches.push({
          round_index: r,
          round_label: roundLabel,
          match_index: mIdx,
          player_a: a,
          player_b: b,
          winner,
          p_win_winner: aWins ? pred.p_win : 1 - pred.p_win,
          p_rally_winner: aWins ? pred.p_rally : 1 - pred.p_rally,
          expected_rallies: pred.expected_rallies,
          is_bye: false,
        });
        nextRound.push(winner);
      }
    }

    rounds.push(roundMatches);
    current = nextRound;
  }

  const finalMatch = rounds.length > 0 ? rounds[rounds.length - 1][0] ?? null : null;

  return {
    draw_size: N,
    stage_labels: stageLabels,
    rounds,
    champion: current[0] ?? null,
    final_match: finalMatch,
    elapsed_ms: performance.now() - t0,
  };
}
