/**
 * @file entity-graph.mjs
 * @package @sovereign/postal-spectre
 *
 * Multi-Jurisdictional Capital & Corporate Registry Correlator.
 * Resolves federal candidate committees (FEC), 527 Super PACs (AFP Action),
 * state issue committees (Colorado TRACER), and corporate/individual donors
 * (e.g. Liberty Energy / Christopher Wright).
 *
 * Features:
 * - Graph model indexing entities, transactions, and messaging vectors.
 * - Interlocking officer / registered agent detection across jurisdictions.
 * - Multi-hop capital pathway tracing from primary donors to public persuasion triggers.
 *
 * Strict modern ESM. Zero external runtime dependencies.
 */

/**
 * Standardized entity categories across federal, state, and private registries.
 * @readonly
 * @enum {string}
 */
export const EntityType = Object.freeze({
  CANDIDATE_COMMITTEE: 'CANDIDATE_COMMITTEE',
  FEDERAL_SUPER_PAC: 'FEDERAL_SUPER_PAC',
  STATE_ISSUE_COMMITTEE: 'STATE_ISSUE_COMMITTEE',
  CORPORATE_DONOR: 'CORPORATE_DONOR',
  INDIVIDUAL_DONOR: 'INDIVIDUAL_DONOR',
  CREATIVE_AGENCY: 'CREATIVE_AGENCY',
  DIRECT_MAIL_VENDOR: 'DIRECT_MAIL_VENDOR',
  NON_PROFIT_501C4: 'NON_PROFIT_501C4',
  OTHER: 'OTHER'
});

/**
 * Transaction type classifications.
 * @readonly
 * @enum {string}
 */
export const TransactionType = Object.freeze({
  DIRECT_CONTRIBUTION: 'DIRECT_CONTRIBUTION',
  INTER_ENTITY_TRANSFER: 'INTER_ENTITY_TRANSFER',
  INDEPENDENT_EXPENDITURE: 'INDEPENDENT_EXPENDITURE',
  OPERATIONAL_EXPENSE: 'OPERATIONAL_EXPENSE',
  IN_KIND_SERVICES: 'IN_KIND_SERVICES'
});

/**
 * Represents a legal entity in the political and corporate topology.
 */
export class Entity {
  /**
   * @param {Object} params
   * @param {string} params.entityId Unique canonical identifier (e.g. FEC ID, TRACER ID).
   * @param {string} params.name Legal name of entity.
   * @param {string} params.entityType From EntityType enum.
   * @param {string} params.jurisdiction Regulatory registry (e.g. 'FEC', 'COLORADO_TRACER', 'STATE_REGISTRY', 'PRIVATE').
   * @param {string} [params.registrationId] Filing or registration number.
   * @param {string} [params.address] Physical or registered office address.
   * @param {string} [params.treasurerOrAgent] Name of registered agent, treasurer, or primary officer.
   * @param {Object} [params.metadata] Supplementary attributes (e.g. phone, EIN, formation date).
   */
  constructor({
    entityId,
    name,
    entityType,
    jurisdiction,
    registrationId = null,
    address = null,
    treasurerOrAgent = null,
    metadata = {}
  }) {
    if (!entityId || typeof entityId !== 'string') {
      throw new TypeError('Entity requires a valid string entityId');
    }
    if (!name || typeof name !== 'string') {
      throw new TypeError('Entity requires a valid string name');
    }
    if (!Object.values(EntityType).includes(entityType)) {
      throw new TypeError(`Invalid entityType: ${entityType}`);
    }

    this.entityId = entityId;
    this.name = name;
    this.entityType = entityType;
    this.jurisdiction = jurisdiction || 'UNKNOWN';
    this.registrationId = registrationId;
    this.address = address;
    this.treasurerOrAgent = treasurerOrAgent;
    this.metadata = Object.freeze({ ...metadata });
    Object.freeze(this);
  }
}

/**
 * Represents a financial flow between two entities.
 */
