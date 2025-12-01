// app/api/contractors/register/route.ts
export const runtime = 'edge';

import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Supabase client
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Twilio Verify config
const TW_ACCOUNT = process.env.TWILIO_ACCOUNT_SID;
const TW_AUTH = process.env.TWILIO_AUTH_TOKEN;
const TW_VERIFY_SID = process.env.TWILIO_VERIFY_SERVICE_SID; // VAxxxx

// Helper: basic auth header
function basicAuthHeader(accountSid: string, authToken: string) {
    return 'Basic ' + btoa(`${accountSid}:${authToken}`);
}

// POST handler — register contractor & send SMS OTP via Twilio Verify
export async function POST(req: NextRequest) {
    // runtime env validation
    if (!TW_ACCOUNT || !TW_AUTH || !TW_VERIFY_SID) {
        console.error('Missing Twilio environment variables', {
            TW_ACCOUNT_PRESENT: !!TW_ACCOUNT,
            TW_AUTH_PRESENT: !!TW_AUTH,
            TW_VERIFY_SID_PRESENT: !!TW_VERIFY_SID,
        });
        return new Response(JSON.stringify({ error: 'Twilio configuration missing on server' }), { status: 500 });
    }

    try {
        const body = await req.json();
        const {
            full_name,
            business_name,
            phone,
            email,
            address,
            city,
            state,
            pincode,
            experience_years,
            specialization,
            portfolio_url
        } = body;

        if (!full_name || !phone) {
            return new Response(JSON.stringify({ error: 'full_name and phone are required' }), { status: 400 });
        }

        // Normalize phone (strip spaces and punctuation)
        const phoneNorm = String(phone).replace(/[^\d+]/g, '');

        // Normalize specialization to TEXT[] column
        let specializationArray: string[] | null = null;
        if (specialization !== undefined && specialization !== null) {
            if (Array.isArray(specialization)) {
                specializationArray = specialization.map((s: any) => String(s).trim()).filter(Boolean);
            } else {
                const s = String(specialization).trim();
                if (s.includes(',')) specializationArray = s.split(',').map((t) => t.trim()).filter(Boolean);
                else if (s.length > 0) specializationArray = [s];
            }
        }

        // 1) Insert contractor (unverified)
        const { data: contractor, error: insertErr } = await supabase
            .from('contractors')
            .insert([{
                full_name,
                business_name,
                phone: phoneNorm,
                email,
                address,
                city,
                state,
                pincode,
                experience_years,
                specialization: specializationArray,
                portfolio_url,
                verified: false
            }])
            .select('*')
            .single();

        if (insertErr || !contractor) {
            console.error('Supabase insert contractor error', insertErr);
            return new Response(JSON.stringify({ error: insertErr?.message || 'DB insert error' }), { status: 500 });
        }

        // 2) Send SMS OTP using Twilio Verify
        const verifyUrl = `https://verify.twilio.com/v2/Services/${encodeURIComponent(TW_VERIFY_SID)}/Verifications`;
        const form = new URLSearchParams();
        form.append('To', phoneNorm);      // If Twilio expects E.164, pass '+91...'
        form.append('Channel', 'sms');     // use SMS channel

        const resp = await fetch(verifyUrl, {
            method: 'POST',
            headers: {
                Authorization: basicAuthHeader(TW_ACCOUNT, TW_AUTH),
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: form.toString()
        });

        const text = await resp.text();
        let twData: any = null;
        try { twData = text ? JSON.parse(text) : null; } catch { twData = { raw: text }; }

        if (!resp.ok) {
            console.error('Twilio Verify send error', resp.status, twData);
            return new Response(JSON.stringify({ error: 'OTP send failed', details: twData }), { status: 500 });
        }

        // 3) Log notification (best-effort)
        try {
            await supabase.from('contractor_notifications').insert([{
                contractor_id: contractor.id,
                type: 'otp',
                provider_message_id: twData?.sid || null,
                payload: { channel: 'sms', response: twData }
            }]);
        } catch (logErr) {
            console.warn('Failed to write contractor_notifications', logErr);
        }

        return new Response(JSON.stringify({ success: true, contractorId: contractor.id }), { status: 200 });
    } catch (err: any) {
        console.error('Register route error', err);
        return new Response(JSON.stringify({ error: err?.message || String(err) }), { status: 500 });
    }
}
