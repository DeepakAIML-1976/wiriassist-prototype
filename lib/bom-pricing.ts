// lib/bom-pricing.ts
import type { DesignResult } from './design-engine';

export type BomItemCategory = 'fixtures' | 'wiring' | 'switchgear' | 'other';

export type BomItem = {
  id: string;
  description: string;
  unit: 'nos' | 'm';
  quantity: number;
  unitPriceInr: number;
  totalPriceInr: number;
  category: BomItemCategory;
};

// Very rough, static prototype prices (Mumbai / India ballpark values in ₹)
const PRICE_LIST_INR = {
  ledFixture12W: 250,
  generalSocket: 150,
  dbSinglePhase8Way: 1800,
  mcb6A: 220,
  mcb10A: 230,
  mcb16A: 250,
  mcb20A: 260,
  mcb32A: 280,
  wireLightingPerM: 30, // 1.5 sqmm Cu
  wirePowerPerM: 45, // 2.5 sqmm Cu
  conduitPerM: 35,
};

type BomSummary = {
  items: BomItem[];
  totalCostInr: number;
};

/**
 * Build a simple priced BOM from the design result.
 * This is intentionally approximate and region-specific (India).
 */
export function buildBomWithPricing(design: DesignResult): BomSummary {
  const items: BomItem[] = [];

  const totalFixtures = design.rooms.reduce(
    (sum, r) => sum + (r.fixtures || 0),
    0
  );
  const totalSockets = design.rooms.reduce(
    (sum, r) => sum + (r.sockets || 0),
    0
  );

  // Fixtures (LED 12W)
  if (totalFixtures > 0) {
    const unit = PRICE_LIST_INR.ledFixture12W;
    items.push({
      id: 'led12w',
      description: 'LED 12W ceiling fixture',
      unit: 'nos',
      quantity: totalFixtures,
      unitPriceInr: unit,
      totalPriceInr: totalFixtures * unit,
      category: 'fixtures',
    });
  }

  // General sockets
  if (totalSockets > 0) {
    const unit = PRICE_LIST_INR.generalSocket;
    items.push({
      id: 'socket',
      description: '5/6A general-purpose socket outlet',
      unit: 'nos',
      quantity: totalSockets,
      unitPriceInr: unit,
      totalPriceInr: totalSockets * unit,
      category: 'fixtures',
    });
  }

  // Switchgear: DB + MCBs
  if (design.circuits && design.circuits.length > 0) {
    // One DB per project (simplified)
    const dbUnit = PRICE_LIST_INR.dbSinglePhase8Way;
    items.push({
      id: 'db-1',
      description: 'Single-phase 8-way distribution board',
      unit: 'nos',
      quantity: 1,
      unitPriceInr: dbUnit,
      totalPriceInr: dbUnit,
      category: 'switchgear',
    });

    design.circuits.forEach((c, idx) => {
      const rating = c.breaker_A;
      let mcbUnit = PRICE_LIST_INR.mcb16A;
      if (rating <= 6) mcbUnit = PRICE_LIST_INR.mcb6A;
      else if (rating <= 10) mcbUnit = PRICE_LIST_INR.mcb10A;
      else if (rating <= 16) mcbUnit = PRICE_LIST_INR.mcb16A;
      else if (rating <= 20) mcbUnit = PRICE_LIST_INR.mcb20A;
      else mcbUnit = PRICE_LIST_INR.mcb32A;

      items.push({
        id: `mcb-${idx}`,
        description: `MCB ${rating}A for circuit ${c.id}`,
        unit: 'nos',
        quantity: 1,
        unitPriceInr: mcbUnit,
        totalPriceInr: mcbUnit,
        category: 'switchgear',
      });
    });
  }

  // Wiring: approximate lengths
  // - 5m lighting wire per fixture
  // - 7m power wire per socket
  // - 3m conduit per point (fixture+socket)

  const lightingWireM = totalFixtures * 5;
  const powerWireM = totalSockets * 7;
  const conduitM = (totalFixtures + totalSockets) * 3;

  if (lightingWireM > 0) {
    const unit = PRICE_LIST_INR.wireLightingPerM;
    items.push({
      id: 'wire-lighting',
      description: '1.5 sqmm Cu PVC insulated wire (lighting) – approx',
      unit: 'm',
      quantity: lightingWireM,
      unitPriceInr: unit,
      totalPriceInr: lightingWireM * unit,
      category: 'wiring',
    });
  }

  if (powerWireM > 0) {
    const unit = PRICE_LIST_INR.wirePowerPerM;
    items.push({
      id: 'wire-power',
      description: '2.5 sqmm Cu PVC insulated wire (power) – approx',
      unit: 'm',
      quantity: powerWireM,
      unitPriceInr: unit,
      totalPriceInr: powerWireM * unit,
      category: 'wiring',
    });
  }

  if (conduitM > 0) {
    const unit = PRICE_LIST_INR.conduitPerM;
    items.push({
      id: 'conduit',
      description: '20mm PVC conduit – approx',
      unit: 'm',
      quantity: conduitM,
      unitPriceInr: unit,
      totalPriceInr: conduitM * unit,
      category: 'wiring',
    });
  }

  const totalCostInr = items.reduce(
    (sum, item) => sum + item.totalPriceInr,
    0
  );

  return { items, totalCostInr };
}
