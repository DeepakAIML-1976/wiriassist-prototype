// app/api/ai/autolayout/route.ts
import { NextRequest, NextResponse } from 'next/server';
import {
    buildAutoLayoutPrompt,
    type AutoLayoutPayload,
    type AutoLayoutPlan,
} from '@/lib/auto-layout';

const OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_MODEL = 'gpt-4.1-mini';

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

        const payload: AutoLayoutPayload = {
            project: body.project || null,
            rooms: body.rooms || [],
            layouts: body.layouts || {},
            designResult: body.designResult || null,
            complianceReport: body.complianceReport,
            location: body.location || undefined,
        };

        const prompt = buildAutoLayoutPrompt(payload);

        const response = await fetch(OPENAI_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
                messages: [
                    {
                        role: 'system',
                        content:
                            'You are a senior electrical designer creating first-pass auto layouts for Indian residential and small office projects.',
                    },
                    {
                        role: 'user',
                        content: prompt,
                    },
                ],
                temperature: 0.35,
                // If your model supports it, this helps enforce JSON:
                // response_format: { type: 'json_object' },
            }),
        });

        if (!response.ok) {
            const txt = await response.text();
            console.error('OpenAI auto-layout error:', txt);
            return NextResponse.json(
                { error: 'OpenAI API call failed for auto-layout', details: txt },
                { status: 500 }
            );
        }

        const data = await response.json();
        const content: string =
            data?.choices?.[0]?.message?.content ||
            '{"rooms":[],"globalNotes":"No content returned"}';

        let plan: AutoLayoutPlan;
        try {
            plan = JSON.parse(content) as AutoLayoutPlan;
        } catch (parseErr) {
            console.error('Failed to parse auto-layout JSON:', content);
            return NextResponse.json(
                {
                    error:
                        'AI did not return valid JSON for auto-layout. Check model and prompt.',
                    raw: content,
                },
                { status: 500 }
            );
        }

        return NextResponse.json({ plan });
    } catch (err: any) {
        console.error('Error in /api/ai/autolayout:', err);
        return NextResponse.json(
            { error: err?.message || 'Unexpected error in auto-layout API.' },
            { status: 500 }
        );
    }
}
