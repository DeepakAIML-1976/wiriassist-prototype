import { NextResponse } from 'next/server';

const RULE_SNIPPETS = [
  'Sockets and switches should be kept away from direct water sources like sinks, showers and wash basins to reduce risk of shock.',
  'Bathrooms and wet areas should use properly rated fixtures and be protected by RCD/ELCB/RCBO where possible.',
  'Lighting and socket circuits should be separated so that overloading on sockets does not cause a complete loss of lighting.',
  'High-load appliances such as AC, geyser, oven, and large motors should have their own dedicated circuit and MCB.',
  'Conductor size (sqmm) must be selected based on current carrying capacity, voltage drop and installation conditions.',
  'All metal parts that can be touched by users must be properly earthed and a continuous earth conductor provided.',
  'MCBs and protective devices should be chosen so that the cable is protected (MCB rating must not exceed cable rating).',
  'Neutral and earth conductors must never be interchanged; proper polarity must be maintained at outlets.',
  'Distribution boards should be accessible, clearly labelled and not located in very damp or explosive locations.',
  'Use of too many points on one circuit can cause nuisance tripping and overheating of conductors.',
];

export async function POST(req: Request) {
  try {
    const { project, designResult, complianceReport, finding } = await req.json();

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OPENAI_API_KEY is not configured' },
        { status: 500 }
      );
    }

    const systemPrompt = `
You are an electrical safety and compliance assistant for residential and small office projects in India (based broadly on IS 732 and common DISCOM practices).
Your job is to explain to electricians, contractors and designers:

- WHY a particular compliance finding / warning is important,
- WHAT risk it is trying to avoid,
- HOW it is normally addressed in practice in Indian installations.

Guidelines:
- Use simple, practical language (no heavy legal or code jargon).
- DO NOT invent exact clause numbers or pretend you have the full IS 732 text.
- Focus on safety principles, typical Indian practice, and the specific context of the finding.
- Provide 1–2 short paragraphs + 3–5 bullet points with recommended actions.
- Mention that this is guidance and final design should follow local codes and utility rules.
`;

    const kbText =
      'Reference safety notes (not exact code text):\n- ' +
      RULE_SNIPPETS.join('\n- ');

    const payload = {
      model: 'gpt-4.1-mini',
      temperature: 0.3,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content:
            kbText +
            '\n\nHere is the current project and compliance context:\n' +
            JSON.stringify(
              {
                project,
                designSummary: designResult
                  ? {
                      totalLightingW: designResult.totalLightingLoadW,
                      totalSocketW: designResult.totalSocketLoadW,
                      circuitCount: designResult.circuits?.length || 0,
                    }
                  : null,
                complianceSummary: complianceReport?.summary,
              },
              null,
              2
            ) +
            '\n\nExplain this specific finding in detail for an Indian electrician:\n' +
            JSON.stringify(finding, null, 2),
        },
      ],
    };

    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!resp.ok) {
      const text = await resp.text();
      console.error('OpenAI rules-qa error:', text);
      return NextResponse.json(
        { error: 'OpenAI error', details: text },
        { status: 500 }
      );
    }

    const data = await resp.json();
    const explanation =
      data.choices?.[0]?.message?.content ||
      'No explanation generated. Try again.';

    return NextResponse.json({ explanation });
  } catch (err: any) {
    console.error('rules-qa route error:', err);
    return NextResponse.json(
      { error: err.message || 'Unexpected error' },
      { status: 500 }
    );
  }
}
