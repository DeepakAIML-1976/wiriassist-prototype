import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

type RoomElementRow = {
  id: string;
  room_id: string;
  type: string;
  x: number;
  y: number;
  meta: any;
  created_at: string;
};

export async function GET(
  _req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const { roomId } = await context.params;

    if (!roomId) {
      return NextResponse.json(
        { error: 'roomId is required' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('room_elements')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Supabase room_elements GET error:', error);
      return NextResponse.json(
        { error: error.message || 'Failed to load room elements' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      elements: (data || []) as RoomElementRow[],
    });
  } catch (err: any) {
    console.error('room_elements GET handler error:', err);
    return NextResponse.json(
      { error: err.message || 'Unexpected server error' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const { roomId } = await context.params;

    if (!roomId) {
      return NextResponse.json(
        { error: 'roomId is required' },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => null);
    const elements = body?.elements as
      | {
          id?: string;
          type: string;
          x: number;
          y: number;
          meta?: any;
        }[]
      | undefined;

    if (!Array.isArray(elements)) {
      return NextResponse.json(
        { error: 'Invalid payload: expected { elements: [...] }' },
        { status: 400 }
      );
    }

    // Simple strategy: delete existing elements for this room,
    // then insert the new set.
    const { error: delError } = await supabase
      .from('room_elements')
      .delete()
      .eq('room_id', roomId);

    if (delError) {
      console.error('Supabase room_elements DELETE error:', delError);
      return NextResponse.json(
        { error: delError.message || 'Failed to clear existing elements' },
        { status: 500 }
      );
    }

    const rowsToInsert = elements.map((el) => ({
      room_id: roomId,
      type: el.type,
      x: el.x,
      y: el.y,
      meta: el.meta ?? {},
    }));

    const { data: inserted, error: insError } = await supabase
      .from('room_elements')
      .insert(rowsToInsert)
      .select('*');

    if (insError) {
      console.error('Supabase room_elements INSERT error:', insError);
      return NextResponse.json(
        { error: insError.message || 'Failed to save elements' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      elements: inserted as RoomElementRow[],
    });
  } catch (err: any) {
    console.error('room_elements POST handler error:', err);
    return NextResponse.json(
      { error: err.message || 'Unexpected server error' },
      { status: 500 }
    );
  }
}
