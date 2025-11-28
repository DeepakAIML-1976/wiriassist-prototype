// lib/rulesEngine.ts
/**
 * Regional Electrical Rules and Standards (India Metro Cities)
 * Supports Mumbai, Delhi, Chennai, Kolkata, Bengaluru
 * Easily extendable for other cities.
 *
 * NOTE: This file keeps the original, working synchronous exports (getRegionalRules, listAvailableLocations)
 * but also provides async DB-backed helpers so your engine can gradually adopt DB-driven rules.
 */

import { supabase } from '@/lib/supabaseClient'; // ensure path matches your project

export interface RegionalRuleSet {
    city: string;
    voltage: number; // Nominal voltage in volts
    circuitLoadLimit?: number; // Max load per circuit (W)
    heavyCircuitLimit?: number; // Max load for heavy appliances (W)
    deratingFactor?: number; // Multiplier for circuit safety margin
    notes: string[];
    standards: string[];
    // optional fields that DB may supply
    min_sockets?: number;
    min_lights_per_10m2?: number;
    rccb_required?: boolean;
    earthing_type?: string;
}

const REGIONAL_RULES: Record<string, RegionalRuleSet> = {
    Mumbai: {
        city: "Mumbai",
        voltage: 230,
        circuitLoadLimit: 2000,
        heavyCircuitLimit: 3000,
        deratingFactor: 0.9,
        notes: [
            "Follow IS 732 for wiring code compliance.",
            "RCCB required for all AC and Geyser circuits.",
            "Neutral bus segregation for high-load rooms."
        ],
        standards: ["IS 732", "IS 3043", "IS 694"],
        min_sockets: 3,
        min_lights_per_10m2: 1,
        rccb_required: true,
        earthing_type: 'TN-S'
    },
    Delhi: {
        city: "Delhi",
        voltage: 230,
        circuitLoadLimit: 2200,
        heavyCircuitLimit: 3200,
        deratingFactor: 0.88,
        notes: [
            "Follow Delhi Electrical Inspectorate safety codes.",
            "Ensure surge protection devices for commercial setups."
        ],
        standards: ["IS 732", "IS 3043", "IS 62305"],
        min_sockets: 3,
        min_lights_per_10m2: 1,
        rccb_required: true
    },
    Chennai: {
        city: "Chennai",
        voltage: 230,
        circuitLoadLimit: 2000,
        heavyCircuitLimit: 2800,
        deratingFactor: 0.9,
        notes: [
            "Use corrosion-resistant earthing systems.",
            "All bathrooms require 30mA RCD protection."
        ],
        standards: ["IS 3043", "IS 732", "IS 9550"],
        min_sockets: 3,
        min_lights_per_10m2: 1,
        rccb_required: true
    },
    Kolkata: {
        city: "Kolkata",
        voltage: 230,
        circuitLoadLimit: 2100,
        heavyCircuitLimit: 3000,
        deratingFactor: 0.9,
        notes: [
            "Follow WBSEDCL supply voltage fluctuation guidance.",
            "Separate circuits for ACs and high-load kitchen appliances."
        ],
        standards: ["IS 732", "IS 3043"],
        min_sockets: 3,
        min_lights_per_10m2: 1
    },
    Bengaluru: {
        city: "Bengaluru",
        voltage: 230,
        circuitLoadLimit: 2000,
        heavyCircuitLimit: 2800,
        deratingFactor: 0.92,
        notes: [
            "Ensure lightning protection for buildings above 15m.",
            "Use of energy-efficient appliances recommended."
        ],
        standards: ["IS 3043", "IS 732", "IS 1646"],
        min_sockets: 3,
        min_lights_per_10m2: 1,
        rccb_required: true
    }
};

// --- Original synchronous API preserved for backwards compatibility ---
export function getRegionalRules(cityName: string): RegionalRuleSet {
    return REGIONAL_RULES[cityName] || REGIONAL_RULES["Mumbai"];
}

export function listAvailableLocations(): string[] {
    return Object.keys(REGIONAL_RULES);
}

// --- New: DB-backed async helpers (non-breaking additions) ---

