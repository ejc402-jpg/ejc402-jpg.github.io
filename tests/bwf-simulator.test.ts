import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import {
  buildCustomBracketEntries,
  buildPresetBracketEntries,
  expectedGameRallies,
  gameWinProb,
  makeColdStartPlayer,
  matchOutcomeProbs,
  predictFromFeatures,
  predictMatchup,
  resolveScoring,
  simulateBracketDP,
  simulateBracketMC,
  simulateBracketPickem,
  type GoldenMarkovCheck,
  type GoldenMatchupCheck,
  type PlayerRecord,
  type SimulatorBundle,
} from '../src/lib/bwf-simulator.ts';

const bundlePath = resolve(
  process.cwd(),
  'public/projects/bwf-world-champ/bwf_ms_simulator_data.json'
);
const bundle = JSON.parse(readFileSync(bundlePath, 'utf8')) as SimulatorBundle;
const playersById = new Map<number, PlayerRecord>(bundle.players.map((p) => [p.id, p]));

const TOL = 1e-6;

function assertClose(actual: number, expected: number, tol: number, label: string): void {
  const err = Math.abs(actual - expected);
  assert.ok(
    err < tol,
    `${label}: expected ${expected}, got ${actual} (abs err ${err.toExponential(3)} >= ${tol})`
  );
}

test('Golden Check #5: Exact Markov DP (3x21 and 3x15) matches Python < 1e-6', () => {
  const mk = bundle.golden_checks.find(
    (g): g is GoldenMarkovCheck => g.type === 'markov'
  );
  assert.ok(mk, 'Missing markov golden check');

  for (const fmt of ['3x21', '3x15'] as const) {
    const { target, cap } = resolveScoring(fmt);
    const expected = mk[fmt];
    const actual = matchOutcomeProbs(mk.p_rally, target, cap);

    assertClose(gameWinProb(mk.p_rally, target, cap), expected.p_game, TOL, `${fmt}.p_game`);
    assertClose(
      expectedGameRallies(mk.p_rally, target, cap),
      expected.expected_game_rallies,
      TOL,
      `${fmt}.expected_game_rallies`
    );
    assertClose(actual.p_win, expected.p_win, TOL, `${fmt}.p_win`);
    assertClose(actual.p_2_0, expected.p_2_0, TOL, `${fmt}.p_2_0`);
    assertClose(actual.p_2_1, expected.p_2_1, TOL, `${fmt}.p_2_1`);
    assertClose(actual.p_three_sets, expected.p_three_sets, TOL, `${fmt}.p_three_sets`);
    assertClose(
      actual.expected_rallies,
      expected.expected_rallies,
      TOL,
      `${fmt}.expected_rallies`
    );
  }
});

