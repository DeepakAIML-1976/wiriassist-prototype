// lib/design-engine.ts

// --------- Types used by the UI ---------

export type RoomRecord = {
    id: string;
    name: string;
    usage: 'living' | 'sleeping' | 'office' | 'wet' | 'other';
    lighting_pref: 'standard' | 'bright' | 'cozy';
    length_m: number;
    width_m: number;
};

export type CircuitDesign = {
    id: string;              // e.g. 'L1', 'P1', 'AC1', 'G1', 'H1', 'DB-MAIN'
    name: string;
    type: 'lighting' | 'power' | 'ac' | 'heavy' | 'db';
    load_W: number;
    breaker_A: number;
};

export type RoomDesignResult = {
    roomId: string;
    roomName: string;
    fixtures: number;
    sockets: number;
    lightingLoadW: number;
    socketLoadW: number;
};

export type BomRow = {
    category: string;
    item: string;
    qty: number;
    unit: string;
    notes?: string;
};

export type DesignResult = {
    totalLightingLoadW: number;
    totalSocketLoadW: number;
    circuits: CircuitDesign[];
    rooms: RoomDesignResult[];
    warnings: string[];
    bom: BomRow[];
};

// Layout element type matching your RoomLayoutEditor
type EditorLayoutElement = {
    type: 'light' | 'socket' | 'switch';
    x: number;
    y: number;
    meta?: {
        device?: string; // 'fan' | 'ac' | 'geyser' | 'appliance' | '' | undefined
        [key: string]: any;
    };
};

// --------- Basic load assumptions (Mumbai / India, prototype) ---------

const FIXTURE_LOADS_W = {
    light: 12,
    fan: 75,
};

const SOCKET_GENERAL_W = 100;     // 6A general sockets
const SOCKET_HEAVY_W = 2000;      // 16A heavy / appliance sockets

const AC_LOAD_W = 1500;           // 1.5 kW nominal
const GEYSER_LOAD_W = 2000;       // 2 kW typical;

// By usage if no layout
const LUX_FACTOR_BY_USAGE: Record<
    RoomRecord['usage'],
    { lightsPer10m2: number }
> = {
    living: { lightsPer10m2: 1.2 },
    sleeping: { lightsPer10m2: 0.9 },
    office: { lightsPer10m2: 1.5 },
    wet: { lightsPer10m2: 1.0 },
    other: { lightsPer10m2: 1.0 },
};

const PREF_MULTIPLIER: Record<RoomRecord['lighting_pref'], number> = {
    standard: 1,
    bright: 1.25,
    cozy: 0.8,
};

const pickBreakerForLoad = (loadW: number): number => {
    if (loadW <= 0) return 0;
    const I = loadW / 230; // single phase
    if (I <= 6) return 6;
    if (I <= 10) return 10;
    if (I <= 16) return 16;
    if (I <= 20) return 20;
    if (I <= 25) return 25;
    if (I <= 32) return 32;
    return 40;
};

const breakerCapacityW = (breakerA: number) => 0.8 * breakerA * 230;

// Manufacturer suggestions (for BOM only – UI currently uses its own BOM)
const MANUFACTURER_HINTS: Record<string, string> = {
    'LED light points': 'Use ISI-marked fixtures (e.g., Havells / Philips).',
    'Ceiling fan points': 'Fan + regulator from Crompton / Havells.',
    'General 5/6A socket points': 'Modular switches from Anchor / Legrand.',
    'AC points': 'Isolated AC circuit, MCB + isolator (e.g., Schneider / L&T).',
    'Geyser points': 'Use proper ELCB/RCCB (e.g., Schneider / Legrand).',
    'Heavy appliance points':
        'Dedicated point for hob/oven/washing machine, rated MCB.',
    'Switch points': 'Modular plate switches (Anchor / Legrand / Havells).',
    'Distribution board (DB)':
        '8–12 way DB with MCB/RCCB (Legrand / Schneider / L&T).',
    'Copper cable 1.5 sqmm':
        'FR/FRLS copper cable (Finolex / Polycab).',
    'Copper cable 2.5 sqmm':
        'FR/FRLS copper cable (Finolex / Polycab).',
    'Copper cable 4 sqmm':
        'FR/FRLS copper cable (Finolex / Polycab).',
    'Copper cable 6 sqmm or larger':
        'FR/FRLS copper cable (Finolex / Polycab).',
};

// --------- Main engine ---------

