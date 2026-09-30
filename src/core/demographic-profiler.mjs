/**
 * @file demographic-profiler.mjs
 * @package @sovereign/postal-spectre
 *
 * Demographic Receptivity Profiler & Voter File Behavioral Modeling Engine.
 *
 * Core Capabilities:
 * - Spanish-Surname Matching (SSM) algorithm calibrated to U.S. Census Bureau Hispanic frequency distributions.
 * - Colorado Property Owner Fiscal Sensitivity Index (TABOR / flat-tax baseline defense).
 * - Multi-Generational Split-Income Modeling (concurrent Social Security retirement + hourly/shift wage vulnerability).
 * - Multi-Track Receptivity Scoring & Targeting Tier Assignment (Tier 1 Saturation vs Tier 2 Persuasion vs Tier 3 Turnout).
 *
 * Strict modern ESM. Zero external runtime dependencies.
 */

/**
 * Standardized targeting allocation tiers.
 * @readonly
 * @enum {string}
 */
export const TargetingTier = Object.freeze({
  TIER_1_SATURATION_TARGET: 'TIER_1_SATURATION_TARGET',
  TIER_2_SECONDARY_PERSUASION: 'TIER_2_SECONDARY_PERSUASION',
  TIER_3_LOW_EFFORT_TURNOUT: 'TIER_3_LOW_EFFORT_TURNOUT'
});

/**
 * Political party registration classifications.
 * @readonly
 * @enum {string}
 */
export const PartyAffiliation = Object.freeze({
  UNAFFILIATED: 'U',
  REPUBLICAN: 'REP',
  DEMOCRAT: 'DEM',
  LIBERTARIAN: 'LIB',
  GREEN: 'GRN',
  OTHER: 'OTH'
});

/**
 * High-probability Hispanic surnames from U.S. Census Bureau distributions,
 * including regional Southwestern/Colorado Hispano lineages.
 * Keyed by uppercase surname to empirical Hispanic population frequency ratio.
 * @type {Readonly<Record<string, number>>}
 */
export const CENSUS_SPANISH_SURNAMES = Object.freeze({
  // Top national Census frequency distributions (>90% Hispanic identity)
  'ORTEGA': 0.942,
  'GARCIA': 0.954,
  'MARTINEZ': 0.941,
  'RODRIGUEZ': 0.957,
  'HERNANDEZ': 0.956,
  'LOPEZ': 0.948,
  'GONZALEZ': 0.958,
  'PEREZ': 0.946,
  'SANCHEZ': 0.938,
  'RAMIREZ': 0.949,
  'TORRES': 0.932,
  'FLORES': 0.943,
  'RIVERA': 0.925,
  'GOMEZ': 0.937,
  'DIAZ': 0.934,
  'REYES': 0.931,
  'MORALES': 0.929,
  'CRUZ': 0.918,
  'ORTIZ': 0.924,
  'GUTIERREZ': 0.947,
  'CHAVEZ': 0.935,
  'RAMOS': 0.926,
  'VAZQUEZ': 0.945,
  'CASTILLO': 0.939,
  'SILVA': 0.824,
  'MENDOZA': 0.946,
  'AGUILAR': 0.944,
  'GUZMAN': 0.941,
  'SALAZAR': 0.936,
  'DELGADO': 0.933,
  'ALVAREZ': 0.942,
  'MENDEZ': 0.935,
  'HERRERA': 0.937,
  'MEDINA': 0.932,
  'VARGAS': 0.936,
  'CASTRO': 0.921,
  'GUERRERO': 0.941,
  'SOTO': 0.932,
  'CORTEZ': 0.930,
  'RIOS': 0.925,
  'VEGA': 0.923,
  'ROMERO': 0.914,
  'ESPINOZA': 0.940,
  'ROJAS': 0.936,
  'CARRILLO': 0.941,
  'MUNOZ': 0.943,
  'VALENZUELA': 0.941,
  'SANTIAGO': 0.916,
  'NAVARRO': 0.934,
  'CAMACHO': 0.938,
  'LARA': 0.939,
  'ACOSTA': 0.936,
  'DOMINGUEZ': 0.944,
  'MIRANDA': 0.917,
  'CONTRERAS': 0.948,
  'VALDEZ': 0.931,
  'DUARTE': 0.926,
  'MONTOYA': 0.928,
  'PACHECO': 0.922,
  'VARELA': 0.924,
  'QUINTANA': 0.919,
  'CISNEROS': 0.938,
  'BUSTOS': 0.925,
  'CHACON': 0.934,
  'SENA': 0.884,

  // Colorado / New Mexico traditional Hispano surnames
  'TRUJILLO': 0.931,
  'ARCHULETA': 0.922,
  'LUCERO': 0.928,
  'VIGIL': 0.919,
  'TAFOYA': 0.933,
  'JARAMILLO': 0.936,
  'GALLEGOS': 0.931,
  'BACA': 0.926,
  'MAESTAS': 0.929,
  'MONDRAGON': 0.937,
  'ROYBAL': 0.921,
  'APODACA': 0.928,
  'ATENCIO': 0.924,
  'SANDOVAL': 0.927,
  'CORDOVA': 0.919,
  'ESPINOSA': 0.936,
  'DURAN': 0.924,
  'PADILLA': 0.931,
  'LOVATO': 0.925,
  'MADRID': 0.918,
  'SALAS': 0.928,
  'VALLES': 0.932
});

