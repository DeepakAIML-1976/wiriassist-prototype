import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { project, designResult, complianceReport, bom } = await req.json();

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OPENAI_API_KEY is not configured' },
        { status: 500 }
      );
    }

    const systemPrompt = `
You are an expert electrical consultant in Mumbai. Produce a simple, friendly, easy-to-understand summary of the electrical layout and safety design for homeowners and interior designers. Avoid technical jargon.

Write like explaining to a normal client, covering:
- Overall project description (location & type)
- Key electrical facts (fixtures & sockets in total, circuits, breaker capacity)
- Safety assurances (MCBs, DB, wire sizes, compliance points)
- Comfort & usability notes
- Future expansion readiness
- Cost-benefit considerations (high level)
- 5–7 bullet highlights

Tone:
- friendly, professional, confident, clear
- NO tables, only paragraphs + bulleted lists
- Can include gentle explanation of WHY choices are good
- No fake code numbers or legal claims.
`;

    const payload = {
      model: 'gpt-4.1-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content:
            'Generate a client-facing explanation using this project design:\n\n' +
            JSON.stringify({ project, designResult, complianceReport, bom }, null, 2),
        },
      ],
      temperature: 0.35,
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
      return NextResponse.json({ error: 'OpenAI error', details: text }, { status: 500 });
    }

    const data = await resp.json();
    const summary =
      data.choices?.[0]?.message?.content || 'No summary available.';

    return NextResponse.json({ summary });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
