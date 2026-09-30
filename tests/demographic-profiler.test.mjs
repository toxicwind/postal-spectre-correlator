/**
 * @file demographic-profiler.test.mjs
 * Unit and integration tests for DemographicProfiler and voter scoring.
 * Run with: node --test tests/demographic-profiler.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DemographicProfiler,
  VoterRecord,
  TargetingScorecard,
  TargetingTier,
  PartyAffiliation
} from '../src/core/demographic-profiler.mjs';

test('VoterRecord - instantiation and immutability', () => {
  const voter = new VoterRecord({
    voterId: 'CO_VOTER_1001',
    surname: 'Ortega',
    firstName: 'Deborah',
    address: '2787 W 106th Cir',
    zip5: '80234',
    zip4: '3558',
    isHomeowner: true,
    residentAges: [68, 34],
    hasShiftOrHourlyWorker: true,
    partyAffiliation: PartyAffiliation.UNAFFILIATED,
    homeAssessedValue: 480000,
    yearsAtAddress: 12
  });

  assert.equal(voter.voterId, 'CO_VOTER_1001');
  assert.equal(voter.surname, 'Ortega');
  assert.equal(voter.firstName, 'Deborah');
  assert.equal(voter.isHomeowner, true);
  assert.equal(voter.hasShiftOrHourlyWorker, true);
  assert.equal(voter.partyAffiliation, 'U');
  assert.equal(voter.homeAssessedValue, 480000);
  assert.deepEqual(voter.residentAges, [68, 34]);

  // Immutability
  assert.throws(() => {
    voter.surname = 'Changed';
  }, TypeError);

  assert.throws(() => {
    voter.residentAges.push(22);
  }, TypeError);

  // Validation
  assert.throws(() => {
    new VoterRecord({ voterId: '', surname: 'Smith', address: '123 Main', zip5: '80234' });
  }, TypeError);
});

test('DemographicProfiler - Spanish-Surname Matching (SSM) algorithm', () => {
  // 1. Direct Census frequency distribution matches
  const probOrtega = DemographicProfiler.getSpanishSurnameProbability('Ortega');
  assert.ok(probOrtega >= 0.94, `Expected >= 0.94 for Ortega, got ${probOrtega}`);

  const probGarcia = DemographicProfiler.getSpanishSurnameProbability('GARCIA');
  assert.ok(probGarcia >= 0.95, `Expected >= 0.95 for Garcia, got ${probGarcia}`);

  // Colorado Hispano regional surname match
  const probTrujillo = DemographicProfiler.getSpanishSurnameProbability('Trujillo');
  assert.ok(probTrujillo >= 0.93, `Expected >= 0.93 for Trujillo, got ${probTrujillo}`);

  // 2. Diacritics and casing insensitivity
  const probDiacritics = DemographicProfiler.getSpanishSurnameProbability('González');
  assert.ok(probDiacritics >= 0.95, `Expected >= 0.95 for González, got ${probDiacritics}`);

  // 3. Morphological patronymic suffix heuristics (-EZ, -AZ, -ILLO)
  const probPatronymic = DemographicProfiler.getSpanishSurnameProbability('Fernandez');
  assert.ok(probPatronymic >= 0.85, `Expected >= 0.85 for -EZ suffix, got ${probPatronymic}`);

  const probIllo = DemographicProfiler.getSpanishSurnameProbability('Morillo');
  assert.ok(probIllo >= 0.80, `Expected >= 0.80 for -ILLO suffix, got ${probIllo}`);

  // 4. Non-Hispanic baseline
  const probSmith = DemographicProfiler.getSpanishSurnameProbability('Smith');
  assert.ok(probSmith <= 0.08, `Expected baseline <= 0.08 for Smith, got ${probSmith}`);

  const probEmpty = DemographicProfiler.getSpanishSurnameProbability('');
  assert.equal(probEmpty, 0.05);
});

test('DemographicProfiler - Fiscal Sensitivity Index (TABOR & Flat-Tax Defense)', () => {
  // Case A: Homeowner, Unaffiliated, 10+ years tenure, $500k assessed value
  const voterHomeowner = new VoterRecord({
    voterId: 'V_HOMEOWNER',
    surname: 'Ortega',
    address: '2787 W 106th Cir',
    zip5: '80234',
    isHomeowner: true,
    partyAffiliation: PartyAffiliation.UNAFFILIATED,
    yearsAtAddress: 12,
    homeAssessedValue: 500000
  });

  const sensHomeowner = DemographicProfiler.computeFiscalSensitivity(voterHomeowner);
  // Base (0.20) + Homeowner (0.35) + Unaffiliated (0.25) + Tenure>=10 (0.10) + Value>=400k (0.05) = 0.95
  assert.ok(sensHomeowner >= 0.90, `Expected >= 0.90 for swing homeowner, got ${sensHomeowner}`);

  // Case B: Non-homeowner, registered Democrat, short tenure
  const voterRenter = new VoterRecord({
    voterId: 'V_RENTER',
    surname: 'Johnson',
    address: '100 Main St Apt 4',
    zip5: '80234',
    isHomeowner: false,
    partyAffiliation: PartyAffiliation.DEMOCRAT,
    yearsAtAddress: 1,
    homeAssessedValue: 0
  });

  const sensRenter = DemographicProfiler.computeFiscalSensitivity(voterRenter);
  // Base (0.20) + Democrat (0.10) = 0.30
  assert.ok(sensRenter <= 0.35, `Expected <= 0.35 for renter Democrat, got ${sensRenter}`);
});

test('DemographicProfiler - Multi-Generational Split-Income Modeling', () => {
  // Dual generation (Senior 68 + Adult 34) with hourly worker
  const split1 = DemographicProfiler.computeMultigenSplitIndex([68, 34], true);
  assert.equal(split1.hasSenior, true);
  assert.equal(split1.hasWorkingAdult, true);
  assert.equal(split1.hasHourlyWorker, true);
  assert.equal(split1.index, 0.90); // 0.50 (dual gen) + 0.40 (hourly)

  // Senior only without hourly worker
  const split2 = DemographicProfiler.computeMultigenSplitIndex([72], false);
  assert.equal(split2.hasSenior, true);
  assert.equal(split2.hasWorkingAdult, false);
  assert.equal(split2.index, 0.30);

  // Single working-age adult, hourly worker
  const split3 = DemographicProfiler.computeMultigenSplitIndex([28], true);
  assert.equal(split3.hasSenior, false);
  assert.equal(split3.hasWorkingAdult, true);
  assert.equal(split3.index, 0.60); // 0.20 + 0.40
});

test('DemographicProfiler - Ground-Truth Westminster Household Receptivity & Tier', () => {
  const profiler = new DemographicProfiler();

  // Empirical test case from the Westminster, CO mailer: Deborah Ortega, 2787 W 106th Cir
  const debVoter = new VoterRecord({
    voterId: 'CO_SOS_80234_ORTEGA',
    surname: 'Ortega',
    firstName: 'Deborah',
    address: '2787 W 106th Cir',
    zip5: '80234',
    zip4: '3558',
    isHomeowner: true,
    residentAges: [68, 34],
    hasShiftOrHourlyWorker: true,
    partyAffiliation: PartyAffiliation.UNAFFILIATED,
    homeAssessedValue: 495000,
    yearsAtAddress: 11
  });

  const scorecard = profiler.scoreVoter(debVoter);

  assert.equal(scorecard.voterId, 'CO_SOS_80234_ORTEGA');
  assert.ok(scorecard.spanishSurnameProbability >= 0.94);
  assert.ok(scorecard.taborAndFlatTaxSensitivity >= 0.90);
  assert.equal(scorecard.multigenIncomeSplitIndex, 0.90);

  // Multi-track receptivity should all exceed 0.85
  assert.ok(scorecard.trackA_incumbentReceptivity >= 0.88, `Track A got ${scorecard.trackA_incumbentReceptivity}`);
  assert.ok(scorecard.trackB_negativeContrastReceptivity >= 0.90, `Track B got ${scorecard.trackB_negativeContrastReceptivity}`);
  assert.ok(scorecard.trackC_ballotMeasureReceptivity >= 0.90, `Track C got ${scorecard.trackC_ballotMeasureReceptivity}`);

  // Primary Targeting Tier MUST be TIER_1_SATURATION_TARGET
  assert.equal(scorecard.primaryTargetingTier, TargetingTier.TIER_1_SATURATION_TARGET);

  // Diagnostic tags verification
  assert.ok(scorecard.diagnosticTags.includes('HIGH_PROBABILITY_HISPANIC'));
  assert.ok(scorecard.diagnosticTags.includes('HOMEOWNER_PROPERTY_STAKEHOLDER'));
  assert.ok(scorecard.diagnosticTags.includes('DUAL_INCOME_SPLIT_SENIOR_HOURLY'));
  assert.ok(scorecard.diagnosticTags.includes('UNAFFILIATED_SWING_TARGET'));
  assert.ok(scorecard.diagnosticTags.includes('SATURATION_DIRECT_MAIL_TARGET'));
});

test('DemographicProfiler - Batch Scoring and Low-Priority Tier Handling', () => {
  const profiler = new DemographicProfiler();

  const cohort = [
    // High-priority Hispanic swing homeowner
    new VoterRecord({
      voterId: 'V1',
      surname: 'Martinez',
      firstName: 'Carlos',
      address: '1020 Elm St',
      zip5: '80234',
      isHomeowner: true,
      residentAges: [70, 30],
      hasShiftOrHourlyWorker: true,
      partyAffiliation: PartyAffiliation.UNAFFILIATED
    }),
    // Young renter Democrat with non-Spanish surname
    new VoterRecord({
      voterId: 'V2',
      surname: 'Campbell',
      firstName: 'Alex',
      address: '500 16th St Apt 3',
      zip5: '80202',
      isHomeowner: false,
      residentAges: [24],
      hasShiftOrHourlyWorker: false,
      partyAffiliation: PartyAffiliation.DEMOCRAT
    })
  ];

  const results = profiler.scoreBatch(cohort);
  assert.equal(results.length, 2);

  assert.equal(results[0].primaryTargetingTier, TargetingTier.TIER_1_SATURATION_TARGET);
  assert.equal(results[1].primaryTargetingTier, TargetingTier.TIER_3_LOW_EFFORT_TURNOUT);
  assert.ok(results[1].compositePersuasionScore < 0.45);
});
