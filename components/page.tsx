import { createClient } from '@supabase/supabase-js';
import { notFound } from 'next/navigation';
import React from 'react';

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export default async function SharePage({ params }: { params: { token: string } }) {
    const { token } = params;
    // find share by token (exact match)
    const { data: share } = await supabase.from('project_shares').select('*').eq('token', token).single();
    if (!share) return notFound();

    if (new Date(share.expires_at) < new Date()) return <div>Link expired</div>;

    // fetch project details & report (you will define where layout image is stored)
    const { data: project } = await supabase.from('projects').select('*').eq('id', share.project_id).single();

    // fetch design report stored in your projects or file storage
    // Example: assume design preview url in projects.design_preview_url
    return (
        <main style={{ padding: 24 }}>
            <h1>Shared project: {project?.name}</h1>
            <p>Shared by: {share.created_by}</p>
            <p>Valid until: {new Date(share.expires_at).toLocaleString()}</p>
            <section>
                <h2>Design preview</h2>
                {project?.design_preview_url ? (
                    <img src={project.design_preview_url} alt="Design preview" style={{ maxWidth: '100%' }} />
                ) : (
                    <div>No preview available</div>
                )}
            </section>
            <section>
                <h2>Design report</h2>
                {/* Render report content here — fetch from your storage or generate on the fly */}
                <pre>{JSON.stringify(project?.design_report || {}, null, 2)}</pre>
            </section>
        </main>
    );
}