export class FinancialTransaction {
  /**
   * @param {Object} params
   * @param {string} params.transactionId
   * @param {string} params.sourceEntityId
   * @param {string} params.targetEntityId
   * @param {number} params.amount
   * @param {string} params.date ISO 8601 date string (YYYY-MM-DD).
   * @param {string} [params.purpose] Detailed ledger purpose.
   * @param {string} [params.transactionType] From TransactionType enum.
   * @param {Object} [params.metadata]
   */
  constructor({
    transactionId,
    sourceEntityId,
    targetEntityId,
    amount,
    date,
    purpose = '',
    transactionType = TransactionType.DIRECT_CONTRIBUTION,
    metadata = {}
  }) {
    if (!transactionId || typeof transactionId !== 'string') {
      throw new TypeError('Transaction requires a string transactionId');
    }
    if (!sourceEntityId || !targetEntityId) {
      throw new TypeError('Transaction requires sourceEntityId and targetEntityId');
    }
    if (typeof amount !== 'number' || isNaN(amount) || amount <= 0) {
      throw new TypeError('Transaction amount must be a positive number');
    }

    this.transactionId = transactionId;
    this.sourceEntityId = sourceEntityId;
    this.targetEntityId = targetEntityId;
    this.amount = amount;
    this.date = date;
    this.purpose = purpose;
    this.transactionType = transactionType;
    this.metadata = Object.freeze({ ...metadata });
    Object.freeze(this);
  }
}

/**
 * Represents a public-facing political persuasion narrative or attack theme
 * generated or distributed by an entity.
 */
export class MessagingVector {
  /**
   * @param {Object} params
   * @param {string} params.vectorId
   * @param {string} params.sponsorEntityId
   * @param {string} params.targetSubject Candidate, official, or ballot measure targeted.
   * @param {string} params.policyDomain Core domain (e.g. 'ENERGY_AND_UTILITIES', 'TAX_POLICY', 'CORRUPTION').
   * @param {string} params.coreNarrative Core thesis statement of the persuasion piece.
   * @param {string[]} [params.somaticTriggers] Visceral trigger tokens (e.g. ['meat', 'dairy', 'eggs', 'gas']).
   * @param {string} [params.mediaType] Delivery channel (e.g. 'DIRECT_MAIL', 'DIGITAL', 'TV').
   * @param {Object} [params.metadata]
   */
  constructor({
    vectorId,
    sponsorEntityId,
    targetSubject,
    policyDomain,
    coreNarrative,
    somaticTriggers = [],
    mediaType = 'DIRECT_MAIL',
    metadata = {}
  }) {
    if (!vectorId || !sponsorEntityId || !targetSubject || !coreNarrative) {
      throw new TypeError('MessagingVector requires vectorId, sponsorEntityId, targetSubject, and coreNarrative');
    }

    this.vectorId = vectorId;
    this.sponsorEntityId = sponsorEntityId;
    this.targetSubject = targetSubject;
    this.policyDomain = policyDomain;
    this.coreNarrative = coreNarrative;
    this.somaticTriggers = Object.freeze([...somaticTriggers]);
    this.mediaType = mediaType;
    this.metadata = Object.freeze({ ...metadata });
    Object.freeze(this);
  }
}

/**
 * Multi-jurisdictional capital graph connecting donors, PACs, candidates,
 * issue committees, vendors, and downstream persuasion vectors.
 */
export class EntityGraph {
  constructor() {
    /** @type {Map<string, Entity>} */
    this.entities = new Map();
    /** @type {Map<string, FinancialTransaction>} */
    this.transactions = new Map();
    /** @type {Map<string, MessagingVector>} */
    this.messagingVectors = new Map();

    /** @type {Map<string, Set<string>>} Normalized agent name -> Set of entityIds */
    this._agentIndex = new Map();
    /** @type {Map<string, Set<string>>} Source entityId -> Set of transactionIds */
    this._outboundTxIndex = new Map();
    /** @type {Map<string, Set<string>>} Target entityId -> Set of transactionIds */
    this._inboundTxIndex = new Map();
    /** @type {Map<string, Set<string>>} Sponsor entityId -> Set of vectorIds */
    this._vectorIndex = new Map();
  }

