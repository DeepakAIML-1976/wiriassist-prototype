// app/api/contractors/list/route.ts
export const runtime = 'edge';

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export async function GET() {
    try {
        const { data, error } = await supabase
            .from('contractors')
            .select('id, full_name, business_name, phone, city, specialization, portfolio_url')
            .eq('verified', true)
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Supabase contractors list error', error);
            return new Response(JSON.stringify({ error: error.message }), { status: 500 });
        }

        return new Response(JSON.stringify(data || []), { status: 200 });
    } catch (err: any) {
        console.error('Contractors list route error', err);
        return new Response(JSON.stringify({ error: String(err?.message || err) }), { status: 500 });
    }
}
