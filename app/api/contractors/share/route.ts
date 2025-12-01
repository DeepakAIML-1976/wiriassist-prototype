// app/api/contractors/share/route.ts
export const runtime = 'edge';

import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const TW_ACCOUNT = process.env.TWILIO_ACCOUNT_SID!;
const TW_AUTH = process.env.TWILIO_AUTH_TOKEN!;
const TW_WHATSAPP_FROM = process.env.TWILIO_WHATSAPP_FROM!;
const APP_BASE_URL = process.env.APP_BASE_URL!;
const SHARE_SECRET = process.env.SHARE_TOKEN_SECRET || '';

const encoder = new TextEncoder();
async function sha256Hex(input: string) {
    const data = encoder.encode(input);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function basicAuthHeader(accountSid: string, authToken: string) {
    return 'Basic ' + btoa(`${accountSid}:${authToken}`);
}

function randomToken() {
    // Use builtin randomUUID if available
    try {
        return crypto.randomUUID();
    } catch {
        return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    }
}

export async function POST(req: NextRequest) {
    try {
        const { projectId, contractorPhones = [], createdBy, allowDownload = true, expiresInMinutes = 24 * 60 } = await req.json();

        if (!projectId || !Array.isArray(contractorPhones) || contractorPhones.length === 0) {
            return new Response(JSON.stringify({ error: 'Missing params' }), { status: 400 });
        }

        // token generation & hash
        const token = randomToken() + '-' + crypto.getRandomValues(new Uint8Array(6)).reduce((s, b) => s + b.toString(16).padStart(2, '0'), '');
        const tokenHash = await sha256Hex(`${token}:${SHARE_SECRET}`);
        const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000).toISOString();

        // IMPORTANT: keep project_id type matching your projects table (UUID). If projects.id is UUID, ensure projectId is UUID.
        const { data: shareRow, error: shareErr } = await supabase.from('project_shares').insert([{
            project_id: projectId,
            token,
            token_hash: tokenHash,
            expires_at: expiresAt,
            created_by: createdBy || null,
            allowed_contractor_phones: contractorPhones,
            allow_download: allowDownload
        }]).select('*').single();

        if (shareErr) {
            console.error('Failed create share', shareErr);
            return new Response(JSON.stringify({ error: 'Failed to create share' }), { status: 500 });
        }

        const shareUrl = `${APP_BASE_URL}/share/${encodeURIComponent(token)}`;

        // fetch project summary
        const { data: project } = await supabase.from('projects').select('id,name').eq('id', projectId).single();

        // send WhatsApp messages to contractors
        const twUrl = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(TW_ACCOUNT)}/Messages.json`;

        for (const phone of contractorPhones) {
            const phoneNorm = phone.replace(/[^\d+]/g, '');
            const toNumber = `whatsapp:${phoneNorm}`;
            const body = `You have been invited to view a project: ${project?.name || 'A client project'}\nView: ${shareUrl}\n(Valid until ${new Date(expiresAt).toLocaleString()})`;

            const form = new URLSearchParams();
            form.append('From', TW_WHATSAPP_FROM);
            form.append('To', toNumber);
            form.append('Body', body);

            try {
                const res = await fetch(twUrl, {
                    method: 'POST',
                    headers: {
                        Authorization: basicAuthHeader(TW_ACCOUNT, TW_AUTH),
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    body: form.toString()
                });

                const text = await res.text();
                if (!res.ok) {
                    console.error('Twilio send error', res.status, text);
                } else {
                    // try parse json
                    let j;
                    try { j = JSON.parse(text); } catch { j = null; }
                    await supabase.from('contractor_notifications').insert([{
                        contractor_id: null,
                        type: 'project_share',
                        provider_message_id: j?.sid || null,
                        payload: { phone, body, projectId, shareId: shareRow.id }
                    }]);
                }
            } catch (err) {
                console.error('Twilio fetch error', err);
            }
        }

        return new Response(JSON.stringify({ success: true, shareUrl }), { status: 200 });

    } catch (err: any) {
        console.error('Share route error', err);
        return new Response(JSON.stringify({ error: err.message || String(err) }), { status: 500 });
    }
}
