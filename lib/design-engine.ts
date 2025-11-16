// lib/design-engine.ts

// High-level types matching how the design page uses this module

export type RoomUsage = 'living' | 'sleeping' | 'office' | 'wet' | 'other';
export type LightingPref = 'standard' | 'bright' | 'cozy';

export type RoomRecord = {
  id: string;
  name: string;
  usage: RoomUsage;
  lighting_pref: LightingPref;
  length_m: number;
  width_m: number;
};

// Layout element as used by the RoomLayoutEditor / layoutsState
export type LayoutElementMeta = {
  device?:
    | 'light'
    | 'fan'
    | 'ac'
    | 'geyser'
    | 'microwave'
    | 'washing'
    | 'appliance'
    | 'socket'
    | string;
  [key: string]: any;
};

export type LayoutElement = {
  id: string;
  type: 'light' | 'socket' | 'switch' | 'db' | string;
  x: number;
  y: number;
  meta?: LayoutElementMeta;
};

export type RoomDesignSummary = {
  roomId: string;
  roomName: string;
  fixtures: number;
  sockets: number;
  lightingLoadW: number;
  socketLoadW: number;
};

export type CircuitDesign = {
  id: string;
  name: string;
  breaker_A: number;
  load_W: number;
};

export type DesignResult = {
  rooms: RoomDesignSummary[];
  totalLightingLoadW: number;
  totalSocketLoadW: number;
  circuits: CircuitDesign[];
  warnings: string[];
};

// ---------------------------------------------------------------------
// Internal constants
// ---------------------------------------------------------------------

// Simple prototype assumptions for appliance loads (W)
const APPLIANCE_LOADS = {
  ac: 1500,
  geyser: 2000,
  microwave: 1200,
  washing: 1000,
  appliance: 800, // generic heavy appliance
};

const LED_FIXTURE_W = 12; // per light point
const GENERAL_SOCKET_W = 100; // diversified per general socket (prototype)

// ---------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------

function defaultSocketsForUsage(usage: RoomUsage): number {
  switch (usage) {
    case 'living':
      return 4;
    case 'sleeping':
      return 3;
    case 'office':
      return 6;
    case 'wet':
      return 2;
    case 'other':
    default:
      return 2;
  }
}

function fixturesFromArea(
  area_m2: number,
  pref: LightingPref
): number {
  // Base: 1 fixture per ~9 m²
  let base = Math.max(1, Math.round(area_m2 / 9));

  if (pref === 'bright') {
    base = Math.round(base * 1.3);
  } else if (pref === 'cozy') {
    base = Math.max(1, Math.round(base * 0.8));
  }

  return base;
}

function chooseLightingBreaker(loadW: number): number {
  if (loadW <= 800) return 6;
  if (loadW <= 1500) return 10;
  return 16;
}

function choosePowerBreaker(loadW: number): number {
  if (loadW <= 2500) return 16;
  if (loadW <= 4000) return 20;
  return 32;
}

// ---------------------------------------------------------------------
// Main API
// ---------------------------------------------------------------------

/**
 * Core design engine used by the design page and the /api/ai routes.
 *
 * rooms  – metadata (usage, dimensions, lighting preference)
 * layouts – optional mapping roomId -> layout elements from the grid editor
 */