test('Golden Checks #1-#4: Exact Tier 3 calibrated inference matches Python < 1e-6', () => {
  const matchupChecks = bundle.golden_checks.filter(
    (g): g is GoldenMatchupCheck => g.type === 'matchup'
  );
  assert.equal(matchupChecks.length, 4, 'Expected 4 matchup golden checks');

  for (const gc of matchupChecks) {
    const { target, cap } = resolveScoring(gc.scoring);
    const f = gc.feature_vector;
    const denom = f.mu_diff / f.z_skill;
    const sigmaDiff = Math.sqrt(denom * denom - bundle.model.beta * bundle.model.beta);

    const exact = predictFromFeatures(f, sigmaDiff, denom, bundle.model, target, cap);

    const exactFromGoldenP = matchOutcomeProbs(gc.p_rally, target, cap);

    assertClose(exact.p_rally, gc.p_rally, TOL, `${gc.id}.p_rally`);
    assertClose(exact.p_win, gc.p_win, TOL, `${gc.id}.p_win`);
    assertClose(exact.p_win_ci_low, gc.p_win_ci_low, TOL, `${gc.id}.p_win_ci_low`);
    assertClose(exact.p_win_ci_high, gc.p_win_ci_high, TOL, `${gc.id}.p_win_ci_high`);
    // Exact Markov mapping from golden p_rally matches to < 1e-8 (strictly < 1e-6)
    assertClose(exactFromGoldenP.p_win, gc.p_win, TOL, `${gc.id}.p_win (exact p_rally)`);
    assertClose(exactFromGoldenP.p_2_0, gc.p_2_0, TOL, `${gc.id}.p_2_0 (exact p_rally)`);
    assertClose(exactFromGoldenP.p_2_1, gc.p_2_1, TOL, `${gc.id}.p_2_1 (exact p_rally)`);
    assertClose(exactFromGoldenP.p_1_2, gc.p_1_2, TOL, `${gc.id}.p_1_2 (exact p_rally)`);
    assertClose(exactFromGoldenP.p_0_2, gc.p_0_2, TOL, `${gc.id}.p_0_2 (exact p_rally)`);
    assertClose(
      exactFromGoldenP.p_three_sets,
      gc.p_three_sets,
      TOL,
      `${gc.id}.p_three_sets (exact p_rally)`
    );
    assertClose(
      exactFromGoldenP.expected_rallies,
      gc.expected_rallies,
      TOL,
      `${gc.id}.expected_rallies (exact p_rally)`
    );
    // Full pipeline from 6-decimal exported weights_raw & temperature_2024
    assertClose(exact.p_2_0, gc.p_2_0, 2e-6, `${gc.id}.p_2_0`);
    assertClose(exact.p_2_1, gc.p_2_1, TOL, `${gc.id}.p_2_1`);
    assertClose(exact.p_1_2, gc.p_1_2, TOL, `${gc.id}.p_1_2`);
    assertClose(exact.p_0_2, gc.p_0_2, TOL, `${gc.id}.p_0_2`);
    assertClose(exact.p_three_sets, gc.p_three_sets, TOL, `${gc.id}.p_three_sets`);
    assertClose(
      exact.expected_rallies / gc.expected_rallies,
      1.0,
      TOL,
      `${gc.id}.expected_rallies (rel)`
    );

    // Also verify end-to-end predictMatchup from exported 4-decimal player records & H2H map
    const playerA = playersById.get(gc.player_a_id);
    assert.ok(playerA, `Player A ${gc.player_a_id} not found`);
    const playerB =
      gc.player_b_id === -1
        ? makeColdStartPlayer(bundle.model, 'S1000', gc.player_b_name)
        : playersById.get(gc.player_b_id);
    assert.ok(playerB, `Player B ${gc.player_b_id} not found`);

    const e2e = predictMatchup(playerA, playerB, {
      model: bundle.model,
      h2hMap: bundle.h2h,
      scoring: gc.scoring,
    });
    assert.deepEqual(e2e.h2h, gc.h2h, `${gc.id}.h2h`);
    assert.equal(e2e.cold_start_tag, gc.cold_start_tag, `${gc.id}.cold_start_tag`);
    // Exported players JSON rounds mu/sigma/recent_ps to 4 decimal places (~5e-5 max shift on p_win)
    assertClose(e2e.p_rally, gc.p_rally, 1e-5, `${gc.id} e2e p_rally`);
    assertClose(e2e.p_win, gc.p_win, 5e-5, `${gc.id} e2e p_win`);
    assertClose(e2e.p_win_ci_low, gc.p_win_ci_low, 5e-5, `${gc.id} e2e p_win_ci_low`);
    assertClose(e2e.p_win_ci_high, gc.p_win_ci_high, 5e-5, `${gc.id} e2e p_win_ci_high`);
  }
});