  /**
   * Normalizes an individual or officer name for robust indexing.
   * @param {string} name
   * @returns {string}
   */
  static normalizeName(name) {
    if (!name || typeof name !== 'string') return '';
    return name
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .trim();
  }

  /**
   * Registers a legal entity into the graph.
   * @param {Entity} entity
   * @returns {this}
   */
  registerEntity(entity) {
    if (!(entity instanceof Entity)) {
      throw new TypeError('Argument must be an instance of Entity');
    }
    this.entities.set(entity.entityId, entity);

    if (entity.treasurerOrAgent) {
      const normAgent = EntityGraph.normalizeName(entity.treasurerOrAgent);
      if (normAgent) {
        if (!this._agentIndex.has(normAgent)) {
          this._agentIndex.set(normAgent, new Set());
        }
        this._agentIndex.get(normAgent).add(entity.entityId);
      }
    }
    return this;
  }

  /**
   * Records a financial transaction between registered entities.
   * @param {FinancialTransaction} transaction
   * @returns {this}
   */
  recordTransaction(transaction) {
    if (!(transaction instanceof FinancialTransaction)) {
      throw new TypeError('Argument must be an instance of FinancialTransaction');
    }
    if (!this.entities.has(transaction.sourceEntityId)) {
      throw new Error(`Source entity not registered: ${transaction.sourceEntityId}`);
    }
    if (!this.entities.has(transaction.targetEntityId)) {
      throw new Error(`Target entity not registered: ${transaction.targetEntityId}`);
    }

    this.transactions.set(transaction.transactionId, transaction);

    if (!this._outboundTxIndex.has(transaction.sourceEntityId)) {
      this._outboundTxIndex.set(transaction.sourceEntityId, new Set());
    }
    this._outboundTxIndex.get(transaction.sourceEntityId).add(transaction.transactionId);

    if (!this._inboundTxIndex.has(transaction.targetEntityId)) {
      this._inboundTxIndex.set(transaction.targetEntityId, new Set());
    }
    this._inboundTxIndex.get(transaction.targetEntityId).add(transaction.transactionId);

    return this;
  }

  /**
   * Attaches a messaging vector to an authorized or independent sponsor entity.
   * @param {MessagingVector} vector
   * @returns {this}
   */
  attachMessagingVector(vector) {
    if (!(vector instanceof MessagingVector)) {
      throw new TypeError('Argument must be an instance of MessagingVector');
    }
    if (!this.entities.has(vector.sponsorEntityId)) {
      throw new Error(`Sponsor entity not registered: ${vector.sponsorEntityId}`);
    }

    this.messagingVectors.set(vector.vectorId, vector);

    if (!this._vectorIndex.has(vector.sponsorEntityId)) {
      this._vectorIndex.set(vector.sponsorEntityId, new Set());
    }
    this._vectorIndex.get(vector.sponsorEntityId).add(vector.vectorId);

    return this;
  }

  /**
   * Retrieves an entity by ID.
   * @param {string} entityId
   * @returns {Entity|undefined}
   */
  getEntity(entityId) {
    return this.entities.get(entityId);
  }

  /**
   * Retrieves all outbound transactions from an entity.
   * @param {string} entityId
   * @returns {FinancialTransaction[]}
   */
  getOutboundTransactions(entityId) {
    const txIds = this._outboundTxIndex.get(entityId);
    if (!txIds) return [];
    return Array.from(txIds).map(id => this.transactions.get(id));
  }

  /**
   * Retrieves all inbound transactions to an entity.
   * @param {string} entityId
   * @returns {FinancialTransaction[]}
   */
  getInboundTransactions(entityId) {
    const txIds = this._inboundTxIndex.get(entityId);
    if (!txIds) return [];
    return Array.from(txIds).map(id => this.transactions.get(id));
  }

