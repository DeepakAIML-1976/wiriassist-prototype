// lib/complianceEngine.ts
// Hybrid compliance engine for prototype (Option C).
// Takes room list + layout elements + simple load design result and returns warnings, fixes, and a score.
//
// Note: heuristics are conservative and intended for prototype/demo. Extend with exact tables from IS 732 and local codes later.

import { fetchRegionalRulesFromDB } from './rulesEngine'; // new async DB-backed helper

export type RoomInput = {
    id: string;
    name: string;
    usage: 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'office' | 'warehouse' | 'other';
    length_m: number; // meters
    width_m: number;  // meters
};

export type RoomElement = {
    type: 'light' | 'socket' | 'switch';
    x: number;
    y: number;
    meta?: Record<string, any>;
};

export type CircuitSummary = {
    id: string;
    name?: string;
    breaker_A: number;
    load_W: number;
};

export type DesignResult = {
    totalLightingLoadW: number;
    totalSocketLoadW: number;
    circuits: CircuitSummary[]; // optional, engine will still run without
    rooms: {
        roomId: string;
        roomName: string;
        lightingLoadW: number;
        socketLoadW: number;
        fixtures: number;
        sockets: number;
    }[];
    warnings?: string[];
};

export type ComplianceFinding = {
    id: string;
    level: 'critical' | 'warning' | 'info';
    message: string;
    field?: string;
    suggestion?: string;
};

export type ComplianceReport = {
    score: number; // 0 - 100
    findings: ComplianceFinding[];
    summary: {
        totalRooms: number;
        roomsWithIssues: number;
        criticalCount: number;
        warningCount: number;
        infoCount: number;
    };
};

// --- Configurable heuristics (conservative defaults) ---
const MIN_SOCKETS = {
    bedroom: 3,   // minimum general-purpose sockets
    living: 4,
    kitchen: 3,   // plus specific sockets suggested below
    bathroom: 0,  // sockets typically not allowed in immediate wet area; GFCI or outside area
    office: 5,
    warehouse: 2,
    other: 2,
};

const MIN_LIGHT_FIXTURES_PER_10M2 = 1; // rough: 1 fixture (e.g., 12W LED) per 10 m2 for prototype

const WET_AREA_REQUIRE_RCD = ['bathroom', 'kitchen', 'outdoor'];

const RECOMMENDED_WIRE_SIZES = {
    lighting: '1.5 sqmm',
    small_power: '2.5 sqmm',
    ac_heavy: '4 sqmm or larger', // suggestion only
};

const DEFAULT_LIGHT_FIXTURE_W = 12; // prototype uses 12W default fixtures

// utility: area
function areaOf(room: RoomInput) {
    return Math.max(0, room.length_m * room.width_m);
}

// helper to push finding id with dedupe
let _findingCounter = 0;
function mkFinding(level: ComplianceFinding['level'], message: string, field?: string, suggestion?: string): ComplianceFinding {
    _findingCounter++;
    return {
        id: `F${Date.now()}_${_findingCounter}`,
        level,
        message,
        field,
        suggestion,
    };
}

/**
 * evaluateCompliance (synchronous)
 * - THIS FUNCTION REMAINS SYNCHRONOUS to preserve existing usage.
 * - Pass options.regionalRules (object mapping categories -> rule objects) to apply location-specific checks.
 *
 * @param rooms - list of rooms (id,name,usage,length_m,width_m)
 * @param layoutByRoom - map roomId => array of RoomElement (light/socket/switch)
 * @param design - optional design result with loads & circuits
 * @param options - optional. existing code used { location?: string } - we keep that, and also accept options.regionalRules (object)
 */
