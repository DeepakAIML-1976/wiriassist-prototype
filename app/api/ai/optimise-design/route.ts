// app/api/ai/optimise-design/route.ts
import { NextRequest, NextResponse } from 'next/server';

const OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4.1-mini';

export async function POST(req: NextRequest) {
    try {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
            return NextResponse.json(
                { error: 'OPENAI_API_KEY is not configured.' },
                { status: 500 }
            );
        }

        const body = await req.json();
        const { project, designResult, complianceReport, bom, pricedBom } = body;

        const messages = [
            {
                role: 'system' as const,
                content:
                    'You are a senior electrical design engineer helping optimise small residential and office wiring layouts in India (e.g. Mumbai). Your goal: reduce cost and complexity while keeping safety and code compliance. Respond in concise, bullet-pointed English. Do NOT give generic advice; always reference circuits, rooms, loads, and BOM items when possible.',
            },
            {
                role: 'user' as const,
                content: `
Here is the data for this project:

[PROJECT]
${JSON.stringify(project, null, 2)}

[DESIGN_RESULT]
${JSON.stringify(designResult, null, 2)}

[COMPLIANCE_REPORT]
${JSON.stringify(complianceReport, null, 2)}

[BOM]
${JSON.stringify(bom, null, 2)}

[PRICED_BOM]
${JSON.stringify(pricedBom, null, 2)}

TASK:
1. First, give a short 2–3 line summary of how "heavy" or "light" this design is.
2. Suggest specific ways to:
   - Reduce cost (e.g. fewer circuits, change wire sizes where safe, reduce fixture count in over-lit areas, consolidate DBs).
   - Improve practicality for electricians (simpler routing, clearer grouping).
3. Call out any changes that might impact safety or compliance, and how to mitigate.

Format your answer in sections:
- Overview
- Cost optimisation ideas
- Practical implementation notes for the electrician
- Safety / compliance cautions
`,
            },
        ];

        const response = await fetch(OPENAI_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: OPENAI_MODEL,
                messages,
                temperature: 0.5,
            }),
        });

        if (!response.ok) {
            const text = await response.text();
            console.error('OpenAI error:', text);
            return NextResponse.json(
                { error: 'OpenAI API call failed', details: text },
                { status: 500 }
            );
        }

        const data = await response.json();

        const content =
            data?.choices?.[0]?.message?.content ||
            'No optimisation suggestions were generated.';

        return NextResponse.json({ suggestions: content });
    } catch (err: any) {
        console.error('Error in optimise-design route:', err);
        return NextResponse.json(
            { error: err?.message || 'Unexpected server error.' },
            { status: 500 }
        );
    }
}
