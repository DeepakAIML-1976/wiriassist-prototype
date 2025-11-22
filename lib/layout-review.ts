// lib/layout-review.ts

import type { DesignResult as CoreDesignResult } from './design-engine';
import type {
  ComplianceReport,
  RoomInput,
  RoomElement as CE_RoomElement,
} from './complianceEngine';

export type LayoutReviewPayload = {
  project: {
    id: string;
    name: string;
    type: string;
    city: string;
    country: string;
    standard: string;
  } | null;
  rooms: RoomInput[]; // we’ll adapt from your Room shape in the API route
  layouts: Record<string, CE_RoomElement[]>;
  designResult: CoreDesignResult | null;
  complianceReport: ComplianceReport;
  location?: string;
};

export function buildLayoutReviewPrompt(payload: LayoutReviewPayload): string {
  const { project, rooms, layouts, designResult, complianceReport, location } =
    payload;

  const locationText =
    location ||
    (project ? `${project.city}, ${project.country}` : 'Mumbai, India');

  const roomSummaries = rooms.map((r) => {
    const lg = layouts[r.id] || [];
    const counts: Record<string, number> = {};
    lg.forEach((el) => {
      const t = el.type || 'unknown';
      counts[t] = (counts[t] || 0) + 1;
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

  const complianceSummaryLines = [
    `Score: ${complianceReport.score}%`,
    `Rooms with issues: ${complianceReport.summary.roomsWithIssues} of ${complianceReport.summary.totalRooms}`,
  ];

  const complianceFindingsPreview = complianceReport.findings
    .slice(0, 12)
    .map((f) => `- [${f.level}] ${f.message}${f.suggestion ? ` (${f.suggestion})` : ''}`)
    .join('\n');

  return `
You are a senior electrical designer reviewing an internal layout (non-final) for small residential / office projects in ${locationText}, following typical practice aligned with IS:732 and related Indian wiring norms.

Your job is to give **practical, layout-focused suggestions** for an electrician and designer. Focus on:
- Whether the number and placement of fixtures and sockets looks reasonable for each room usage
- Obvious missing points (e.g., not enough sockets near work area, no light near wardrobe, missing AC point where expected)
- Overcrowding or impractical grouping (too many points on one wall, odd clustering)
- Safety-related placement issues (e.g., sockets too close to wet areas in bathrooms, kitchen points not separated logically, etc.)

Do **NOT** give exact distances (in mm) since only a coarse grid is available; talk in relative terms (e.g., "near the window wall", "by the entrance", "opposite the bed").

---

[PROJECT]
${project ? JSON.stringify(project, null, 2) : 'No project meta'}

[ROOMS & ELEMENT COUNTS]
${roomSummaries.join('\n')}

[RAW LAYOUT DATA]
${JSON.stringify(layouts, null, 2)}

[DESIGN RESULT – CIRCUITS]
${circuitsSummary}

[COMPLIANCE SUMMARY]
${complianceSummaryLines.join('\n')}

[COMPLIANCE FINDINGS (preview)]
${complianceFindingsPreview || 'No findings recorded.'}

---

Return your answer in this structure:

1. Overall impression (2–3 bullet points).
2. Room-by-room notes:
   - For each room: mention missing or extra points, and any obvious placement tweaks.
3. Safety & usability cautions:
   - Call out any layout that could confuse or annoy the user (e.g. light switch far from door).
4. Suggested tweaks in plain language for the electrician (bullet list).

Keep it concise and practical. Use clear headings and bullet points.
`;
}
