// app/api/projects/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabaseClient';

// GET /api/projects
export async function GET() {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('GET /api/projects error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ projects: data ?? [] });
}

// POST /api/projects
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, type } = body as { name?: string; type?: string };

    if (!name || !type) {
      return NextResponse.json(
        { error: 'Missing name or type' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('projects')
      .insert({
        name,
        type,
        city: 'Mumbai',
        country: 'IN',
        standard: 'IN-IS732',
      })
      .select('*')
      .single();

    if (error) {
      console.error('POST /api/projects error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ project: data }, { status: 201 });
  } catch (err: any) {
    console.error('POST /api/projects unexpected error:', err);
    return NextResponse.json(
      { error: 'Unexpected error creating project' },
      { status: 500 }
    );
  }
}
