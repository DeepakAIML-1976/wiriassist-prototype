import { NextRequest, NextResponse } from 'next/server';

// Match what Next's validator generates:
// context: { params: Promise<{ projectId: string }> }
type RouteContext = {
  params: Promise<{ projectId: string }>;
};

// Simple stub – not actually used by the app
export async function GET(
  _req: NextRequest,
  _ctx: RouteContext
): Promise<NextResponse> {
  return NextResponse.json(
    {
      error:
        'Rooms API not implemented in this prototype. Rooms are read directly from Supabase on the client.',
    },
    { status: 501 }
  );
}

export async function POST(
  _req: NextRequest,
  _ctx: RouteContext
): Promise<NextResponse> {
  return NextResponse.json(
    {
      error:
        'Rooms API not implemented in this prototype. Rooms are written directly to Supabase on the client.',
    },
    { status: 501 }
  );
}
