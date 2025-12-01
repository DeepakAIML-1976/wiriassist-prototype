import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export async function POST(req: NextRequest) {
    const { contractorId, projectId, rating, review, raterUserId } = await req.json();
    if (!contractorId || !rating) return new Response(JSON.stringify({ error: 'Missing' }), { status: 400 });

    const { error } = await supabase.from('contractor_ratings').insert([{
        contractor_id: contractorId,
        project_id: projectId || null,
        rating,
        review: review || null,
        rater_user_id: raterUserId || null
    }]);

    if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    return new Response(JSON.stringify({ success: true }));
}
