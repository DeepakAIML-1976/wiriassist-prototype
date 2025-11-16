// app/api/rooms/[roomId]/elements/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';

type RouteParams = { params: { roomId: string } };

// GET /api/rooms/:roomId/elements
export async function GET(
  _req: NextRequest,
  { params }: RouteParams
): Promise<NextResponse> {
  const { roomId } = params;

  const { data, error } = await supabase
    .from('room_elements')
    .select('*')
    .eq('room_id', roomId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('GET /api/rooms/[roomId]/elements error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ elements: data ?? [] });
}

// POST /api/rooms/:roomId/elements
// Body: { elements: [{ type: 'light' | 'socket' | 'switch', x: number, y: number }] }
export async function POST(
  req: NextRequest,
  { params }: RouteParams
): Promise<NextResponse> {
  try {
    const { roomId } = params;
    const body = await req.json();
    const elements = (body.elements ?? []) as {
      type: string;
      x: number;
      y: number;
    }[];

    // Clear existing layout for this room
    const { error: delError } = await supabase
      .from('room_elements')
      .delete()
      .eq('room_id', roomId);

    if (delError) {
      console.error('DELETE room_elements error:', delError);
      return NextResponse.json(
        { error: delError.message },
        { status: 500 }
      );
    }

    if (elements.length === 0) {
      return NextResponse.json({ elements: [] }, { status: 200 });
    }

    const rows = elements.map((el) => ({
      room_id: roomId,
      type: el.type,
      x: el.x,
      y: el.y,
    }));

    const { data, error } = await supabase
      .from('room_elements')
      .insert(rows)
      .select('*');

    if (error) {
      console.error('INSERT room_elements error:', error);
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ elements: data ?? [] }, { status: 200 });
  } catch (err: any) {
    console.error('POST /api/rooms/[roomId]/elements unexpected error:', err);
    return NextResponse.json(
      { error: 'Unexpected error saving layout' },
      { status: 500 }
    );
  }
}
