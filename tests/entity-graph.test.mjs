/**
 * @file entity-graph.test.mjs
 * Unit and integration tests for EntityGraph, transactions, and capital tracing.
 * Run with: node --test tests/entity-graph.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EntityGraph,
  Entity,
  EntityType,
  FinancialTransaction,
  TransactionType,
  MessagingVector
} from '../src/core/entity-graph.mjs';

test('Entity - constructor and validation', () => {
  const entity = new Entity({
    entityId: 'C00854448',
    name: 'Gabe Evans for Congress',
    entityType: EntityType.CANDIDATE_COMMITTEE,
    jurisdiction: 'FEC',
    treasurerOrAgent: 'Cabell Hobbs',
    address: 'P.O. Box 661444, Denver, CO 80206'
  });

  assert.equal(entity.entityId, 'C00854448');
  assert.equal(entity.name, 'Gabe Evans for Congress');
  assert.equal(entity.entityType, EntityType.CANDIDATE_COMMITTEE);
  assert.equal(entity.jurisdiction, 'FEC');
  assert.equal(entity.treasurerOrAgent, 'Cabell Hobbs');

  // Verify immutability
  assert.throws(() => {
    entity.name = 'Attempted Mutation';
  }, TypeError);

  // Invalid parameters
  assert.throws(() => {
    new Entity({ entityId: '', name: 'Invalid', entityType: EntityType.OTHER });
  }, TypeError);

  assert.throws(() => {
    new Entity({ entityId: 'E1', name: '', entityType: EntityType.OTHER });
  }, TypeError);

  assert.throws(() => {
    new Entity({ entityId: 'E1', name: 'Name', entityType: 'INVALID_TYPE' });
  }, TypeError);
});

test('FinancialTransaction - validation and immutability', () => {
  const tx = new FinancialTransaction({
    transactionId: 'TX_1001',
    sourceEntityId: 'DONOR_LIBERTY',
    targetEntityId: 'AFP_CO_COMMITTEE',
    amount: 25000.0,
    date: '2026-08-01',
    purpose: 'State initiative campaign contribution',
    transactionType: TransactionType.DIRECT_CONTRIBUTION
  });

  assert.equal(tx.transactionId, 'TX_1001');
  assert.equal(tx.amount, 25000.0);
  assert.equal(tx.sourceEntityId, 'DONOR_LIBERTY');

  // Negative or zero amount rejection
  assert.throws(() => {
    new FinancialTransaction({
      transactionId: 'TX_ERR',
      sourceEntityId: 'A',
      targetEntityId: 'B',
      amount: -500,
      date: '2026-08-01'
    });
  }, TypeError);
});

test('MessagingVector - instantiation and immutability', () => {
  const vec = new MessagingVector({
    vectorId: 'VEC_FRACKING_GROCERY',
    sponsorEntityId: 'AFP_CO_COMMITTEE',
    targetSubject: 'Manny Rutinel',
    policyDomain: 'ENERGY_AND_FOOD_COSTS',
    coreNarrative: 'Opponent bans fracking, driving up grocery and utility prices',
    somaticTriggers: ['meat', 'dairy', 'eggs', 'gas', 'utilities'],
    mediaType: 'DIRECT_MAIL'
  });

  assert.equal(vec.vectorId, 'VEC_FRACKING_GROCERY');
  assert.equal(vec.somaticTriggers.length, 5);
  assert.deepEqual(vec.somaticTriggers, ['meat', 'dairy', 'eggs', 'gas', 'utilities']);

  assert.throws(() => {
    vec.somaticTriggers.push('inflation');
  }, TypeError);
});

test('EntityGraph - Interlocking Officer Detection', () => {
  const graph = new EntityGraph();

  // Register AFP Action (FEC Super PAC) with Margee Clancy
  graph.registerEntity(new Entity({
    entityId: 'AFP_ACTION_FEC',
    name: 'Americans for Prosperity Action',
    entityType: EntityType.FEDERAL_SUPER_PAC,
    jurisdiction: 'FEC',
    treasurerOrAgent: 'Margee Clancy',
    address: '4201 Wilson Blvd, Arlington, VA'
  }));

  // Register AFP Colorado Issue Committee (Colorado TRACER) with Margee Clancy
  graph.registerEntity(new Entity({
    entityId: 'AFP_CO_TRACER',
    name: 'Americans for Prosperity Colorado Issue Committee',
    entityType: EntityType.STATE_ISSUE_COMMITTEE,
    jurisdiction: 'COLORADO_TRACER',
    registrationId: '20205039319',
    treasurerOrAgent: 'Margee Clancy',
    address: '789 Sherman St. Suite 550, Denver, CO'
  }));

  // Register unrelated candidate committee with different agent
  graph.registerEntity(new Entity({
    entityId: 'EVANS_CANDIDATE',
    name: 'Gabe Evans for Congress',
    entityType: EntityType.CANDIDATE_COMMITTEE,
    jurisdiction: 'FEC',
    treasurerOrAgent: 'Cabell Hobbs'
  }));

  const overlaps = graph.findSharedOfficers();
  assert.equal(overlaps.size, 1);

  const normKey = EntityGraph.normalizeName('Margee Clancy');
  assert.ok(overlaps.has(normKey));

  const clancyData = overlaps.get(normKey);
  assert.equal(clancyData.officerName, 'Margee Clancy');
  assert.equal(clancyData.entities.length, 2);
  assert.ok(clancyData.jurisdictions.includes('FEC'));
  assert.ok(clancyData.jurisdictions.includes('COLORADO_TRACER'));
});

test('EntityGraph - Multi-Hop Capital to Messaging Vector Tracing', () => {
  const graph = new EntityGraph();

  // 1. Entities
  const donor = new Entity({
    entityId: 'DONOR_WRIGHT',
    name: 'Christopher Wright (Liberty Energy)',
    entityType: EntityType.INDIVIDUAL_DONOR,
    jurisdiction: 'PRIVATE'
  });

  const afpAction = new Entity({
    entityId: 'AFP_ACTION',
    name: 'Americans for Prosperity Action',
    entityType: EntityType.FEDERAL_SUPER_PAC,
    jurisdiction: 'FEC',
    treasurerOrAgent: 'Margee Clancy'
  });

  const afpColorado = new Entity({
    entityId: 'AFP_CO_ISSUE',
    name: 'Americans for Prosperity Colorado Issue Committee',
    entityType: EntityType.STATE_ISSUE_COMMITTEE,
    jurisdiction: 'COLORADO_TRACER',
    treasurerOrAgent: 'Margee Clancy'
  });

  graph.registerEntity(donor);
  graph.registerEntity(afpAction);
  graph.registerEntity(afpColorado);

  // 2. Transactions
  // Direct contribution from Christopher Wright to AFP Colorado Issue Committee
  graph.recordTransaction(new FinancialTransaction({
    transactionId: 'TX_WRIGHT_DIRECT',
    sourceEntityId: 'DONOR_WRIGHT',
    targetEntityId: 'AFP_CO_ISSUE',
    amount: 25000.0,
    date: '2026-08-01',
    purpose: 'Ballot measure education'
  }));

  // Inter-entity transfer from AFP Action to AFP Colorado Issue Committee
  graph.recordTransaction(new FinancialTransaction({
    transactionId: 'TX_AFP_TRANSFER',
    sourceEntityId: 'AFP_ACTION',
    targetEntityId: 'AFP_CO_ISSUE',
    amount: 763569.27,
    date: '2026-08-15',
    purpose: 'Inter-entity campaign transfer',
    transactionType: TransactionType.INTER_ENTITY_TRANSFER
  }));

  // 3. Messaging Vectors
  graph.attachMessagingVector(new MessagingVector({
    vectorId: 'VEC_FRACKING_ATTACK',
    sponsorEntityId: 'AFP_CO_ISSUE',
    targetSubject: 'Manny Rutinel',
    policyDomain: 'ENERGY_AND_FOOD_COSTS',
    coreNarrative: 'Fracking bans make gas, utilities, and grocery staples expensive',
    somaticTriggers: ['meat', 'dairy', 'eggs', 'utility inflation']
  }));

  // Trace pathways from Christopher Wright
  const wrightPaths = graph.traceDonorToVectors('DONOR_WRIGHT');
  assert.equal(wrightPaths.length, 1);
  assert.equal(wrightPaths[0].donorName, 'Christopher Wright (Liberty Energy)');
  assert.equal(wrightPaths[0].originAmount, 25000.0);
  assert.equal(wrightPaths[0].terminalEntityName, 'Americans for Prosperity Colorado Issue Committee');
  assert.equal(wrightPaths[0].narrative, 'Fracking bans make gas, utilities, and grocery staples expensive');
  assert.deepEqual(wrightPaths[0].somaticTriggers, ['meat', 'dairy', 'eggs', 'utility inflation']);

  // Trace pathways from AFP Action
  const afpActionPaths = graph.traceDonorToVectors('AFP_ACTION');
  assert.equal(afpActionPaths.length, 1);
  assert.equal(afpActionPaths[0].originAmount, 763569.27);
  assert.equal(afpActionPaths[0].hopCount, 1);
});

test('EntityGraph - Financial Throughput and Cross-Jurisdiction Detection', () => {
  const graph = new EntityGraph();

  const fecPac = new Entity({
    entityId: 'FED_PAC',
    name: 'National Super PAC',
    entityType: EntityType.FEDERAL_SUPER_PAC,
    jurisdiction: 'FEC',
    treasurerOrAgent: 'Margee Clancy'
  });

  const stateCmte = new Entity({
    entityId: 'STATE_CMTE',
    name: 'Colorado State Issue Committee',
    entityType: EntityType.STATE_ISSUE_COMMITTEE,
    jurisdiction: 'COLORADO_TRACER',
    treasurerOrAgent: 'Margee Clancy'
  });

  const vendor = new Entity({
    entityId: 'MAIL_VENDOR',
    name: 'The Lukens Company',
    entityType: EntityType.DIRECT_MAIL_VENDOR,
    jurisdiction: 'PRIVATE'
  });

  graph.registerEntity(fecPac);
  graph.registerEntity(stateCmte);
  graph.registerEntity(vendor);

  graph.recordTransaction(new FinancialTransaction({
    transactionId: 'TX_1',
    sourceEntityId: 'FED_PAC',
    targetEntityId: 'STATE_CMTE',
    amount: 100000,
    date: '2026-08-01'
  }));

  graph.recordTransaction(new FinancialTransaction({
    transactionId: 'TX_2',
    sourceEntityId: 'STATE_CMTE',
    targetEntityId: 'MAIL_VENDOR',
    amount: 80000,
    date: '2026-08-10',
    purpose: 'Direct mail printing and postage'
  }));

  const totals = graph.calculateEntityTotals('STATE_CMTE');
  assert.equal(totals.totalInbound, 100000);
  assert.equal(totals.totalOutbound, 80000);
  assert.equal(totals.netRetained, 20000);

  const crossLinks = graph.findCrossJurisdictionalLinks();
  assert.ok(crossLinks.some(l => l.type === 'CROSS_JURISDICTION_TRANSFER'));
  assert.ok(crossLinks.some(l => l.type === 'CROSS_JURISDICTION_OFFICER'));
});

test('EntityGraph - Serialization and Round-trip Hydration', () => {
  const original = new EntityGraph();
  original.registerEntity(new Entity({
    entityId: 'E_1',
    name: 'Test Entity 1',
    entityType: EntityType.CORPORATE_DONOR,
    jurisdiction: 'PRIVATE'
  }));
  original.registerEntity(new Entity({
    entityId: 'E_2',
    name: 'Test Committee 2',
    entityType: EntityType.STATE_ISSUE_COMMITTEE,
    jurisdiction: 'COLORADO_TRACER'
  }));
  original.recordTransaction(new FinancialTransaction({
    transactionId: 'TX_ROUND',
    sourceEntityId: 'E_1',
    targetEntityId: 'E_2',
    amount: 50000,
    date: '2026-09-01'
  }));
  original.attachMessagingVector(new MessagingVector({
    vectorId: 'V_ROUND',
    sponsorEntityId: 'E_2',
    targetSubject: 'Issue 195',
    policyDomain: 'TAX',
    coreNarrative: 'Vote No on Tax Restructuring'
  }));

  const jsonExport = original.toJSON();
  const hydrated = EntityGraph.fromJSON(jsonExport);

  assert.equal(hydrated.entities.size, 2);
  assert.equal(hydrated.transactions.size, 1);
  assert.equal(hydrated.messagingVectors.size, 1);
  assert.equal(hydrated.getEntity('E_1').name, 'Test Entity 1');
  assert.equal(hydrated.transactions.get('TX_ROUND').amount, 50000);
});