export function generateDesign(
  rooms: RoomRecord[],
  layouts?: Record<string, LayoutElement[]>
): DesignResult {
  const roomSummaries: RoomDesignSummary[] = [];
  const warnings: string[] = [];

  let totalLightingLoadW = 0;
  let totalSocketLoadW = 0;

  for (const room of rooms) {
    const layout: LayoutElement[] = layouts?.[room.id] ?? [];

    const lightElements = layout.filter((el) => el.type === 'light');
    const socketElements = layout.filter((el) => el.type === 'socket');

    const area = Math.max(1, room.length_m * room.width_m);

    // --- Fixtures ---
    let fixturesCount = lightElements.length;
    if (fixturesCount === 0) {
      fixturesCount = fixturesFromArea(area, room.lighting_pref);
    }

    const lightingLoadW = fixturesCount * LED_FIXTURE_W;

    // --- Sockets and appliances ---
    let baseSocketCount: number;
    if (socketElements.length > 0) {
      baseSocketCount = socketElements.length;
    } else {
      baseSocketCount = defaultSocketsForUsage(room.usage);
    }

    // Start with diversified general socket load
    let socketLoadW = baseSocketCount * GENERAL_SOCKET_W;

    // Extra loads for specific appliances tagged in layout
    let hasHeavyAppliance = false;

    for (const el of socketElements) {
      const dev = el.meta?.device as string | undefined;
      if (!dev) continue;

      if (dev === 'ac') {
        socketLoadW += APPLIANCE_LOADS.ac;
        hasHeavyAppliance = true;
      } else if (dev === 'geyser') {
        socketLoadW += APPLIANCE_LOADS.geyser;
        hasHeavyAppliance = true;
      } else if (dev === 'microwave') {
        socketLoadW += APPLIANCE_LOADS.microwave;
        hasHeavyAppliance = true;
      } else if (dev === 'washing') {
        socketLoadW += APPLIANCE_LOADS.washing;
        hasHeavyAppliance = true;
      } else if (dev === 'appliance') {
        socketLoadW += APPLIANCE_LOADS.appliance;
        hasHeavyAppliance = true;
      }
    }

    // Kitchen heuristic: if room name contains "kitchen", assume a fridge
    const isKitchenByName = room.name.toLowerCase().includes('kitchen');
    const hasAnySocketLayout = socketElements.length > 0;

    if (isKitchenByName) {
      if (hasAnySocketLayout || baseSocketCount > 0) {
        socketLoadW += APPLIANCE_LOADS.appliance; // use generic as "fridge" approx
        hasHeavyAppliance = true;
      }
    }

    // Wet area heuristic: geyser + washing machine where appropriate and not explicitly tagged
    if (room.usage === 'wet') {
      const hasGeyserSocket = socketElements.some(
        (el) => el.meta?.device === 'geyser'
      );
      const hasWasherSocket = socketElements.some(
        (el) => el.meta?.device === 'washing'
      );

      if (!hasGeyserSocket && baseSocketCount >= 1) {
        socketLoadW += APPLIANCE_LOADS.geyser;
        hasHeavyAppliance = true;
      }
      if (!hasWasherSocket && baseSocketCount >= 2) {
        socketLoadW += APPLIANCE_LOADS.washing;
        hasHeavyAppliance = true;
      }
    }

    const roomLightingLoadRounded = Math.round(lightingLoadW);
    const roomSocketLoadRounded = Math.round(socketLoadW);

    totalLightingLoadW += roomLightingLoadRounded;
    totalSocketLoadW += roomSocketLoadRounded;

    roomSummaries.push({
      roomId: room.id,
      roomName: room.name,
      fixtures: fixturesCount,
      sockets: baseSocketCount,
      lightingLoadW: roomLightingLoadRounded,
      socketLoadW: roomSocketLoadRounded,
    });

    // Per-room warnings (prototype-level)
    if (hasHeavyAppliance && roomSocketLoadRounded > 3000) {
      warnings.push(
        `Room "${room.name}": socket/appliance load is high (~${roomSocketLoadRounded} W). Consider a dedicated circuit for heavy loads.`
      );
    }
    if (roomLightingLoadRounded > 1000) {
      warnings.push(
        `Room "${room.name}": lighting load is relatively high (~${roomLightingLoadRounded} W). Consider splitting lighting points across two switches or circuits.`
      );
    }
  }

  // --- Circuits (very simplified prototype logic) ---
  const totalLightingRounded = Math.round(totalLightingLoadW);
  const totalSocketRounded = Math.round(totalSocketLoadW);

  const lightingBreakerA = chooseLightingBreaker(totalLightingRounded);
  const powerBreakerA = choosePowerBreaker(totalSocketRounded);

  const circuits: CircuitDesign[] = [
    {
      id: 'L1',
      name: 'Lighting Circuit L1',
      breaker_A: lightingBreakerA,
      load_W: totalLightingRounded,
    },
    {
      id: 'P1',
      name: 'Power Circuit P1',
      breaker_A: powerBreakerA,
      load_W: totalSocketRounded,
    },
  ];

  // Global warnings
  if (totalLightingRounded > 1500) {
    warnings.push(
      `Total lighting load (~${totalLightingRounded} W) is high for a single circuit. Consider adding a second lighting circuit (L2).`
    );
  }
  if (totalSocketRounded > 3500) {
    warnings.push(
      `Total socket/appliance load (~${totalSocketRounded} W) is high. Consider splitting into multiple power circuits (P1, P2) and using dedicated lines for AC/geyser.`
    );
  }

  return {
    rooms: roomSummaries,
    totalLightingLoadW: totalLightingRounded,
    totalSocketLoadW: totalSocketRounded,
    circuits,
    warnings,
  };
}
