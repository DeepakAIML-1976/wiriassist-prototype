'use client';
import React, { useEffect, useState } from 'react';
import { Box, Checkbox, FormControlLabel, Button, TextField } from '@mui/material';
import { supabase } from '@/lib/supabaseClient';

export default function ContractorsSelector({ projectId }: { projectId: number }) {
  const [contractors, setContractors] = useState<any[]>([]);
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async ()=>{
      const { data } = await supabase.from('contractors').select('*').eq('verified', true).order('created_at', { ascending: false });
      setContractors(data || []);
    })();
  }, []);

  function toggle(id:number) {
    setSelected(prev => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleShare(shareOptions?: { allowDownload?: boolean, expiresInMinutes?: number }) {
    const phones = contractors.filter(c => selected[c.id]).map(c => c.phone);
    if (!phones.length) return alert('Select at least one contractor');
    setLoading(true);
    try {
      const res = await fetch('/api/contractors/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          contractorPhones: phones,
          createdBy: (await supabase.auth.getUser()).data?.user?.id,
          allowDownload: shareOptions?.allowDownload ?? true,
          expiresInMinutes: shareOptions?.expiresInMinutes ?? 60*24
        })
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Share failed');
      alert('Project shared via WhatsApp. Link: ' + j.shareUrl);
    } catch (err:any) {
      alert(err.message || 'Share failed');
    } finally { setLoading(false); }
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {contractors.map(c => (
          <FormControlLabel
            key={c.id}
            control={<Checkbox checked={!!selected[c.id]} onChange={()=>toggle(c.id)} />}
            label={`${c.full_name} — ${c.business_name || ''} — ${c.city || ''}`}
          />
        ))}
      </Box>
      <Box sx={{ mt: 2 }}>
        <Button variant="contained" onClick={()=>handleShare({ allowDownload: true, expiresInMinutes: 24*60 })} disabled={loading}>
          Share Project with selected contractors
        </Button>
      </Box>
    </Box>
  );
}
