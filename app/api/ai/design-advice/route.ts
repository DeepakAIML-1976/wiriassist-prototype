// app/api/ai/design-advice/route.ts
import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const { project, designResult, complianceReport, bom, messages } = body;

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OPENAI_API_KEY is not configured on the server.' },
        { status: 500 }
      );
    }

    const lastUserMessage =
      (messages && messages.length > 0
        ? messages[messages.length - 1].text
        : '') || '';

    const systemPrompt = `
You are an electrical design assistant for residential and small office projects in Mumbai, India.
You help electricians, contractors, and designers understand:
- connected loads and circuits,
- breaker sizing and wire sizing,
- safety and compliance (IS 732, basic Indian wiring practice),
- practical recommendations (future expansion, convenience, cost/safety trade-offs).

Constraints:
- Base all reasoning on the structured data sent (project, designResult, complianceReport, bom).
- DO NOT invent exact code clause numbers or pretend you have the full IS 732 text; speak in general best-practice terms.
- Be concise, practical, and clear. Use bullet points where helpful.
- If the user asks for something unclear, ask for clarification briefly.
- Prefer metric units and Indian terminology (MCB, DB, sqmm, kW, etc.).
`;

    const userContext = {
      question: lastUserMessage,
      project,
      designResult,
      complianceReport,
      bom,
    };

    const payload = {
      model: 'gpt-4.1-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content:
            'Here is the current project design data and my question. Respond only to the question, but use the data for context.\n\n' +
            JSON.stringify(userContext, null, 2),
        },
      ],
      temperature: 0.3,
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
      console.error('OpenAI API error:', text);
      return NextResponse.json(
        { error: 'OpenAI API error', details: text },
        { status: 500 }
      );
    }

    const data = await resp.json();
    const reply =
      data.choices?.[0]?.message?.content ||
      'I was not able to generate a response.';

    return NextResponse.json({ reply });
  } catch (err: any) {
    console.error('AI route error:', err);
    return NextResponse.json(
      { error: err.message || 'Unexpected error in AI route.' },
      { status: 500 }
    );
  }
}