export function generateDesign(
    rooms: RoomRecord[],
    layoutsByRoom?: Record<string, any[]>
): DesignResult {
    const roomResults: RoomDesignResult[] = [];
    const warnings: string[] = [];

    let totalLightingLoadW = 0;
    let totalSocketLoadW = 0;

    // Counters feeding BOM (even if your UI still uses its own)
    let totalLightPoints = 0;
    let totalFanPoints = 0;
    let totalSocketGeneralPoints = 0;
    let totalSocketHeavyPoints = 0;
    let totalAcPoints = 0;
    let totalGeyserPoints = 0;
    let totalSwitchPoints = 0;

    let totalGeneralSocketLoadW = 0;

    type HeavyCandidate = {
        roomId: string;
        roomName: string;
        kind: 'ac' | 'geyser' | 'appliance';
        load_W: number;
    };
    const heavyCandidates: HeavyCandidate[] = [];

    // -------- per-room scan --------
    for (const room of rooms) {
        const area = room.length_m * room.width_m;
        const rawLayout = layoutsByRoom?.[room.id] ?? [];
        const layout: EditorLayoutElement[] = (rawLayout || []) as EditorLayoutElement[];

        let lights = 0;
        let fans = 0;
        let socketsGeneral = 0;
        let socketsHeavy = 0;
        let acCount = 0;
        let geyserCount = 0;
        let switchCount = 0;

        if (layout.length > 0) {
            for (const el of layout) {
                const device = String(el.meta?.device || '').toLowerCase();

                if (el.type === 'light') {
                    // fan is encoded as light + meta.device === 'fan'
                    if (device === 'fan') {
                        fans += 1;
                    } else {
                        lights += 1;
                    }
                    switchCount += 1;
                } else if (el.type === 'socket') {
                    if (device === 'ac') {
                        acCount += 1;
                        socketsHeavy += 1;
                    } else if (device === 'geyser') {
                        geyserCount += 1;
                        socketsHeavy += 1;
                    } else if (device === 'appliance') {
                        socketsHeavy += 1;
                    } else {
                        socketsGeneral += 1;
                    }
                    switchCount += 1;
                } else if (el.type === 'switch') {
                    switchCount += 1;
                }
            }
        } else {
            // No layout: fall back to area-based heuristic
            const luxCfg =
                LUX_FACTOR_BY_USAGE[room.usage] || LUX_FACTOR_BY_USAGE.other;
            lights = Math.max(
                1,
                Math.round(
                    ((area / 10) *
                        luxCfg.lightsPer10m2 *
                        PREF_MULTIPLIER[room.lighting_pref])
                )
            );

            if (room.usage === 'living') {
                socketsGeneral = 4;
                socketsHeavy = 1; // TV / appliance
            } else if (room.usage === 'sleeping') {
                socketsGeneral = 3;
            } else if (room.usage === 'office') {
                socketsGeneral = 6;
                socketsHeavy = 1;
            } else if (room.usage === 'wet') {
                socketsGeneral = 2;
                geyserCount = 1;
                socketsHeavy = 1;
            } else {
                socketsGeneral = 2;
            }

            switchCount = lights + socketsGeneral + socketsHeavy + geyserCount + acCount;
        }

        // Room loads
        const lightingLoadW =
            lights * FIXTURE_LOADS_W.light + fans * FIXTURE_LOADS_W.fan;

        const socketGeneralLoadW = socketsGeneral * SOCKET_GENERAL_W;
        const socketHeavyApplianceLoadW = socketsHeavy * SOCKET_HEAVY_W;
        const acLoadW = acCount * AC_LOAD_W;
        const geyserLoadW = geyserCount * GEYSER_LOAD_W;

        // heavy candidates from layout / heuristics
        for (let i = 0; i < acCount; i++) {
            heavyCandidates.push({
                roomId: room.id,
                roomName: room.name,
                kind: 'ac',
                load_W: AC_LOAD_W,
            });
        }
        for (let i = 0; i < geyserCount; i++) {
            heavyCandidates.push({
                roomId: room.id,
                roomName: room.name,
                kind: 'geyser',
                load_W: GEYSER_LOAD_W,
            });
        }
        // treat each “appliance” / heavy socket as 2 kW
        for (let i = 0; i < socketsHeavy - acCount - geyserCount; i++) {
            heavyCandidates.push({
                roomId: room.id,
                roomName: room.name,
                kind: 'appliance',
                load_W: SOCKET_HEAVY_W,
            });
        }

        const roomSocketLoadW =
            socketGeneralLoadW + socketHeavyApplianceLoadW + acLoadW + geyserLoadW;

        totalLightingLoadW += lightingLoadW;
        totalSocketLoadW += roomSocketLoadW;
        totalGeneralSocketLoadW += socketGeneralLoadW;

        totalLightPoints += lights;
        totalFanPoints += fans;
        totalSocketGeneralPoints += socketsGeneral;
        totalSocketHeavyPoints += socketsHeavy;
        totalAcPoints += acCount;
        totalGeyserPoints += geyserCount;
        totalSwitchPoints += switchCount;

        roomResults.push({
            roomId: room.id,
            roomName: room.name,
            fixtures: lights + fans,
            sockets: socketsGeneral + socketsHeavy,
            lightingLoadW,
            socketLoadW: roomSocketLoadW,
        });
    }

    // -------- circuits --------
    const circuits: CircuitDesign[] = [];

    // 1) Lighting circuits
    if (totalLightingLoadW > 0) {
        const lightingBreaker = 10;
        const cap = breakerCapacityW(lightingBreaker);
        const n = Math.max(1, Math.ceil(totalLightingLoadW / cap));

        for (let i = 0; i < n; i++) {
            const remaining = Math.max(0, totalLightingLoadW - i * cap);
            const thisLoad = Math.min(cap, remaining);
            circuits.push({
                id: `L${i + 1}`,
                name: `Lighting Circuit L${i + 1}`,
                type: 'lighting',
                load_W: thisLoad,
                breaker_A: lightingBreaker,
            });
        }

        if (n > 2) {
            warnings.push(
                `Total lighting load (${Math.round(
                    totalLightingLoadW
                )} W) requires ${n} lighting circuits. Consider splitting by room/zone.`
            );
        }
    }

    // 2) General 6A power circuits
    if (totalGeneralSocketLoadW > 0) {
        const powerBreaker =
            totalGeneralSocketLoadW <= breakerCapacityW(16) ? 16 : 20;
        const cap = breakerCapacityW(powerBreaker);
        const n = Math.max(1, Math.ceil(totalGeneralSocketLoadW / cap));

        for (let i = 0; i < n; i++) {
            const remaining = Math.max(0, totalGeneralSocketLoadW - i * cap);
            const thisLoad = Math.min(cap, remaining);
            circuits.push({
                id: `P${i + 1}`,
                name: `General Power Circuit P${i + 1}`,
                type: 'power',
                load_W: thisLoad,
                breaker_A: powerBreaker,
            });
        }

        if (n > 2) {
            warnings.push(
                `General socket load (${Math.round(
                    totalGeneralSocketLoadW
                )} W) requires ${n} power circuits. Check grouping of sockets by room.`
            );
        }
    }

    // 3) Heavy devices (AC / geyser / appliance) as separate candidates
    if (heavyCandidates.length > 0) {
        const byKind: Record<
            HeavyCandidate['kind'],
            HeavyCandidate[]
        > = {
            ac: [],
            geyser: [],
            appliance: [],
        };

        for (const h of heavyCandidates) {
            byKind[h.kind].push(h);
        }

        (['ac', 'geyser', 'appliance'] as const).forEach((kind) => {
            const list = byKind[kind];
            if (list.length === 0) return;

            const totalLoadKind = list.reduce(
                (sum, h) => sum + h.load_W,
                0
            );

            // typical breakers 16–20A
            let breaker_A = 16;
            if (totalLoadKind > breakerCapacityW(16)) breaker_A = 20;

            const cap = breakerCapacityW(breaker_A);
            const n = Math.max(1, Math.ceil(totalLoadKind / cap));
            let remaining = totalLoadKind;

            const labelPrefix =
                kind === 'ac'
                    ? 'AC'
                    : kind === 'geyser'
                        ? 'G'
                        : 'H';

            for (let i = 0; i < n; i++) {
                const thisLoad = Math.min(cap, remaining);
                remaining -= thisLoad;

                circuits.push({
                    id: `${labelPrefix}${i + 1}`,
                    name:
                        kind === 'ac'
                            ? `AC Circuit ${labelPrefix}${i + 1}`
                            : kind === 'geyser'
                                ? `Geyser Circuit ${labelPrefix}${i + 1}`
                                : `Heavy Appliance Circuit ${labelPrefix}${i + 1}`,
                    type: kind === 'ac' ? 'ac' : 'heavy',
                    load_W: thisLoad,
                    breaker_A,
                });
            }

            if (n > 1) {
                warnings.push(
                    `Total ${kind === 'ac'
                        ? 'AC'
                        : kind === 'geyser'
                            ? 'geyser'
                            : 'heavy appliance'
                    } load (${Math.round(
                        totalLoadKind
                    )} W) requires ${n} dedicated circuits at ${breaker_A} A.`
                );
            } else {
                const capW = cap;
                if (totalLoadKind > 0.9 * capW) {
                    warnings.push(
                        `${kind === 'ac'
                            ? 'AC'
                            : kind === 'geyser'
                                ? 'Geyser'
                                : 'Heavy appliance'
                        } circuit is heavily loaded (${Math.round(
                            totalLoadKind
                        )} W). Consider splitting into 2 circuits.`
                    );
                }
            }
        });
    }

    // 4) Main DB incomer
    const totalCircuitLoad = circuits.reduce(
        (sum, c) => sum + c.load_W,
        0
    );
    if (totalCircuitLoad > 0) {
        const mainBreaker = pickBreakerForLoad(totalCircuitLoad * 1.25);
        circuits.unshift({
            id: 'DB-MAIN',
            name: 'Main Incomer',
            type: 'db',
            load_W: totalCircuitLoad,
            breaker_A: mainBreaker,
        });
    }

    // -------- BOM (for completeness; your UI still uses its own BOM) --------

    const bom: BomRow[] = [];

    if (totalLightPoints > 0) {
        bom.push({
            category: 'Lighting',
            item: 'LED light points',
            qty: totalLightPoints,
            unit: 'points',
            notes: MANUFACTURER_HINTS['LED light points'],
        });
    }
    if (totalFanPoints > 0) {
        bom.push({
            category: 'Lighting',
            item: 'Ceiling fan points',
            qty: totalFanPoints,
            unit: 'points',
            notes: MANUFACTURER_HINTS['Ceiling fan points'],
        });
    }
    if (totalSocketGeneralPoints > 0) {
        bom.push({
            category: 'Power',
            item: 'General 5/6A socket points',
            qty: totalSocketGeneralPoints,
            unit: 'points',
            notes: MANUFACTURER_HINTS['General 5/6A socket points'],
        });
    }
    if (totalSocketHeavyPoints > 0) {
        bom.push({
            category: 'Power',
            item: 'Heavy appliance points',
            qty: totalSocketHeavyPoints,
            unit: 'points',
            notes: MANUFACTURER_HINTS['Heavy appliance points'],
        });
    }
    if (totalAcPoints > 0) {
        bom.push({
            category: 'Power',
            item: 'AC points',
            qty: totalAcPoints,
            unit: 'points',
            notes: MANUFACTURER_HINTS['AC points'],
        });
    }
    if (totalGeyserPoints > 0) {
        bom.push({
            category: 'Power',
            item: 'Geyser points',
            qty: totalGeyserPoints,
            unit: 'points',
            notes: MANUFACTURER_HINTS['Geyser points'],
        });
    }
    if (totalSwitchPoints > 0) {
        bom.push({
            category: 'Accessories',
            item: 'Switch points',
            qty: totalSwitchPoints,
            unit: 'points',
            notes: MANUFACTURER_HINTS['Switch points'],
        });
    }
    if (circuits.length > 0) {
        bom.push({
            category: 'Distribution',
            item: 'Distribution board (DB)',
            qty: 1,
            unit: 'no.',
            notes: MANUFACTURER_HINTS['Distribution board (DB)'],
        });
    }

    const approxCablePerRoom = 30; // m
    const totalCable = approxCablePerRoom * Math.max(rooms.length, 1);
    bom.push(
        {
            category: 'Cabling',
            item: 'Copper cable 1.5 sqmm',
            qty: Math.round(totalCable * 0.6),
            unit: 'm',
            notes: MANUFACTURER_HINTS['Copper cable 1.5 sqmm'],
        },
        {
            category: 'Cabling',
            item: 'Copper cable 2.5 sqmm',
            qty: Math.round(totalCable * 0.3),
            unit: 'm',
            notes: MANUFACTURER_HINTS['Copper cable 2.5 sqmm'],
        },
        {
            category: 'Cabling',
            item: 'Copper cable 4 sqmm',
            qty: Math.round(totalCable * 0.1),
            unit: 'm',
            notes: MANUFACTURER_HINTS['Copper cable 4 sqmm'],
        }
    );

    return {
        totalLightingLoadW: Math.round(totalLightingLoadW),
        totalSocketLoadW: Math.round(totalSocketLoadW),
        circuits,
        rooms: roomResults,
        warnings,
        bom,
    };
}
