// app/api/contractors/verify-otp/route.ts
export const runtime = 'edge';

import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

const TW_ACCOUNT = process.env.TWILIO_ACCOUNT_SID;
const TW_AUTH = process.env.TWILIO_AUTH_TOKEN;
const TW_VERIFY_SID = process.env.TWILIO_VERIFY_SERVICE_SID;

function basicAuthHeader(accountSid: string, authToken: string) {
    return 'Basic ' + btoa(`${accountSid}:${authToken}`);
}

export async function POST(req: NextRequest) {
    if (!TW_ACCOUNT || !TW_AUTH || !TW_VERIFY_SID) {
        console.error('Missing Twilio env', { TW_ACCOUNT_PRESENT: !!TW_ACCOUNT, TW_AUTH_PRESENT: !!TW_AUTH, TW_VERIFY_SID_PRESENT: !!TW_VERIFY_SID });
        return new Response(JSON.stringify({ error: 'Twilio configuration missing on server' }), { status: 500 });
    }

    try {
        const { contractorId, phone, code } = await req.json();
        if (!contractorId || !phone || !code) {
            return new Response(JSON.stringify({ error: 'Missing contractorId, phone or code' }), { status: 400 });
        }

        // Normalize phone
        const phoneNorm = String(phone).replace(/[^\d+]/g, '');

        const verifyCheckUrl = `https://verify.twilio.com/v2/Services/${encodeURIComponent(TW_VERIFY_SID)}/VerificationCheck`;
        const form = new URLSearchParams();
        form.append('To', phoneNorm);
        form.append('Code', String(code));

        const res = await fetch(verifyCheckUrl, {
            method: 'POST',
            headers: {
                Authorization: basicAuthHeader(TW_ACCOUNT, TW_AUTH),
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: form.toString()
        });

        const text = await res.text();
        let data: any = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }

        if (!res.ok) {
            console.error('Twilio Verify check error', res.status, data);
            return new Response(JSON.stringify({ error: 'OTP verify failed', details: data }), { status: 400 });
        }

        if (data.status !== 'approved') {
            return new Response(JSON.stringify({ error: 'Invalid OTP', details: data }), { status: 400 });
        }

        // Mark contractor as verified
        await supabase.from('contractors').update({ verified: true }).eq('id', contractorId);

        // Log event optionally
        await supabase.from('contractor_notifications').insert([{
            contractor_id: contractorId,
            type: 'otp_verified',
            provider_message_id: data?.sid || null,
            payload: data
        }]);

        return new Response(JSON.stringify({ success: true, status: data.status }), { status: 200 });
    } catch (err: any) {
        console.error('Verify route error', err);
        return new Response(JSON.stringify({ error: err?.message || String(err) }), { status: 500 });
    }
}