  /**
   * Retrieves all messaging vectors sponsored by an entity.
   * @param {string} entityId
   * @returns {MessagingVector[]}
   */
  getMessagingVectors(entityId) {
    const vectorIds = this._vectorIndex.get(entityId);
    if (!vectorIds) return [];
    return Array.from(vectorIds).map(id => this.messagingVectors.get(id));
  }

  /**
   * Identifies interlocking officers, treasurers, or registered agents
   * who hold legal authority across multiple entities simultaneously.
   *
   * @returns {Map<string, { officerName: string, entities: Entity[], jurisdictions: string[] }>}
   */
  findSharedOfficers() {
    const overlaps = new Map();

    for (const [normAgent, entityIds] of this._agentIndex.entries()) {
      if (entityIds.size > 1) {
        const entityList = Array.from(entityIds).map(id => this.entities.get(id));
        const jurisdictions = Array.from(new Set(entityList.map(e => e.jurisdiction)));
        const sampleOfficerName = entityList[0].treasurerOrAgent;

        overlaps.set(normAgent, {
          officerName: sampleOfficerName,
          entities: entityList,
          jurisdictions
        });
      }
    }

    return overlaps;
  }

  /**
   * Traces monetary capital from a primary donor (individual or corporation)
   * through intermediary PACs or shells to downstream messaging vectors.
   *
   * @param {string} donorEntityId
   * @param {number} [maxDepth=3]
   * @returns {Array<Object>} List of traced capital pathways to messaging outputs.
   */
  traceDonorToVectors(donorEntityId, maxDepth = 3) {
    const donor = this.entities.get(donorEntityId);
    if (!donor) {
      throw new Error(`Donor entity not found: ${donorEntityId}`);
    }

    const paths = [];

    /**
     * Recursive depth-first traversal of monetary flows.
     * @param {string} currentEntityId
     * @param {Array<FinancialTransaction>} currentTxPath
     * @param {Set<string>} visited
     * @param {number} depth
     */
    const traverse = (currentEntityId, currentTxPath, visited, depth) => {
      if (depth > maxDepth) return;

      const currentEntity = this.entities.get(currentEntityId);
      const vectors = this.getMessagingVectors(currentEntityId);

      // If the current node sponsors messaging vectors and we arrived via at least one transaction
      if (vectors.length > 0 && currentTxPath.length > 0) {
        for (const vec of vectors) {
          const hops = currentTxPath.map(tx => ({
            from: this.entities.get(tx.sourceEntityId)?.name,
            to: this.entities.get(tx.targetEntityId)?.name,
            amount: tx.amount,
            date: tx.date,
            purpose: tx.purpose,
            type: tx.transactionType
          }));

          paths.push({
            donorId: donor.entityId,
            donorName: donor.name,
            originAmount: currentTxPath[0].amount,
            terminalEntityId: currentEntity.entityId,
            terminalEntityName: currentEntity.name,
            terminalEntityType: currentEntity.entityType,
            hopCount: currentTxPath.length,
            capitalPath: hops,
            vectorId: vec.vectorId,
            targetSubject: vec.targetSubject,
            policyDomain: vec.policyDomain,
            narrative: vec.coreNarrative,
            somaticTriggers: vec.somaticTriggers,
            mediaType: vec.mediaType
          });
        }
      }

      // Explore downstream disbursements
      const outboundTxs = this.getOutboundTransactions(currentEntityId);
      for (const tx of outboundTxs) {
        const nextEntityId = tx.targetEntityId;
        if (!visited.has(nextEntityId)) {
          visited.add(nextEntityId);
          traverse(nextEntityId, [...currentTxPath, tx], visited, depth + 1);
          visited.delete(nextEntityId);
        }
      }
    };

    const initialVisited = new Set([donorEntityId]);
    traverse(donorEntityId, [], initialVisited, 1);

    return paths;
  }

