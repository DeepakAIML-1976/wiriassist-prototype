// lib/auto-layout.ts

import type {
    RoomInput,
    RoomElement as CE_RoomElement,
    DesignResult as CE_DesignResult,
    ComplianceReport,
} from './complianceEngine';

export type AutoLayoutPayload = {
    project: {
        id: string;
        name: string;
        type: string;
        city: string;
        country: string;
        standard: string;
    } | null;
    rooms: RoomInput[];
    layouts: Record<string, CE_RoomElement[]>;
    designResult: CE_DesignResult | null;
    complianceReport: ComplianceReport;
    location?: string;
};

export type AutoLayoutElementSuggestion = {
    type: 'light' | 'socket' | 'switch' | 'fan';
    x: number;
    y: number;
    device?:
    | 'ceiling_light'
    | 'tube_light'
    | 'fan'
    | 'ac'
    | 'socket_6a'
    | 'socket_16a'
    | 'geyser'
    | 'appliance'
    | 'tv'
    | 'wifi'
    | string;
};

export type AutoLayoutRoomSuggestion = {
    roomId: string;
    reasoning?: string;
    elements: AutoLayoutElementSuggestion[];
};

export type AutoLayoutPlan = {
    rooms: AutoLayoutRoomSuggestion[];
    globalNotes?: string;
};

export function buildAutoLayoutPrompt(payload: AutoLayoutPayload): string {
    const { project, rooms, layouts, designResult, complianceReport, location } =
        payload;

    const locationText =
        location ||
        (project ? `${project.city}, ${project.country}` : 'Mumbai, India');

    const roomLines = rooms.map((r) => {
        const layout = layouts[r.id] || [];
        const counts: Record<string, number> = {};
        layout.forEach((el) => {
            const key = el.type || 'unknown';
            counts[key] = (counts[key] || 0) + 1;
        });

        const countStr =
            Object.keys(counts).length === 0
                ? 'no elements placed'
                : Object.entries(counts)
                    .map(([t, n]) => `${n}× ${t}`)
                    .join(', ');

        return `- ${r.name} (${r.usage}, ${r.length_m}m x ${r.width_m}m): ${countStr}`;
    });

    const circuitsSummary =
        designResult && designResult.circuits && designResult.circuits.length > 0
            ? designResult.circuits
                .map(
                    (c) =>
                        `${c.name} – ${Math.round(c.load_W)} W, breaker ${c.breaker_A} A`
                )
                .join('\n')
            : 'No explicit circuits generated.';

    const complianceSummary = `Score: ${complianceReport.score}%. Rooms with issues: ${complianceReport.summary.roomsWithIssues} of ${complianceReport.summary.totalRooms}.`;

    return `
You are a senior electrical designer creating a **first-pass auto layout** for small residential / office projects in ${locationText}, aligned with Indian practice (IS:732, typical Mumbai norms).

We have:
- Room dimensions and usage
- A simple 2D grid for each room (x, y integer cells)
- Optional existing elements already placed by the user
- A basic design result and compliance report

Your job: propose **additional fixtures and points** to add, without removing or modifying existing ones. This is a helper for an electrician and designer, not a final drawing.

Fixture set to use (do not invent new types):
- Ceiling Light (type: "light", device: "ceiling_light", ~12W)
- Tube Light (type: "light", device: "tube_light", ~20W)
- Fan (type: "light", device: "fan", ~75W) – ceiling fan symbol
- General Socket 6A (type: "socket", device: "socket_6a", ~100W)
- Heavy Socket 16A (type: "socket", device: "socket_16a", ~2kW) – for heater, oven, etc.
- Geyser point (type: "socket", device: "geyser", ~2kW)
- Appliance point (type: "socket", device: "appliance", ~1–2kW, washing machine etc.)
- TV point (type: "socket", device: "tv")
- WiFi/router point (type: "socket", device: "wifi")
- Fan switch / normal switch (type: "switch")
(If unsure, prefer ceiling_light + socket_6a + fan where reasonable.)

Important:
- **Do NOT remove or reposition** existing elements. Only propose new ones.
- Work in the coordinate system of the existing layout: integer "x" and "y" grid cells per room.
- Place switches nearer to doors / entrances where possible.
- In wet areas (bathrooms, toilets), keep sockets away from shower zones and use minimal points (geyser, exhaust fan if needed).
- In kitchens, separate heavy appliance circuits logically (fridge, microwave, hob, etc.), but only as suggestions.
- For bedrooms, ensure at least one light near door + one general light + convenience sockets near bed.

[PROJECT]
${project ? JSON.stringify(project, null, 2) : 'No project meta'}

[ROOMS]
${roomLines.join('\n')}

[EXISTING LAYOUT JSON]
${JSON.stringify(layouts, null, 2)}

[DESIGN SUMMARY]
${circuitsSummary}

[COMPLIANCE SUMMARY]
${complianceSummary}

---

Return ONLY a single JSON object in the following exact structure (no extra commentary):

{
  "rooms": [
    {
      "roomId": "room-id-from-input",
      "reasoning": "short explanation of what you added and why",
      "elements": [
        {
          "type": "light" | "socket" | "switch" | "fan",
          "x": 3,
          "y": 2,
          "device": "ceiling_light" | "tube_light" | "fan" | "ac" | "socket_6a" | "socket_16a" | "geyser" | "appliance" | "tv" | "wifi"
        }
      ]
    }
  ],
  "globalNotes": "any overall notes about the layout, safety, or limitations"
}

Rules:
- Omit rooms where you don't want to add anything (or provide an empty "elements" array).
- All coordinates must be integers.
- Make sure "roomId" matches one of the IDs from the input "rooms".
`;
}
