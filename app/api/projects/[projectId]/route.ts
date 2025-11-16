import { NextRequest, NextResponse } from 'next/server';

// Match what Next's validator expects:
// context: { params: Promise<{ projectId: string }> }
type RouteContext = {
  params: Promise<{ projectId: string }>;
};

// Stub implementations – not actually used in this prototype

export async function GET(
  _req: NextRequest,
  _ctx: RouteContext
): Promise<NextResponse> {
  return NextResponse.json(
    {
      error:
        'Project detail API is not used in this prototype. The app reads project data directly from Supabase on the client.',
    },
    { status: 501 }
  );
}

export async function PUT(
  _req: NextRequest,
  _ctx: RouteContext
): Promise<NextResponse> {
  return NextResponse.json(
    {
      error:
        'Project update API is not implemented in this prototype. Update projects directly in Supabase or extend this route.',
    },
    { status: 501 }
  );
}

export async function DELETE(
  _req: NextRequest,
  _ctx: RouteContext
): Promise<NextResponse> {
  return NextResponse.json(
    {
      error:
        'Project delete API is not implemented in this prototype. Delete projects directly in Supabase or extend this route.',
    },
    { status: 501 }
  );
}