/**
 * Represents a voter registration and consumer demographic record.
 */
export class VoterRecord {
  /**
   * @param {Object} params
   * @param {string} params.voterId Unique identifier in voter file (e.g. Colorado SOS Voter ID).
   * @param {string} params.surname Last name.
   * @param {string} params.firstName First name.
   * @param {string} params.address Street address.
   * @param {string} params.zip5 5-digit ZIP code.
   * @param {string} [params.zip4] 4-digit ZIP extension.
   * @param {boolean} [params.isHomeowner=false] Whether residential parcel is owner-occupied.
   * @param {number[]} [params.residentAges=[]] Ages of identified voting-age residents in household.
   * @param {boolean} [params.hasShiftOrHourlyWorker=false] Household contains hourly or service wage earners.
   * @param {string} [params.partyAffiliation='U'] 'U', 'REP', 'DEM', etc.
   * @param {number} [params.homeAssessedValue=0] Assessed or estimated market value of residence.
   * @param {number} [params.yearsAtAddress=0] Length of residential tenure.
   * @param {Object} [params.metadata={}]
   */
  constructor({
    voterId,
    surname,
    firstName,
    address,
    zip5,
    zip4 = null,
    isHomeowner = false,
    residentAges = [],
    hasShiftOrHourlyWorker = false,
    partyAffiliation = PartyAffiliation.UNAFFILIATED,
    homeAssessedValue = 0,
    yearsAtAddress = 0,
    metadata = {}
  }) {
    if (!voterId || typeof voterId !== 'string') {
      throw new TypeError('VoterRecord requires string voterId');
    }
    if (!surname || typeof surname !== 'string') {
      throw new TypeError('VoterRecord requires string surname');
    }
    if (!address || typeof address !== 'string') {
      throw new TypeError('VoterRecord requires string address');
    }
    if (!zip5 || typeof zip5 !== 'string') {
      throw new TypeError('VoterRecord requires string zip5');
    }

    this.voterId = voterId;
    this.surname = surname.trim();
    this.firstName = firstName ? firstName.trim() : '';
    this.address = address.trim();
    this.zip5 = zip5.trim();
    this.zip4 = zip4 ? zip4.trim() : null;
    this.isHomeowner = Boolean(isHomeowner);
    this.residentAges = Object.freeze([...residentAges]);
    this.hasShiftOrHourlyWorker = Boolean(hasShiftOrHourlyWorker);
    this.partyAffiliation = partyAffiliation || PartyAffiliation.UNAFFILIATED;
    this.homeAssessedValue = Number(homeAssessedValue) || 0;
    this.yearsAtAddress = Number(yearsAtAddress) || 0;
    this.metadata = Object.freeze({ ...metadata });
    Object.freeze(this);
  }
}

/**
 * Result payload containing computed demographic and receptivity metrics.
 */
export class TargetingScorecard {
  /**
   * @param {Object} params
   */
  constructor({
    voterId,
    spanishSurnameProbability,
    taborAndFlatTaxSensitivity,
    multigenIncomeSplitIndex,
    trackA_incumbentReceptivity,
    trackB_negativeContrastReceptivity,
    trackC_ballotMeasureReceptivity,
    compositePersuasionScore,
    primaryTargetingTier,
    diagnosticTags = []
  }) {
    this.voterId = voterId;
    this.spanishSurnameProbability = spanishSurnameProbability;
    this.taborAndFlatTaxSensitivity = taborAndFlatTaxSensitivity;
    this.multigenIncomeSplitIndex = multigenIncomeSplitIndex;
    this.trackA_incumbentReceptivity = trackA_incumbentReceptivity;
    this.trackB_negativeContrastReceptivity = trackB_negativeContrastReceptivity;
    this.trackC_ballotMeasureReceptivity = trackC_ballotMeasureReceptivity;
    this.compositePersuasionScore = compositePersuasionScore;
    this.primaryTargetingTier = primaryTargetingTier;
    this.diagnosticTags = Object.freeze([...diagnosticTags]);
    Object.freeze(this);
  }