  /**
   * Calculates financial throughput (inbound, outbound, net balance) for an entity.
   * @param {string} entityId
   * @returns {{ totalInbound: number, totalOutbound: number, netRetained: number, inboundCount: number, outboundCount: number }}
   */
  calculateEntityTotals(entityId) {
    if (!this.entities.has(entityId)) {
      throw new Error(`Entity not found: ${entityId}`);
    }

    const inTxs = this.getInboundTransactions(entityId);
    const outTxs = this.getOutboundTransactions(entityId);

    const totalInbound = inTxs.reduce((sum, tx) => sum + tx.amount, 0);
    const totalOutbound = outTxs.reduce((sum, tx) => sum + tx.amount, 0);

    return {
      totalInbound: Math.round(totalInbound * 100) / 100,
      totalOutbound: Math.round(totalOutbound * 100) / 100,
      netRetained: Math.round((totalInbound - totalOutbound) * 100) / 100,
      inboundCount: inTxs.length,
      outboundCount: outTxs.length
    };
  }

  /**
   * Detects cross-jurisdictional connections (e.g. federal 527 Super PAC transferring funds
   * to a state issue committee, or sharing registered agents across FEC and Colorado TRACER).
   *
   * @returns {Array<{ type: string, description: string, entities: string[], metadata: Object }>}
   */
  findCrossJurisdictionalLinks() {
    const links = [];

    // 1. Transaction-based cross-jurisdiction flows
    for (const tx of this.transactions.values()) {
      const src = this.entities.get(tx.sourceEntityId);
      const tgt = this.entities.get(tx.targetEntityId);
      if (src && tgt && src.jurisdiction !== tgt.jurisdiction) {
        links.push({
          type: 'CROSS_JURISDICTION_TRANSFER',
          description: `${src.name} (${src.jurisdiction}) transferred $${tx.amount.toLocaleString()} to ${tgt.name} (${tgt.jurisdiction})`,
          entities: [src.entityId, tgt.entityId],
          metadata: {
            amount: tx.amount,
            date: tx.date,
            purpose: tx.purpose,
            sourceJurisdiction: src.jurisdiction,
            targetJurisdiction: tgt.jurisdiction
          }
        });
      }
    }

    // 2. Officer-based cross-jurisdiction overlaps
    const sharedOfficers = this.findSharedOfficers();
    for (const [normAgent, data] of sharedOfficers.entries()) {
      if (data.jurisdictions.length > 1) {
        links.push({
          type: 'CROSS_JURISDICTION_OFFICER',
          description: `Officer '${data.officerName}' exercises fiduciary authority across jurisdictions: ${data.jurisdictions.join(', ')}`,
          entities: data.entities.map(e => e.entityId),
          metadata: {
            officerName: data.officerName,
            jurisdictions: data.jurisdictions,
            entityCount: data.entities.length
          }
        });
      }
    }

    return links;
  }

  /**
   * Exports the entire graph topology as a plain JSON object.
   * @returns {Object}
   */
  toJSON() {
    return {
      entities: Array.from(this.entities.values()).map(e => ({ ...e })),
      transactions: Array.from(this.transactions.values()).map(t => ({ ...t })),
      messagingVectors: Array.from(this.messagingVectors.values()).map(v => ({ ...v }))
    };
  }

  /**
   * Hydrates a new EntityGraph instance from JSON data.
   * @param {Object} data
   * @returns {EntityGraph}
   */
  static fromJSON(data) {
    const graph = new EntityGraph();
    if (Array.isArray(data.entities)) {
      for (const e of data.entities) {
        graph.registerEntity(new Entity(e));
      }
    }
    if (Array.isArray(data.transactions)) {
      for (const t of data.transactions) {
        graph.recordTransaction(new FinancialTransaction(t));
      }
    }
    if (Array.isArray(data.messagingVectors)) {
      for (const v of data.messagingVectors) {
        graph.attachMessagingVector(new MessagingVector(v));
      }
    }
    return graph;
  }
}