export function evaluateCompliance(
    rooms: RoomInput[],
    layoutByRoom: Record<string, RoomElement[]>,
    design?: DesignResult,
    options?: { location?: string; regionalRules?: Record<string, any> } // new optional regionalRules
): ComplianceReport {
    _findingCounter = 0;
    const findings: ComplianceFinding[] = [];

    let roomsWithIssues = 0;

    // 1) Room-level checks
    for (const room of rooms) {
        const els = layoutByRoom[room.id] ?? [];
        const lights = els.filter((e) => e.type === 'light').length;
        const sockets = els.filter((e) => e.type === 'socket').length;
        const switches = els.filter((e) => e.type === 'switch').length;

        const a = areaOf(room);

        // Decide which min-lights to use: regional rules (if provided) override defaults
        const usageKey =
            room.usage === 'living' ? 'living'
                : room.usage === 'bedroom' ? 'bedroom'
                    : room.usage === 'kitchen' ? 'kitchen'
                        : room.usage === 'office' ? 'office'
                            : room.usage === 'warehouse' ? 'warehouse'
                                : 'other';

        // Regional category: pick household for residential-type rooms unless options specify otherwise.
        // If options.regionalRules provided it will be an object keyed by category names.
        // We'll try options.regionalRules.household for residential rooms, otherwise fallback to default consts.
        const regionalRules = options?.regionalRules ?? undefined;
        // determine category mapping for rule selection
        let appliedCategory = 'household';
        if (room.usage === 'office') appliedCategory = 'office';
        if (room.usage === 'warehouse') appliedCategory = 'warehouse';

        const ruleForCategory = regionalRules ? (regionalRules[appliedCategory] || regionalRules['household'] || null) : null;

        const minLights = ruleForCategory && ruleForCategory.min_lights_per_10m2
            ? Math.max(1, Math.ceil((a / 10) * Number(ruleForCategory.min_lights_per_10m2)))
            : Math.max(1, Math.ceil((a / 10) * MIN_LIGHT_FIXTURES_PER_10M2));

        if (lights < minLights) {
            findings.push(
                mkFinding(
                    'warning',
                    `Room "${room.name}" appears to have too few light points (${lights}). Recommended minimum for ${Math.round(a)} m² is ${minLights}.`,
                    'lights',
                    `Add ${minLights - lights} light point(s) to reach minimum illumination`
                )
            );
        }

        // sockets check - use regional min_sockets if provided
        const minSocketsDefault = (MIN_SOCKETS as any)[usageKey] ?? 2;
        const minSockets = ruleForCategory && typeof ruleForCategory.min_sockets !== 'undefined'
            ? Number(ruleForCategory.min_sockets)
            : minSocketsDefault;

        // Special kitchen guidance: ensure at least one dedicated for fridge + 1 for microwave/oven etc.
        if (room.usage === 'kitchen') {
            const kitchenSuggested = Math.max(minSockets, 2);
            if (sockets < kitchenSuggested) {
                findings.push(
                    mkFinding(
                        'warning',
                        `Kitchen "${room.name}" has ${sockets} sockets. Recommend at least ${kitchenSuggested} (fridge + appliances).`,
                        'sockets',
                        `Add ${kitchenSuggested - sockets} socket(s) - consider a dedicated 16A/20A circuit for large appliances`
                    )
                );
            }
        } else {
            if (sockets < minSockets) {
                findings.push(
                    mkFinding(
                        'warning',
                        `Room "${room.name}" has only ${sockets} socket(s). Recommended minimum is ${minSockets}.`,
                        'sockets',
                        `Add ${minSockets - sockets} socket(s)`
                    )
                );
            }
        }

        // wet area RCD check: if wet area and sockets or distance to sockets unclear, suggest RCD
        if (WET_AREA_REQUIRE_RCD.includes(room.usage)) {
            const hasSocket = sockets > 0;
            const rccbRequiredRegionally = ruleForCategory && typeof ruleForCategory.rccb_required !== 'undefined'
                ? Boolean(ruleForCategory.rccb_required)
                : true; // default: recommend RCD protection

            if (hasSocket) {
                const msg = `Wet area "${room.name}" contains socket(s). Ensure a 30 mA RCD (ELCB) protects this circuit and that sockets are IP-rated for wet locations.`;
                findings.push(
                    mkFinding(
                        rccbRequiredRegionally ? 'critical' : 'warning',
                        msg,
                        'sockets',
                        `Add 30 mA RCD protection for the circuit and use IP44+ rated fittings`
                    )
                );
            } else {
                findings.push(
                    mkFinding(
                        'info',
                        `Wet area "${room.name}" should be protected by a 30 mA RCD even if sockets are not present.`,
                        'rtd_risk',
                        `Provide 30 mA RCD on circuits serving this area`
                    )
                );
            }
        }

        // check for at least one switch (basic)
        if (switches < 1) {
            findings.push(
                mkFinding(
                    'warning',
                    `Room "${room.name}" has no switches placed in layout. Typically at least one switch is required.`,
                    'switches',
                    `Place switches near the entry door and as required for lighting control`
                )
            );
        }

        // if the regional rules contain notes for this category, surface them as info findings
        if (ruleForCategory && Array.isArray(ruleForCategory.notes)) {
            ruleForCategory.notes.forEach((n: string) => {
                findings.push(mkFinding('info', `Local rule: ${n}`));
            });
        }

        // mark if room had any findings
        const roomFindingsCount = findings.filter((f) => f.message.includes(`"${room.name}"`)).length;
        if (roomFindingsCount > 0) roomsWithIssues++;
    }

    // 2) Circuit & load checks (if design provided)
    if (design) {
        for (const c of design.circuits || []) {
            // determine appliedCategory from options.location or fallback - default to household
            const appliedCategory = 'household'; // for per-circuit rules you may pass desired category in options in future
            const ruleForCategory = options?.regionalRules ? (options.regionalRules[appliedCategory] || null) : null;

            // If DB provides a circuit_load_limit_w, use it to trigger critical finding
            const cityCircuitLimit = ruleForCategory && typeof ruleForCategory.circuit_load_limit_w !== 'undefined'
                ? Number(ruleForCategory.circuit_load_limit_w)
                : undefined;

            if (cityCircuitLimit && c.load_W > cityCircuitLimit) {
                findings.push(
                    mkFinding(
                        'critical',
                        `Circuit "${c.name ?? c.id}" load ${Math.round(c.load_W)} W exceeds local circuit limit of ${cityCircuitLimit} W.`,
                        'breaker',
                        `Split load or redesign circuit per local rules`
                    )
                );
            }

            // recommended breaker sizing logic (unchanged, still safe fallback)
            let suggestedBreaker = 10;
            if (c.load_W <= 800) suggestedBreaker = 6;
            else if (c.load_W <= 1500) suggestedBreaker = 10;
            else if (c.load_W <= 3700) suggestedBreaker = 16;
            else if (c.load_W <= 4600) suggestedBreaker = 20;
            else if (c.load_W <= 6000) suggestedBreaker = 25;
            else suggestedBreaker = 32;

            if (c.breaker_A < suggestedBreaker) {
                findings.push(
                    mkFinding(
                        'critical',
                        `Circuit "${c.name ?? c.id}" has breaker ${c.breaker_A} A but load ${Math.round(c.load_W)} W suggests at least ${suggestedBreaker} A breaker.`,
                        'breaker',
                        `Upgrade breaker or split load across additional circuits`
                    )
                );
            }

            // wire-size suggestion based on breaker
            let suggestedWire = '1.5 sqmm';
            if (suggestedBreaker <= 10) suggestedWire = '1.5 sqmm';
            else if (suggestedBreaker <= 20) suggestedWire = '2.5 sqmm';
            else if (suggestedBreaker <= 32) suggestedWire = '4 sqmm';
            else suggestedWire = '6 sqmm or larger';

            findings.push(
                mkFinding(
                    'info',
                    `Circuit "${c.name ?? c.id}" suggested wire size: ${suggestedWire} for a ${suggestedBreaker} A breaker.`,
                    'wire_size',
                    `Use at least ${suggestedWire} conductor for this circuit`
                )
            );
        }

        // total load vs main incomer - warn if main size unknown and total > typical thresholds
        const totalLoad = (design.totalLightingLoadW || 0) + (design.totalSocketLoadW || 0);
        if (totalLoad > 10000) {
            findings.push(
                mkFinding(
                    'critical',
                    `Total estimated connected load ${Math.round(totalLoad)} W is high — ensure main incomer and distribution are sized appropriately.`,
                    'total_load',
                    `Check main incomer sizing and consider splitting into multiple DPs/DBs`
                )
            );
        } else if (totalLoad > 5000) {
            findings.push(
                mkFinding(
                    'warning',
                    `Total estimated load ${Math.round(totalLoad)} W is moderate; verify distribution and consider load balancing.`,
                    'total_load',
                    `Consider splitting heavy appliances onto dedicated circuits`
                )
            );
        } else {
            findings.push(
                mkFinding(
                    'info',
                    `Total estimated load ${Math.round(totalLoad)} W looks within typical small-residential range.`,
                    'total_load'
                )
            );
        }
    } else {
        findings.push(
            mkFinding(
                'info',
                `No design/load data provided — circuit-level checks are limited. Provide design result to enable breaker/load checks.`,
                'design'
            )
        );
    }

    // 3) Conduit fill / general wiring hygiene checks (simple heuristics)
    for (const room of rooms) {
        const els = layoutByRoom[room.id] ?? [];
        const sockets = els.filter((e) => e.type === 'socket').length;
        const a = areaOf(room);
        if (sockets > 6 && a < 20) {
            findings.push(
                mkFinding(
                    'warning',
                    `Room "${room.name}" has ${sockets} sockets in a small area (${Math.round(a)} m²). Check conduit fill and distribution of outlets.`,
                    'conduit_fill',
                    `Avoid congested conduit runs; consider multiple routes or larger conduits`
                )
            );
        }
    }

    // 4) Give a compliance score: base 100, subtract weighted points for critical/warning
    let criticalCount = findings.filter((f) => f.level === 'critical').length;
    let warningCount = findings.filter((f) => f.level === 'warning').length;
    let infoCount = findings.filter((f) => f.level === 'info').length;

    let score = 100;
    score -= criticalCount * 20;
    score -= warningCount * 7;
    score -= Math.min(infoCount, 5) * 1; // info has minor impact
    score = Math.max(0, Math.min(100, score));

    const report: ComplianceReport = {
        score,
        findings,
        summary: {
            totalRooms: rooms.length,
            roomsWithIssues,
            criticalCount,
            warningCount,
            infoCount,
        },
    };

    return report;
}

