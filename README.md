# postal-spectre-correlator

Capital-and-registry correlation + demographic receptivity profiling modules
for political direct mail, in dependency-free ESM JavaScript (Node 18+ / Bun).

- **entity-graph** — campaign-finance entity graph (FEC / Colorado
  TRACER-shaped): entities, financial transactions, messaging vectors;
  interlocking-officer detection, multi-hop capital-to-messaging tracing,
  cross-jurisdiction detection, serialization round-trips.
- **demographic-profiler** — Census-calibrated Spanish-surname matching,
  TABOR fiscal-sensitivity index, targeting-tier scoring for voter records.

## Run

```bash
npm test        # node --test, 13 tests
```

```javascript
import { EntityGraph } from 'postal-spectre-correlator';

const graph = new EntityGraph();
graph.addEntity({ id: "E1", name: "Liberty Energy", type: "CORPORATION" });
// ... add transactions, trace donor -> messaging vector
```

## Status

Working — 13/13 tests pass (2026-09-30 audit). No source bugs found; the
suite was green as committed. Changes applied in audit:

- `package.json`: renamed to `postal-spectre-correlator` (was the colliding
  `@sovereign/postal-spectre`); removed unused dependency declarations
  (nothing imports them) and dead lint/build scripts.
- Rewrote this README (the old one still referenced the old package name).

Lineage: a module subset of the consolidated `postal-spectre` engine,
carrying its own variant code — not a copy. Sibling
`postal-spectre-detector` covers the synthetic-detector and
contradiction-engine modules.

## Notes

Heuristic engine, not ground truth: scores are investigative signals for
analysts. MIT license.