  toJSON() {
    return { ...this };
  }
}

/**
 * Production Demographic Receptivity Profiler.
 */
export class DemographicProfiler {
  /**
   * Evaluates the Spanish-Surname Matching (SSM) probability of a surname.
   * Leverages exact Census distribution lookup followed by morphological heuristic fallbacks.
   *
   * @param {string} surname
   * @returns {number} Probability between 0.05 and 0.98.
   */
  static getSpanishSurnameProbability(surname) {
    if (!surname || typeof surname !== 'string') return 0.05;

    const norm = surname
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // Strip diacritics (e.g. Ó -> O, Ñ -> N)
      .replace(/[^A-Z]/g, '')
      .trim();

    if (!norm) return 0.05;

    // 1. Direct Census frequency lookup
    if (Object.prototype.hasOwnProperty.call(CENSUS_SPANISH_SURNAMES, norm)) {
      return CENSUS_SPANISH_SURNAMES[norm];
    }

    // 2. High-salience Spanish patronymic suffixes
    if (norm.endsWith('EZ')) { // e.g. Gutierrez, Fernandez, Benitez
      return 0.88;
    }
    if (norm.endsWith('AZ') || norm.endsWith('IZ') || norm.endsWith('OZ')) {
      return 0.78;
    }
    if (norm.endsWith('AS') || norm.endsWith('OS') || norm.endsWith('ES')) {
      return 0.65;
    }
    if (norm.endsWith('ILLO') || norm.endsWith('ILLA') || norm.endsWith('ERO')) {
      return 0.82;
    }
    if (norm.endsWith('ADO') || norm.endsWith('EDA') || norm.endsWith('ANO')) {
      return 0.70;
    }

    // 3. Baseline non-match background probability in the Mountain West
    return 0.06;
  }

  /**
   * Computes the Property Owner Fiscal Sensitivity Index (0.0 to 1.0).
   * In Colorado, property owners exhibit heightened sensitivity to TABOR rollbacks,
   * flat-tax rate alterations, and property tax mill levy compounding.
   *
   * @param {VoterRecord} voter
   * @returns {number} Scalar from 0.0 to 1.0.
   */
  static computeFiscalSensitivity(voter) {
    let score = 0.20; // Baseline citizen tax awareness

    // 1. Homeownership factor
    if (voter.isHomeowner) {
      score += 0.35; // Direct property tax, school bond, and TABOR refund stakeholder
    }

    // 2. Party Affiliation modifier
    // Unaffiliated swing homeowners are historically the most sensitive to tax bracket creep
    if (voter.partyAffiliation === PartyAffiliation.UNAFFILIATED) {
      score += 0.25;
    } else if (voter.partyAffiliation === PartyAffiliation.REPUBLICAN || voter.partyAffiliation === PartyAffiliation.LIBERTARIAN) {
      score += 0.30;
    } else if (voter.partyAffiliation === PartyAffiliation.DEMOCRAT) {
      score += 0.10;
    }

    // 3. Residential tenure stability
    if (voter.yearsAtAddress >= 10) {
      score += 0.10; // Long-term resident with established equity
    } else if (voter.yearsAtAddress >= 5) {
      score += 0.05;
    }

    // 4. Assessed value adjustment (e.g. median Front Range home > $450k)
    if (voter.homeAssessedValue >= 600000) {
      score += 0.08;
    } else if (voter.homeAssessedValue >= 400000) {
      score += 0.05;
    }

    return Math.min(1.0, Math.max(0.0, Math.round(score * 1000) / 1000));
  }

  /**
   * Models multi-generational split-income households.
   * Evaluates concurrent exposure to senior fixed disbursements (Social Security)
   * and hourly, service, or shift wages (tips/overtime).
   *
   * @param {number[]} residentAges
   * @param {boolean} hasShiftOrHourlyWorker
   * @returns {{ index: number, hasSenior: boolean, hasWorkingAdult: boolean, hasHourlyWorker: boolean }}
   */
  static computeMultigenSplitIndex(residentAges = [], hasShiftOrHourlyWorker = false) {
    const hasSenior = residentAges.some(age => age >= 65);
    const hasWorkingAdult = residentAges.some(age => age >= 18 && age < 65);
    let index = 0.0;

    if (hasSenior && hasWorkingAdult) {
      index += 0.50; // Dual generation residing under one roof
    } else if (hasSenior) {
      index += 0.30; // Senior-only household
    } else if (hasWorkingAdult) {
      index += 0.20;
    }

    if (hasShiftOrHourlyWorker) {
      index += 0.40; // Direct hourly, tip, or overtime wage earner present
    }

    const normalizedIndex = Math.min(1.0, Math.max(0.0, Math.round(index * 1000) / 1000));

    return {
      index: normalizedIndex,
      hasSenior,
      hasWorkingAdult,
      hasHourlyWorker: Boolean(hasShiftOrHourlyWorker)
    };
  }