/**
 * fetchRegionalRulesFromDB
 * - cityName: the city_name text from your 'locations' table
 * Returns an object mapping categories to DB rule rows if present,
 * otherwise returns a best-effort object constructed from REGIONAL_RULES fallback.
 */
export async function fetchRegionalRulesFromDB(cityName: string) {
    try {
        // 1) find location id
        const { data: locRows, error: locErr } = await supabase
            .from('locations')
            .select('id, city_name')
            .eq('city_name', cityName)
            .limit(1)
            .maybeSingle();

        if (locErr) {
            console.warn('fetchRegionalRulesFromDB: error fetching location:', locErr.message);
            // fallback to static
            return buildFallbackRules(cityName);
        }

        if (!locRows) {
            // no location found - fallback
            return buildFallbackRules(cityName);
        }

        const locationId = (locRows as any).id;

        // 2) fetch rules for this location
        const { data: rulesData, error: rulesErr } = await supabase
            .from('location_compliance_rules')
            .select('*')
            .eq('location_id', locationId);

        if (rulesErr) {
            console.warn('fetchRegionalRulesFromDB: error fetching rules:', rulesErr.message);
            return buildFallbackRules(cityName);
        }

        // Build mapping category => rule object (shallow)
        const mapping: Record<string, any> = {};
        (rulesData || []).forEach((r: any) => {
            mapping[r.category] = {
                ...r
            };
        });

        // If DB had no categories, fallback to static
        if (!Object.keys(mapping).length) {
            return buildFallbackRules(cityName);
        }

        return mapping;
    } catch (err) {
        console.error('fetchRegionalRulesFromDB unexpected error:', err);
        return buildFallbackRules(cityName);
    }
}

/**
 * listLocationsFromDB - returns array of { id, city_name } for UI dropdowns
 */
export async function listLocationsFromDB(): Promise<{ id: number; city_name: string }[]> {
    try {
        const { data, error } = await supabase
            .from('locations')
            .select('id, city_name')
            .order('city_name', { ascending: true });

        if (error) {
            console.warn('listLocationsFromDB error:', error.message);
            return [];
        }
        return (data || []) as { id: number; city_name: string }[];
    } catch (err) {
        console.error('listLocationsFromDB unexpected error:', err);
        return [];
    }
}

// Creates a minimal fallback mapping using the static REGIONAL_RULES (if present)
function buildFallbackRules(cityName: string) {
    const r = REGIONAL_RULES[cityName] || REGIONAL_RULES['Mumbai'];
    // convert static into a mapping for common categories
    const fallback: Record<string, any> = {
        household: {
            city: r.city,
            voltage: r.voltage,
            circuitLoadLimit: r.circuitLoadLimit,
            heavyCircuitLimit: r.heavyCircuitLimit,
            deratingFactor: r.deratingFactor,
            notes: r.notes,
            standards: r.standards,
            min_sockets: r.min_sockets,
            min_lights_per_10m2: r.min_lights_per_10m2,
            rccb_required: r.rccb_required,
            earthing_type: (r as any).earthing_type
        },
        office: {
            city: r.city,
            voltage: r.voltage,
            circuitLoadLimit: r.circuitLoadLimit,
            heavyCircuitLimit: r.heavyCircuitLimit,
            deratingFactor: r.deratingFactor,
            notes: r.notes,
            standards: r.standards,
            min_sockets: r.min_sockets,
            min_lights_per_10m2: r.min_lights_per_10m2,
            rccb_required: r.rccb_required,
            earthing_type: (r as any).earthing_type
        },
        warehouse: {
            city: r.city,
            voltage: r.voltage,
            circuitLoadLimit: r.circuitLoadLimit,
            heavyCircuitLimit: r.heavyCircuitLimit,
            deratingFactor: r.deratingFactor,
            notes: r.notes,
            standards: r.standards,
            min_sockets: r.min_sockets,
            min_lights_per_10m2: r.min_lights_per_10m2,
            rccb_required: r.rccb_required,
            earthing_type: (r as any).earthing_type
        }
    };
    return fallback;
}