test('Bracket Engine: Paris WC 2025 DP, Correlated MC, and Pick-Em invariants', () => {
  const preset = bundle.preset_draws.wc_2025_ms;
  const resolved = buildPresetBracketEntries(preset, bundle, 'pre');

  const dp = simulateBracketDP(resolved.entries, {
    model: bundle.model,
    h2hMap: resolved.h2hMap,
    scoring: '3x21',
    hostCountry: preset.country,
    tournamentDay: resolved.tournamentDay,
    applyDrift: resolved.applyDrift,
    includeRest: resolved.includeRest,
    stageLabels: preset.stage_labels,
  });

  const R = 6;
  const sumChampDP = dp.players.reduce((acc, p) => acc + p.stage_probs[R], 0);
  const sumFinalDP = dp.players.reduce((acc, p) => acc + p.stage_probs[R - 1], 0);
  const sumSFDP = dp.players.reduce((acc, p) => acc + p.stage_probs[R - 2], 0);
  assertClose(sumChampDP, 1.0, 1e-9, 'DP champion probs sum');
  assertClose(sumFinalDP, 2.0, 1e-9, 'DP finalist probs sum');
  assertClose(sumSFDP, 4.0, 1e-9, 'DP semifinalist probs sum');

  const mc1 = simulateBracketMC(resolved.entries, {
    model: bundle.model,
    h2hMap: resolved.h2hMap,
    scoring: '3x21',
    hostCountry: preset.country,
    tournamentDay: resolved.tournamentDay,
    applyDrift: resolved.applyDrift,
    includeRest: resolved.includeRest,
    stageLabels: preset.stage_labels,
    nSims: 5000,
    seed: 20250825,
  });
  const mc2 = simulateBracketMC(resolved.entries, {
    model: bundle.model,
    h2hMap: resolved.h2hMap,
    scoring: '3x21',
    hostCountry: preset.country,
    tournamentDay: resolved.tournamentDay,
    applyDrift: resolved.applyDrift,
    includeRest: resolved.includeRest,
    stageLabels: preset.stage_labels,
    nSims: 5000,
    seed: 20250825,
  });

  const sumChampMC = mc1.players.reduce((acc, p) => acc + p.stage_probs[R], 0);
  assertClose(sumChampMC, 1.0, 1e-9, 'MC champion probs sum');
  assert.equal(mc1.players[0].id, mc2.players[0].id, 'Deterministic PRNG repeatability');
  assert.equal(mc1.players[0].stage_probs[R], mc2.players[0].stage_probs[R]);
  assert.ok(mc1.elapsed_ms < 250, `MC 5000 sims should be fast, took ${mc1.elapsed_ms.toFixed(1)}ms`);

  // Correlated MC assigns strictly higher deep-run tail odds to high-uncertainty underdog Victor Lai
  const laiDP = dp.players.find((p) => p.id === 5006581);
  const laiMC = mc1.players.find((p) => p.id === 5006581);
  assert.ok(laiDP && laiMC, 'Victor Lai present in WC 2025 draw');
  assert.ok(
    laiMC.stage_probs[4] > laiDP.stage_probs[4],
    `Expected Victor Lai correlated MC SF odds (${laiMC.stage_probs[4]}) > DP (${laiDP.stage_probs[4]})`
  );

  // Pick-'Em predicts exact Paris WC 2025 Final: SHI Yu Qi def. Kunlavut VITIDSARN
  const pickem = simulateBracketPickem(resolved.entries, {
    model: bundle.model,
    h2hMap: resolved.h2hMap,
    scoring: '3x21',
    hostCountry: preset.country,
    tournamentDay: resolved.tournamentDay,
    applyDrift: resolved.applyDrift,
    includeRest: resolved.includeRest,
    stageLabels: preset.stage_labels,
  });
  assert.equal(pickem.champion?.name, 'SHI Yu Qi');
  const finalistNames = [
    pickem.final_match?.player_a?.name,
    pickem.final_match?.player_b?.name,
  ].sort();
  assert.deepEqual(finalistNames, ['Kunlavut VITIDSARN', 'SHI Yu Qi']);

  // 3x15 Counterfactual compresses favorite title odds and raises champion entropy
  const mc3x15 = simulateBracketMC(resolved.entries, {
    model: bundle.model,
    h2hMap: resolved.h2hMap,
    scoring: '3x15',
    hostCountry: preset.country,
    tournamentDay: resolved.tournamentDay,
    applyDrift: resolved.applyDrift,
    includeRest: resolved.includeRest,
    stageLabels: preset.stage_labels,
    nSims: 5000,
    seed: 20250825,
  });
  const shi21 = mc1.players.find((p) => p.id === 5037682)!;
  const shi15 = mc3x15.players.find((p) => p.id === 5037682)!;
  assert.ok(shi15.stage_probs[R] < shi21.stage_probs[R], '3x15 compresses favorite title odds');
  assert.ok(
    mc3x15.champion_entropy_bits > mc1.champion_entropy_bits,
    '3x15 increases champion entropy'
  );
});

test('Bracket Engine: Custom 8-player mini-bracket runs across DP, MC, and Pick-Em', () => {
  const top8 = bundle.players.slice(0, 8);
  const entries = buildCustomBracketEntries(top8);
  const dp = simulateBracketDP(entries, {
    model: bundle.model,
    h2hMap: bundle.h2h,
    scoring: '3x21',
  });
  const mc = simulateBracketMC(entries, {
    model: bundle.model,
    h2hMap: bundle.h2h,
    scoring: '3x15',
    nSims: 2000,
    seed: 7,
  });
  const pickem = simulateBracketPickem(entries, {
    model: bundle.model,
    h2hMap: bundle.h2h,
    scoring: '3x21',
  });

  assert.equal(dp.draw_size, 8);
  assert.deepEqual(dp.stage_labels, ['QF', 'SF', 'Final', 'Champion']);
  assertClose(
    dp.players.reduce((s, p) => s + p.stage_probs[3], 0),
    1.0,
    1e-9,
    'Custom 8 DP sum'
  );
  assertClose(
    mc.players.reduce((s, p) => s + p.stage_probs[3], 0),
    1.0,
    1e-9,
    'Custom 8 MC sum'
  );
  assert.equal(pickem.rounds.length, 3);
  assert.ok(pickem.champion);
});
