import { fc } from '@fast-check/vitest';

const globalParameters: fc.GlobalParameters = {};

// Pin seed when FAST_CHECK_SEED is set, or under Stryker; keep random seeds for normal runs.
const rawSeed = process.env.FAST_CHECK_SEED;
if (rawSeed !== undefined) {
  const seed = Number(rawSeed);
  if (rawSeed.trim() === '' || !Number.isSafeInteger(seed)) {
    throw new Error(`FAST_CHECK_SEED must be an integer, got "${rawSeed}"`);
  }
  globalParameters.seed = seed;
} else if (process.env.STRYKER_MUTATOR_WORKER !== undefined) {
  globalParameters.seed = 2026;
}

// Matches fast-check's default numRuns.
const DEFAULT_NUM_RUNS = 100;

const rawMultiplier = process.env.FAST_CHECK_NUM_RUNS_MULTIPLIER;
if (rawMultiplier !== undefined) {
  const multiplier = Number(rawMultiplier);
  if (rawMultiplier.trim() === '' || !Number.isSafeInteger(multiplier) || multiplier < 1) {
    throw new Error(
      `FAST_CHECK_NUM_RUNS_MULTIPLIER must be a positive integer, got "${rawMultiplier}"`,
    );
  }
  globalParameters.numRuns = DEFAULT_NUM_RUNS * multiplier;
}

if (Object.keys(globalParameters).length > 0) {
  fc.configureGlobal(globalParameters);
}