/**
 * NEW async wrapper:
 * evaluateComplianceWithLocation
 * - Fetches DB-driven regional rules for the provided city name
 * - Calls the synchronous evaluateCompliance(...) with options.regionalRules populated
 *
 * Usage:
 *   await evaluateComplianceWithLocation(rooms, layoutByRoom, design, { location: 'Mumbai' });
 *
 * This preserves existing synchronous evaluateCompliance usage while providing DB-driven behavior.
 */
export async function evaluateComplianceWithLocation(
    rooms: RoomInput[],
    layoutByRoom: Record<string, RoomElement[]>,
    design?: DesignResult,
    options?: { location?: string } // options.location is city_name (string) expected
): Promise<ComplianceReport> {
    let regionalRules: Record<string, any> | undefined = undefined;

    const cityName = options?.location;
    if (cityName) {
        try {
            regionalRules = await fetchRegionalRulesFromDB(cityName);
        } catch (err) {
            console.warn('evaluateComplianceWithLocation: could not fetch regional rules:', err);
            regionalRules = undefined;
        }
    }

    // Call existing synchronous function, injecting rules object via options.regionalRules
    const mergedOptions = { ...(options || {}), regionalRules };
    return evaluateCompliance(rooms, layoutByRoom, design, mergedOptions);
}
