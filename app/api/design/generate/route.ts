// app/api/design/generate/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';
import { generateDesign, RoomRecord } from '@/lib/design-engine';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { projectId } = body as { projectId?: string };

    if (!projectId) {
      return NextResponse.json(
        { error: 'projectId is required' },
        { status: 400 }
      );
    }

    const { data: rooms, error } = await supabase
      .from('rooms')
      .select('*')
      .eq('project_id', projectId);

    if (error) {
      console.error('Design generate: rooms fetch error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const roomRecords: RoomRecord[] = (rooms ?? []).map((r: any) => ({
      id: r.id,
      name: r.name,
      usage: r.usage,
      lighting_pref: r.lighting_pref,
      length_m: Number(r.length_m),
      width_m: Number(r.width_m),
    }));

    const design = generateDesign(roomRecords);

    return NextResponse.json({ design }, { status: 200 });
  } catch (err: any) {
    console.error('Design generate unexpected error:', err);
    return NextResponse.json(
      { error: 'Unexpected error generating design' },
      { status: 500 }
    );
  }
}
