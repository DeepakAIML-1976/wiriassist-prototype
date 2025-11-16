import { NextRequest, NextResponse } from 'next/server';

// Match what Next's validator expects:
// context: { params: Promise<{ projectId: string }> }
type RouteContext = {
  params: Promise<{ projectId: string }>;
};

// Stub implementations – this endpoint is NOT used by the UI.
// The design page lives at /projects/[projectId]/design.

export async function GET(
  _req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const { projectId } = await context.params;

  return NextResponse.json(
    {
      error:
        'GET /projects/[projectId] is not implemented in this prototype. Use /projects/[projectId]/design in the UI.',
      projectId,
    },
    { status: 501 }
  );
}

export async function PUT(
  _req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const { projectId } = await context.params;

  return NextResponse.json(
    {
      error:
        'PUT /projects/[projectId] is not implemented in this prototype. Update projects directly in Supabase or extend this route.',
      projectId,
    },
    { status: 501 }
  );
}

export async function DELETE(
  _req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const { projectId } = await context.params;

  return NextResponse.json(
    {
      error:
        'DELETE /projects/[projectId] is not implemented in this prototype. Delete projects directly in Supabase or extend this route.',
      projectId,
    },
    { status: 501 }
  );
}
