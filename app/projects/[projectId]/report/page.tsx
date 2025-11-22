// app/projects/[projectId]/report/page.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
    Box,
    Button,
    Card,
    CardContent,
    Divider,
    TextField,
    Typography,
} from '@mui/material';
import { supabase } from '@/lib/supabaseClient';
import {
    generateDesign,
    type RoomRecord,
    type DesignResult,
} from '@/lib/design-engine';

type Project = {
    id: string;
    name: string;
    type: string;
    city: string;
    country: string;
    standard: string;
    created_at: string;
};

type Room = {
    id: string;
    name: string;
    usage: 'living' | 'sleeping' | 'office' | 'wet' | 'other';
    lighting_pref: 'standard' | 'bright' | 'cozy';
    length_m: number;
    width_m: number;
};

type RoomElementRow = {
    id: string;
    room_id: string;
    type: string;
    x: number;
    y: number;
    meta: any;
};

export default function ProjectReportPage() {
    const params = useParams();
    const router = useRouter();

    const projectId = useMemo(() => {
        if (!params) return undefined;
        // @ts-ignore
        if (params.projectId) return params.projectId as string;
        const values = Object.values(params);
        if (values.length > 0) return values[0] as string;
        return undefined;
    }, [params]);

    const [project, setProject] = useState<Project | null>(null);
    const [rooms, setRooms] = useState<Room[]>([]);
    const [elementsByRoom, setElementsByRoom] = useState<
        Record<string, RoomElementRow[]>
    >({});
    const [design, setDesign] = useState<DesignResult | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // AI Q&A state for this report
    const [reportAiQuestion, setReportAiQuestion] = useState('');
    const [reportAiAnswer, setReportAiAnswer] = useState('');
    const [reportAiLoading, setReportAiLoading] = useState(false);
    const [reportAiError, setReportAiError] = useState<string | null>(null);

    const loadData = async () => {
        if (!projectId) {
            setError('Project ID not found in URL.');
            return;
        }

        try {
            setLoading(true);
            setError(null);

            // 1) Project
            const { data: projectData, error: projectError } = await supabase
                .from('projects')
                .select('*')
                .eq('id', projectId)
                .single();

            if (projectError) {
                throw new Error(projectError.message || 'Failed to load project');
            }

            setProject(projectData as Project);

            // 2) Rooms
            const { data: roomsData, error: roomsError } = await supabase
                .from('rooms')
                .select('*')
                .eq('project_id', projectId)
                .order('created_at', { ascending: true });

            if (roomsError) {
                throw new Error(roomsError.message || 'Failed to load rooms');
            }

            const typedRooms = (roomsData || []) as Room[];
            setRooms(typedRooms);

            // 3) Room elements for layout summary
            const roomIds = typedRooms.map((r) => r.id);
            if (roomIds.length > 0) {
                const { data: elData, error: elError } = await supabase
                    .from('room_elements')
                    .select('*')
                    .in('room_id', roomIds);

                if (elError) {
                    throw new Error(elError.message || 'Failed to load room elements');
                }

                const grouped: Record<string, RoomElementRow[]> = {};
                (elData || []).forEach((row) => {
                    const rId = (row as RoomElementRow).room_id;
                    if (!grouped[rId]) grouped[rId] = [];
                    grouped[rId].push(row as RoomElementRow);
                });
                setElementsByRoom(grouped);
            } else {
                setElementsByRoom({});
            }

            // 4) Design engine
            const roomRecords: RoomRecord[] = typedRooms.map((r) => ({
                id: r.id,
                name: r.name,
                usage: r.usage,
                lighting_pref: r.lighting_pref,
                length_m: Number(r.length_m),
                width_m: Number(r.width_m),
            }));

            const result = generateDesign(roomRecords);
            setDesign(result);
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to load report data');
            setProject(null);
            setRooms([]);
            setElementsByRoom({});
            setDesign(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!projectId) return;
        void loadData();
    }, [projectId]);

    const handlePrint = () => {
        if (typeof window !== 'undefined') {
            window.print();
        }
    };

    const formatProjectType = (type: string) => {
        if (type === 'res_2bhk') return 'Residential – 2BHK';
        if (type === 'res_3bhk') return 'Residential – 3BHK';
        if (type === 'small_office') return 'Small Office';
        if (type === 'warehouse') return 'Warehouse';
        return type;
    };

    // ---- AI handler for this report ----
    const handleReportAiAsk = async () => {
        if (!reportAiQuestion.trim()) return;

        if (!project || !design) {
            setReportAiError('Report data is not ready yet. Try again after it loads.');
            return;
        }

        setReportAiError(null);
        setReportAiAnswer('');
        setReportAiLoading(true);

        try {
            const res = await fetch('/api/ai/report-qa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project,
                    rooms,
                    designResult: design,
                    elementsByRoom,
                    question: reportAiQuestion.trim(),
                }),
            });

            if (!res.ok) {
                const text = await res.text();
                console.error('Report AI error:', res.status, text);
                throw new Error('AI request failed for this report.');
            }

            const data = await res.json();
            setReportAiAnswer(data.reply || 'No answer generated.');
        } catch (err: any) {
            console.error(err);
            setReportAiError(err.message || 'Failed to get AI answer.');
        } finally {
            setReportAiLoading(false);
        }
    };

    return (
        <Box
            sx={{
                maxWidth: 900,
                mx: 'auto',
                my: 4,
                px: 2,
            }}
        >
            {/* Toolbar (not printed) */}
            <Box
                sx={{
                    displayPrint: 'none',
                    display: 'flex',
                    justifyContent: 'space-between',
                    mb: 2,
                }}
            >
                <Button
                    variant="text"
                    onClick={() => router.push(`/projects/${projectId}/design`)}
                    sx={{ textTransform: 'none' }}
                >
                    ← Back to design
                </Button>
                <Button
                    variant="contained"
                    onClick={handlePrint}
                    sx={{ textTransform: 'none', borderRadius: 2 }}
                >
                    Print / Save as PDF
                </Button>
            </Box>

            <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
                <CardContent sx={{ p: 3 }}>
                    {/* Header */}
                    <Box sx={{ mb: 2 }}>
                        <Typography
                            variant="h5"
                            sx={{ fontWeight: 700, textAlign: 'center' }}
                        >
                            Electrical Layout & Load Summary Report
                        </Typography>
                        <Typography
                            variant="body2"
                            sx={{ textAlign: 'center', color: 'text.secondary', mt: 0.5 }}
                        >
                            Prototype – based on Indian residential/office practice (Mumbai).
                        </Typography>
                    </Box>

                    <Divider sx={{ my: 2 }} />

                    {/* Project Information */}
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                            Project Information
                        </Typography>
                        {loading && !project && (
                            <Typography variant="body2" color="text.secondary">
                                Loading project details…
                            </Typography>
                        )}
                        {error && !project && (
                            <Typography variant="body2" color="error">
                                {error}
                            </Typography>
                        )}
                        {project && (
                            <Box sx={{ fontSize: '0.9rem' }}>
                                <Typography>Project Name: {project.name}</Typography>
                                <Typography>
                                    Type: {formatProjectType(project.type)}
                                </Typography>
                                <Typography>
                                    Location: {project.city}, {project.country}
                                </Typography>
                                <Typography>Standard: {project.standard}</Typography>
                            </Box>
                        )}
                    </Box>

                    {/* Rooms Table */}
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                            Rooms & Usage
                        </Typography>
                        {rooms.length === 0 ? (
                            <Typography variant="body2" color="text.secondary">
                                No rooms defined for this project.
                            </Typography>
                        ) : (
                            <Box
                                component="table"
                                sx={{ width: '100%', borderSpacing: 0, fontSize: '0.85rem' }}
                            >
                                <Box component="thead" sx={{ backgroundColor: '#f3f4f6' }}>
                                    <Box component="tr">
                                        <Box component="th" align="left" sx={{ p: 0.5 }}>
                                            Room
                                        </Box>
                                        <Box component="th" align="left" sx={{ p: 0.5 }}>
                                            Usage
                                        </Box>
                                        <Box component="th" align="left" sx={{ p: 0.5 }}>
                                            Lighting Pref
                                        </Box>
                                        <Box component="th" align="left" sx={{ p: 0.5 }}>
                                            Size (m)
                                        </Box>
                                        <Box component="th" align="left" sx={{ p: 0.5 }}>
                                            Area (m²)
                                        </Box>
                                    </Box>
                                </Box>
                                <Box component="tbody">
                                    {rooms.map((r, idx) => (
                                        <Box
                                            component="tr"
                                            key={r.id}
                                            sx={{
                                                backgroundColor:
                                                    idx % 2 === 0 ? 'transparent' : '#f9fafb',
                                            }}
                                        >
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {r.name}
                                            </Box>
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {r.usage}
                                            </Box>
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {r.lighting_pref}
                                            </Box>
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {Number(r.length_m).toFixed(1)} ×{' '}
                                                {Number(r.width_m).toFixed(1)}
                                            </Box>
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {(Number(r.length_m) * Number(r.width_m)).toFixed(1)}
                                            </Box>
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        )}
                    </Box>

                    {/* Design Summary */}
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                            Design Summary
                        </Typography>
                        {design ? (
                            <>
                                <Typography variant="body2">
                                    Total lighting load:{' '}
                                    <strong>{design.totalLightingLoadW} W</strong> · Total socket
                                    & appliance load:{' '}
                                    <strong>{design.totalSocketLoadW} W</strong>
                                </Typography>
                                {design.circuits && design.circuits.length > 0 && (
                                    <Box
                                        component="table"
                                        sx={{
                                            width: '100%',
                                            borderSpacing: 0,
                                            fontSize: '0.85rem',
                                            mt: 1,
                                        }}
                                    >
                                        <Box component="thead" sx={{ backgroundColor: '#f3f4f6' }}>
                                            <Box component="tr">
                                                <Box component="th" sx={{ p: 0.5 }} align="left">
                                                    Circuit
                                                </Box>
                                                <Box component="th" sx={{ p: 0.5 }} align="left">
                                                    Description
                                                </Box>
                                                <Box component="th" sx={{ p: 0.5 }} align="left">
                                                    Breaker (A)
                                                </Box>
                                                <Box component="th" sx={{ p: 0.5 }} align="left">
                                                    Load (W)
                                                </Box>
                                            </Box>
                                        </Box>
                                        <Box component="tbody">
                                            {design.circuits.map((c) => (
                                                <Box component="tr" key={c.id}>
                                                    <Box component="td" sx={{ p: 0.5 }}>
                                                        {c.id}
                                                    </Box>
                                                    <Box component="td" sx={{ p: 0.5 }}>
                                                        {c.name}
                                                    </Box>
                                                    <Box component="td" sx={{ p: 0.5 }}>
                                                        {c.breaker_A}
                                                    </Box>
                                                    <Box component="td" sx={{ p: 0.5 }}>
                                                        {c.load_W}
                                                    </Box>
                                                </Box>
                                            ))}
                                        </Box>
                                    </Box>
                                )}
                            </>
                        ) : loading ? (
                            <Typography variant="body2" color="text.secondary">
                                Calculating design…
                            </Typography>
                        ) : error ? (
                            <Typography variant="body2" color="error">
                                {error}
                            </Typography>
                        ) : (
                            <Typography variant="body2" color="text.secondary">
                                No design data available.
                            </Typography>
                        )}
                    </Box>

                    {/* Room-wise Fixtures & Loads */}
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                            Room-wise Fixtures & Loads
                        </Typography>
                        {design && design.rooms.length > 0 ? (
                            <Box
                                component="table"
                                sx={{ width: '100%', borderSpacing: 0, fontSize: '0.85rem' }}
                            >
                                <Box component="thead" sx={{ backgroundColor: '#f3f4f6' }}>
                                    <Box component="tr">
                                        <Box component="th" sx={{ p: 0.5 }} align="left">
                                            Room
                                        </Box>
                                        <Box component="th" sx={{ p: 0.5 }} align="left">
                                            Fixtures (12W)
                                        </Box>
                                        <Box component="th" sx={{ p: 0.5 }} align="left">
                                            Sockets
                                        </Box>
                                        <Box component="th" sx={{ p: 0.5 }} align="left">
                                            Lighting Load (W)
                                        </Box>
                                        <Box component="th" sx={{ p: 0.5 }} align="left">
                                            Socket Load (W)
                                        </Box>
                                    </Box>
                                </Box>
                                <Box component="tbody">
                                    {design.rooms.map((r, idx) => (
                                        <Box
                                            component="tr"
                                            key={r.roomId}
                                            sx={{
                                                backgroundColor:
                                                    idx % 2 === 0 ? 'transparent' : '#f9fafb',
                                            }}
                                        >
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {r.roomName}
                                            </Box>
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {r.fixtures}
                                            </Box>
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {r.sockets}
                                            </Box>
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {r.lightingLoadW}
                                            </Box>
                                            <Box component="td" sx={{ p: 0.5 }}>
                                                {r.socketLoadW}
                                            </Box>
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        ) : (
                            <Typography variant="body2" color="text.secondary">
                                No room design details available.
                            </Typography>
                        )}
                    </Box>

                    {/* Layout Summary */}
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                            Layout Summary (per room)
                        </Typography>
                        {rooms.length === 0 ? (
                            <Typography variant="body2" color="text.secondary">
                                No rooms defined.
                            </Typography>
                        ) : (
                            rooms.map((r) => {
                                const elems = elementsByRoom[r.id] || [];
                                if (elems.length === 0) {
                                    return (
                                        <Box key={r.id} sx={{ mb: 0.5, fontSize: '0.85rem' }}>
                                            <strong>{r.name}:</strong> No elements placed in layout
                                            editor.
                                        </Box>
                                    );
                                }

                                const countByType: Record<string, number> = {};
                                elems.forEach((e) => {
                                    countByType[e.type] = (countByType[e.type] || 0) + 1;
                                });

                                const summary = Object.entries(countByType)
                                    .map(([t, count]) => `${count} × ${t}`)
                                    .join(', ');

                                return (
                                    <Box key={r.id} sx={{ mb: 0.5, fontSize: '0.85rem' }}>
                                        <strong>{r.name}:</strong> {summary}
                                    </Box>
                                );
                            })
                        )}
                    </Box>

                    {/* Warnings */}
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                            Warnings & Notes
                        </Typography>
                        {design && design.warnings && design.warnings.length > 0 ? (
                            <Box sx={{ fontSize: '0.85rem' }}>
                                {design.warnings.map((w, idx) => (
                                    <Typography key={idx} variant="body2">
                                        • {w}
                                    </Typography>
                                ))}
                                <Typography
                                    variant="body2"
                                    sx={{ mt: 1, color: 'text.secondary' }}
                                >
                                    This is a prototype safety check. Final design must be
                                    reviewed and stamped by a qualified electrical engineer and
                                    comply with local utility / DISCOM requirements.
                                </Typography>
                            </Box>
                        ) : (
                            <Typography variant="body2" color="text.secondary">
                                No warnings generated by the prototype engine.
                            </Typography>
                        )}
                    </Box>

                    {/* AI Q&A for this report */}
                    <Box
                        sx={{
                            mt: 2,
                            borderRadius: 2,
                            border: '1px solid #e0e0e0',
                            p: 2,
                            backgroundColor: '#fafbff',
                        }}
                    >
                        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                            Ask AI about this report
                        </Typography>
                        <Typography
                            variant="body2"
                            sx={{ color: 'text.secondary', mb: 1 }}
                        >
                            Example questions:
                            <br />• “Explain this design in simple words for my client.”
                            <br />• “Is there any obvious over-design or under-design here?”
                            <br />• “What should an electrician watch out for on-site?”
                        </Typography>

                        <TextField
                            multiline
                            minRows={2}
                            maxRows={4}
                            fullWidth
                            size="small"
                            placeholder={
                                design
                                    ? 'Type your question about this report…'
                                    : 'Report is still loading. Try again after design is available.'
                            }
                            value={reportAiQuestion}
                            onChange={(e) => setReportAiQuestion(e.target.value)}
                            disabled={!design || reportAiLoading}
                        />

                        <Box
                            sx={{
                                mt: 1,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 1,
                                flexWrap: 'wrap',
                            }}
                        >
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                AI uses only the data in this report. Always cross-check with a
                                qualified engineer.
                            </Typography>
                            <Button
                                size="small"
                                variant="contained"
                                onClick={handleReportAiAsk}
                                disabled={
                                    !design ||
                                    reportAiLoading ||
                                    !reportAiQuestion.trim()
                                }
                                sx={{ borderRadius: 2, textTransform: 'none' }}
                            >
                                {reportAiLoading ? 'Thinking…' : 'Ask AI'}
                            </Button>
                        </Box>

                        {reportAiError && (
                            <Typography
                                variant="caption"
                                sx={{ color: 'error.main', mt: 0.5 }}
                            >
                                {reportAiError}
                            </Typography>
                        )}

                        {reportAiAnswer && (
                            <Box
                                sx={{
                                    mt: 1.5,
                                    borderRadius: 1.5,
                                    border: '1px dashed #c4c4c4',
                                    p: 1,
                                    backgroundColor: '#ffffff',
                                }}
                            >
                                <Typography
                                    variant="subtitle2"
                                    sx={{ fontWeight: 600, mb: 0.5 }}
                                >
                                    AI Answer
                                </Typography>
                                <Typography
                                    variant="body2"
                                    sx={{ whiteSpace: 'pre-line', fontSize: '0.9rem' }}
                                >
                                    {reportAiAnswer}
                                </Typography>
                            </Box>
                        )}
                    </Box>
                </CardContent>
            </Card>
        </Box>
    );
}
