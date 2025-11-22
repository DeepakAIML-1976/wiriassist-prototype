// app/api/ai/report-qa/route.ts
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
    const { project, rooms, designResult, elementsByRoom, question } = body;

    if (!question || typeof question !== 'string') {
      return NextResponse.json(
        { error: 'Missing question.' },
        { status: 400 }
      );
    }

    const messages = [
      {
        role: 'system' as const,
        content:
          'You are a senior electrical design engineer working on small residential and office projects in India (e.g. Mumbai). You are answering questions about a generated electrical layout report. Give practical, concise answers that an electrician, interior designer, or homeowner can understand.',
      },
      {
        role: 'user' as const,
        content: `
Here is the project report data:

[PROJECT]
${JSON.stringify(project, null, 2)}

[ROOMS]
${JSON.stringify(rooms, null, 2)}

[DESIGN_RESULT]
${JSON.stringify(designResult, null, 2)}

[LAYOUT_ELEMENTS_BY_ROOM]
${JSON.stringify(elementsByRoom, null, 2)}

USER QUESTION:
${question}

Please answer in clear bullet points where helpful. If you need to warn about safety or code issues, call that out clearly.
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
      console.error('OpenAI error (report-qa):', text);
      return NextResponse.json(
        { error: 'OpenAI API call failed', details: text },
        { status: 500 }
      );
    }

    const data = await response.json();
    const content =
      data?.choices?.[0]?.message?.content ||
      'No answer was generated for this question.';

    return NextResponse.json({ reply: content });
  } catch (err: any) {
    console.error('Error in report-qa route:', err);
    return NextResponse.json(
      { error: err?.message || 'Unexpected server error.' },
      { status: 500 }
    );
  }
}