  /**
   * Evaluates a complete VoterRecord and assigns multi-track receptivity scores
   * and primary targeting tiers.
   *
   * @param {VoterRecord} voter
   * @returns {TargetingScorecard}
   */
  scoreVoter(voter) {
    if (!(voter instanceof VoterRecord)) {
      throw new TypeError('Argument must be an instance of VoterRecord');
    }

    const ssmProb = DemographicProfiler.getSpanishSurnameProbability(voter.surname);
    const fiscalSens = DemographicProfiler.computeFiscalSensitivity(voter);
    const multigen = DemographicProfiler.computeMultigenSplitIndex(
      voter.residentAges,
      voter.hasShiftOrHourlyWorker
    );

    const tags = [];

    if (ssmProb >= 0.85) tags.push('HIGH_PROBABILITY_HISPANIC');
    if (voter.isHomeowner) tags.push('HOMEOWNER_PROPERTY_STAKEHOLDER');
    if (multigen.hasSenior && multigen.hasHourlyWorker) tags.push('DUAL_INCOME_SPLIT_SENIOR_HOURLY');
    if (voter.partyAffiliation === PartyAffiliation.UNAFFILIATED) tags.push('UNAFFILIATED_SWING_TARGET');

    // --------------------------------------------------------------------------
    // Track Receptivity Formulations
    // --------------------------------------------------------------------------

    // Track A: Incumbent Positive (Social Security + Overtime/Tips + Anti-Corruption)
    // Appeals strongly to multi-gen households (seniors + wage earners) + Hispanic homeowners
    const scoreA = (0.40 * multigen.index) + (0.35 * ssmProb) + (0.25 * fiscalSens);

    // Track B: Negative Contrast (Energy bans, grocery inflation on meat/dairy/eggs, utility spikes)
    // Appeals strongly to fiscal sensitivity + inflation-sensitive households + unaffiliateds
    const partyFactorB = voter.partyAffiliation === PartyAffiliation.UNAFFILIATED ? 1.0 : (voter.partyAffiliation === PartyAffiliation.REPUBLICAN ? 0.85 : 0.45);
    const scoreB = (0.45 * fiscalSens) + (0.35 * ssmProb) + (0.20 * partyFactorB);

    // Track C: Ballot Measure Opposition (Anti-Amendment 87 graduated income tax, scam parody framing)
    // Driven predominantly by homeowner fiscal sensitivity and flat-tax defense
    const homeownerWeightC = voter.isHomeowner ? 1.0 : 0.25;
    const scoreC = (0.55 * fiscalSens) + (0.25 * ssmProb) + (0.20 * homeownerWeightC);

    // Composite Persuasion Score (Weighted mean across tracks)
    const compositeScore = Math.round(((scoreA * 0.35) + (scoreB * 0.35) + (scoreC * 0.30)) * 1000) / 1000;

    // Primary Targeting Tier Assignment
    let tier;
    if (compositeScore >= 0.70 || (ssmProb >= 0.85 && voter.isHomeowner && multigen.index >= 0.70)) {
      tier = TargetingTier.TIER_1_SATURATION_TARGET;
      tags.push('SATURATION_DIRECT_MAIL_TARGET');
    } else if (compositeScore >= 0.48) {
      tier = TargetingTier.TIER_2_SECONDARY_PERSUASION;
      tags.push('SECONDARY_PERSUASION_TARGET');
    } else {
      tier = TargetingTier.TIER_3_LOW_EFFORT_TURNOUT;
      tags.push('MINIMAL_OR_GOTV_ONLY');
    }

    return new TargetingScorecard({
      voterId: voter.voterId,
      spanishSurnameProbability: Math.round(ssmProb * 1000) / 1000,
      taborAndFlatTaxSensitivity: fiscalSens,
      multigenIncomeSplitIndex: multigen.index,
      trackA_incumbentReceptivity: Math.round(scoreA * 1000) / 1000,
      trackB_negativeContrastReceptivity: Math.round(scoreB * 1000) / 1000,
      trackC_ballotMeasureReceptivity: Math.round(scoreC * 1000) / 1000,
      compositePersuasionScore: compositeScore,
      primaryTargetingTier: tier,
      diagnosticTags: tags
    });
  }

  /**
   * Batch scores an array of voter records.
   * @param {VoterRecord[]} records
   * @returns {TargetingScorecard[]}
   */
  scoreBatch(records) {
    if (!Array.isArray(records)) {
      throw new TypeError('scoreBatch expects an array of VoterRecord instances');
    }
    return records.map(r => this.scoreVoter(r));
  }
}
