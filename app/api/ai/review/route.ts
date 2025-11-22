// app/api/ai/review/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { buildLayoutReviewPrompt, type LayoutReviewPayload } from '@/lib/layout-review';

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

        const payload: LayoutReviewPayload = {
            project: body.project || null,
            rooms: body.rooms || [],
            layouts: body.layouts || {},
            designResult: body.designResult || null,
            complianceReport: body.complianceReport,
            location: body.location || undefined,
        };

        const prompt = buildLayoutReviewPrompt(payload);

        const response = await fetch(OPENAI_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: OPENAI_MODEL,
                messages: [
                    {
                        role: 'system',
                        content:
                            'You are a senior electrical design engineer reviewing wiring layouts for Indian residential and small commercial spaces.',
                    },
                    {
                        role: 'user',
                        content: prompt,
                    },
                ],
                temperature: 0.4,
            }),
        });

        if (!response.ok) {
            const text = await response.text();
            console.error('OpenAI error (layout review):', text);
            return NextResponse.json(
                { error: 'OpenAI API call failed', details: text },
                { status: 500 }
            );
        }

        const data = await response.json();
        const content =
            data?.choices?.[0]?.message?.content ||
            'No layout review suggestions were generated.';

        return NextResponse.json({ suggestions: content });
    } catch (err: any) {
        console.error('Error in /api/ai/review:', err);
        return NextResponse.json(
            { error: err?.message || 'Unexpected server error in layout review.' },
            { status: 500 }
        );
    }
}
