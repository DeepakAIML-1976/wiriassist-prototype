// app/projects/[projectId]/design/page.tsx
'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
const ContractorsSelector = dynamic(() => import('@/components/ContractorsSelector'), { ssr: false });
import {
    Box,
    Button,
    Card,
    CardContent,
    MenuItem,
    Select,
    Tabs,
    Tab,
    TextField,
    Typography,
} from '@mui/material';
import RoomLayoutEditor, {
    type RoomElement as EditorRoomElement,
} from '@/components/RoomLayoutEditor';
import RoomWiringPreview from '@/components/RoomWiringPreview';
import { supabase } from '@/lib/supabaseClient';
import {
    generateDesign,
    type RoomRecord,
    type DesignResult,
} from '@/lib/design-engine';
import {
    evaluateCompliance,
    type RoomInput,
    type RoomElement as CE_RoomElement,
    type DesignResult as CE_DesignResult,
} from '@/lib/complianceEngine';

// ---------------- Types ----------------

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

type RoomFormState = {
    name: string;
    usage: Room['usage'];
    lighting_pref: Room['lighting_pref'];
    length_m: string;
    width_m: string;
};

type BomRow = {
    category: string;
    item: string;
    qty: number;
    unit: string;
    notes?: string;
};

type PricedBomRow = BomRow & {
    unitPrice?: number;
    lineTotal?: number;
};

type AiMessage = {
    role: 'user' | 'assistant';
    text: string;
};

// ---------------- Helpers ----------------

const PRICE_LIST: Record<string, number> = {
    'LED light points': 250,
    'Ceiling fan points': 1800,
    'General 5/6A socket points': 350,
    'AC points': 2200,
    'Geyser points': 1800,
    'Heavy appliance points': 1500,
    'Switch points': 200,
    'Distribution board (DB)': 4500,
    'Copper cable 1.5 sqmm': 45,
    'Copper cable 2.5 sqmm': 65,
    'Copper cable 4 sqmm': 95,
    'Copper cable 6 sqmm or larger': 130,
};

const wireSizeForBreaker = (A: number | undefined | null): string => {
    if (!A || A <= 0) return '-';
    if (A <= 10) return '1.5 sqmm';
    if (A <= 20) return '2.5 sqmm';
    if (A <= 32) return '4 sqmm';
    return '6 sqmm or larger';
};

const circuitTypeLabel = (id: string, name?: string): string => {
    const n = (name || id || '').toUpperCase();
    if (n.startsWith('L')) return 'Lighting';
    if (n.startsWith('K')) return 'Kitchen Power';
    if (n.startsWith('W')) return 'Wet / Heavy Loads';
    if (n.startsWith('AC')) return 'AC / HVAC';
    if (n.startsWith('P')) return 'General Power';
    return 'Circuit';
};

// ======================================================

export default function ProjectDesignPage() {
    const params = useParams();
    const router = useRouter();

    const projectId = useMemo(() => {
        if (!params) return undefined;
        // Most likely case: [projectId]
        // @ts-ignore
        if (params.projectId) return params.projectId as string;
        const values = Object.values(params);
        return values.length > 0 ? (values[0] as string) : undefined;
    }, [params]);

    const [project, setProject] = useState<Project | null>(null);
    const [rooms, setRooms] = useState<Room[]>([]);
    const [loading, setLoading] = useState(false);
    const [savingRoom, setSavingRoom] = useState(false);
    const [designResult, setDesignResult] = useState<DesignResult | null>(null);
    const [designLoading, setDesignLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Layouts (grid elements) in memory, synced to Supabase
    const [layoutsState, setLayoutsState] = useState<
        Record<string, CE_RoomElement[]>
    >({});
    const [savingLayout, setSavingLayout] = useState(false);
    const [layoutSaveMessage, setLayoutSaveMessage] = useState<string | null>(null);

    // Tabs:
    // 0 = Design Summary
    // 1 = Circuits
    // 2 = BOM
    // 3 = Compliance
    // 4 = Layout (editor + save)
    // 5 = Wiring (preview only)
    // 6 = Pricing / Cost
    // 7 = AI Suggestions
    const [tabIndex, setTabIndex] = useState(0);

    const [roomForm, setRoomForm] = useState<RoomFormState>({
        name: '',
        usage: 'living',
        lighting_pref: 'standard',
        length_m: '',
        width_m: '',
    });

    // Design Copilot AI
    const [aiMessages, setAiMessages] = useState<AiMessage[]>([]);
    const [aiInput, setAiInput] = useState('');
    const [aiLoading, setAiLoading] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);

    // Client summary
    const [clientSummaryOpen, setClientSummaryOpen] = useState(false);
    const [clientSummaryText, setClientSummaryText] = useState('');
    const [clientSummaryLoading, setClientSummaryLoading] = useState(false);
    const [clientSummaryError, setClientSummaryError] = useState<string | null>(
        null
    );

    // Rule explainer
    const [ruleExplainLoading, setRuleExplainLoading] = useState(false);
    const [ruleExplainText, setRuleExplainText] = useState('');
    const [ruleExplainError, setRuleExplainError] = useState<string | null>(null);
    const [ruleExplainForId, setRuleExplainForId] = useState<string | null>(null);

    // AI optimisation
    const [optLoading, setOptLoading] = useState(false);
    const [optText, setOptText] = useState('');
    const [optError, setOptError] = useState<string | null>(null);

    // AI layout review (layout-aware, AI Suggestions tab)
    const [layoutAiLoading, setLayoutAiLoading] = useState(false);
    const [layoutAiText, setLayoutAiText] = useState('');
    const [layoutAiError, setLayoutAiError] = useState<string | null>(null);

    // ---------- Manufacturer-based pricing state ----------

    const [manufacturers, setManufacturers] = useState<
        { id: string; name: string }[]
    >([]);
    const [selectedManufacturerId, setSelectedManufacturerId] = useState<
        string | ''
    >('');
    const [priceMap, setPriceMap] = useState<Record<string, number>>({});
    const [pricingLoading, setPricingLoading] = useState(false);
    const [pricingError, setPricingError] = useState<string | null>(null);

    // ------------- Load layouts from Supabase -------------

    const loadLayoutsForRooms = async (roomsList: Room[]) => {
        if (!roomsList || roomsList.length === 0) {
            setLayoutsState({});
            return;
        }

        try {
            const roomIds = roomsList.map((r) => r.id);
            const { data, error } = await supabase
                .from('room_elements')
                .select('*')
                .in('room_id', roomIds);

            if (error) {
                console.warn('Supabase room_elements fetch error:', error);
                return;
            }

            const grouped: Record<string, CE_RoomElement[]> = {};
            (data || []).forEach((row: any) => {
                const roomId = row.room_id as string;
                if (!grouped[roomId]) grouped[roomId] = [];
                grouped[roomId].push({
                    type: row.type,
                    x: row.x,
                    y: row.y,
                    meta: row.meta || undefined,
                } as CE_RoomElement);
            });

            setLayoutsState(grouped);
        } catch (err) {
            console.error('Unexpected error loading layouts:', err);
        }
    };

    // ------------- Load project + rooms -------------

    const loadData = async () => {
        if (!projectId) {
            setError('Project ID not found in URL.');
            return;
        }

        try {
            setLoading(true);
            setError(null);

            const { data: projectData, error: projectError } = await supabase
                .from('projects')
                .select('*')
                .eq('id', projectId)
                .single();

            if (projectError) {
                const msg =
                    (projectError as any)?.message || 'Failed to load project';
                console.warn('Supabase project fetch error:', projectError);
                setError(msg);
                setProject(null);
            } else {
                setProject(projectData as Project);
            }

            const { data: roomsData, error: roomsError } = await supabase
                .from('rooms')
                .select('*')
                .eq('project_id', projectId)
                .order('created_at', { ascending: true });

            if (roomsError) {
                const msg = (roomsError as any)?.message || 'Failed to load rooms';
                console.warn('Supabase rooms fetch error:', roomsError);
                setError((prev) => prev || msg);
            } else {
                const loadedRooms = (roomsData || []) as Room[];
                setRooms(loadedRooms);
                await loadLayoutsForRooms(loadedRooms);
            }
        } catch (err: any) {
            console.error('Unexpected error loading project:', err);
            setError(err.message || 'Unexpected error loading project');
            setProject(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!projectId) return;
        void loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId]);

    // ---------- Load manufacturers from material_price_lists ----------

    useEffect(() => {
        const loadManufacturers = async () => {
            try {
                setPricingError(null);

                // We derive the manufacturer list from material_price_lists
                const { data, error } = await supabase
                    .from('material_price_lists')
                    .select('manufacturer')
                    .order('manufacturer', { ascending: true });

                if (error) {
                    console.warn('Error loading manufacturers:', error);
                    setPricingError(
                        (error as any)?.message ||
                        'Failed to load manufacturers list'
                    );
                    return;
                }

                const names = Array.from(
                    new Set(
                        (data || [])
                            .map((row: any) => row.manufacturer as string | null)
                            .filter((v): v is string => !!v)
                    )
                );

                const list = names.map((name) => ({
                    id: name,
                    name,
                }));

                setManufacturers(list);

                if (!selectedManufacturerId) {
                    setSelectedManufacturerId('');
                }
            } catch (err: any) {
                console.error(err);
                setPricingError(
                    err.message || 'Unexpected error loading manufacturers'
                );
            }
        };

        void loadManufacturers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ---------- Load price list whenever manufacturer changes ----------

    useEffect(() => {
        const loadPrices = async () => {
            // Empty string means "prototype default" – no DB override
            if (!selectedManufacturerId) {
                setPriceMap({});
                return;
            }

            try {
                setPricingLoading(true);
                setPricingError(null);

                const { data, error } = await supabase
                    .from('material_price_lists')
                    .select('item_label, unit_price, manufacturer')
                    .eq('manufacturer', selectedManufacturerId);

                if (error) {
                    console.warn('Error loading manufacturer prices:', error);
                    setPricingError(
                        (error as any)?.message ||
                        'Failed to load price list for manufacturer'
                    );
                    setPriceMap({});
                    return;
                }

                const map: Record<string, number> = {};
                for (const row of data || []) {
                    const key = (row as any).item_label as string | undefined;
                    const price = Number((row as any).unit_price);
                    if (key && !Number.isNaN(price)) {
                        map[key] = price;
                    }
                }

                setPriceMap(map);
            } catch (err: any) {
                console.error(err);
                setPricingError(
                    err.message || 'Unexpected error loading price list'
                );
                setPriceMap({});
            } finally {
                setPricingLoading(false);
            }
        };

        void loadPrices();
    }, [selectedManufacturerId]);

    // ------------- Add Room -------------

    const handleRoomSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!projectId) {
            setError('Cannot add room: project ID not found.');
            return;
        }
        if (!roomForm.name.trim()) {
            setError('Room name is required');
            return;
        }
        if (!roomForm.length_m || !roomForm.width_m) {
            setError('Room dimensions are required');
            return;
        }

        try {
            setSavingRoom(true);

            const { data, error } = await supabase
                .from('rooms')
                .insert({
                    project_id: projectId,
                    name: roomForm.name,
                    usage: roomForm.usage,
                    lighting_pref: roomForm.lighting_pref,
                    length_m: Number(roomForm.length_m),
                    width_m: Number(roomForm.width_m),
                })
                .select('*')
                .single();

            if (error) {
                console.error('Supabase insert room error:', error);
                throw new Error((error as any)?.message || 'Failed to add room');
            }

            const newRoom = data as Room;
            setRooms((prev) => [...prev, newRoom]);
            setRoomForm({
                name: '',
                usage: 'living',
                lighting_pref: 'standard',
                length_m: '',
                width_m: '',
            });

            // Reset design + AI state (rooms changed)
            setDesignResult(null);
            setAiMessages([]);
            setOptText('');
            setOptError(null);
            setLayoutAiText('');
            setLayoutAiError(null);
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to add room');
        } finally {
            setSavingRoom(false);
        }
    };

    // ------------- Delete Room -------------

    const handleDeleteRoom = async (roomId: string) => {
        if (!projectId) {
            setError('Cannot delete room: project ID not found.');
            return;
        }

        const room = rooms.find((r) => r.id === roomId);
        const message = room
            ? `Delete room "${room.name}" and its saved layout?`
            : 'Delete this room and its saved layout?';

        if (typeof window !== 'undefined') {
            const ok = window.confirm(message);
            if (!ok) return;
        }

        try {
            setLoading(true);
            setError(null);

            const { error: elementsError } = await supabase
                .from('room_elements')
                .delete()
                .eq('room_id', roomId);

            if (elementsError) {
                console.error(
                    'Supabase delete room_elements error:',
                    elementsError
                );
                throw new Error(
                    (elementsError as any)?.message ||
                    'Failed to delete room layout.'
                );
            }

            const { error: roomError } = await supabase
                .from('rooms')
                .delete()
                .eq('id', roomId);

            if (roomError) {
                console.error('Supabase delete room error:', roomError);
                throw new Error(
                    (roomError as any)?.message || 'Failed to delete room.'
                );
            }

            setRooms((prev) => prev.filter((r) => r.id !== roomId));
            setLayoutsState((prev) => {
                const copy = { ...prev };
                delete copy[roomId];
                return copy;
            });

            setDesignResult(null);
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to delete room.');
        } finally {
            setLoading(false);
        }
    };

    // ------------- Save Layouts to Supabase -------------

    const handleSaveLayoutsToDb = async () => {
        if (!rooms || rooms.length === 0) return;

        try {
            setSavingLayout(true);
            setLayoutSaveMessage(null);

            const allRoomIds = rooms.map((r) => r.id);

            const rowsToInsert: any[] = [];
            for (const room of rooms) {
                const elems = (layoutsState[room.id] || []) as CE_RoomElement[];
                for (const el of elems) {
                    rowsToInsert.push({
                        room_id: room.id,
                        type: el.type,
                        x: el.x,
                        y: el.y,
                        meta: el.meta ?? null,
                    });
                }
            }

            const { error: delError } = await supabase
                .from('room_elements')
                .delete()
                .in('room_id', allRoomIds);

            if (delError) {
                console.error('Supabase delete room_elements error:', delError);
                throw new Error(
                    (delError as any)?.message ||
                    'Failed to clear old layout elements.'
                );
            }

            if (rowsToInsert.length > 0) {
                const { error: insError } = await supabase
                    .from('room_elements')
                    .insert(rowsToInsert);

                if (insError) {
                    console.error(
                        'Supabase insert room_elements error:',
                        insError
                    );
                    throw new Error(
                        (insError as any)?.message || 'Failed to save layout.'
                    );
                }
            }

            setLayoutSaveMessage('Layout saved to project.');
        } catch (err: any) {
            console.error(err);
            setLayoutSaveMessage(err.message || 'Error saving layout.');
        } finally {
            setSavingLayout(false);
        }
    };

    // ------------- Generate design -------------

    const handleGenerateDesign = () => {
        setError(null);

        if (!projectId) {
            setError('Cannot generate design: project ID not found.');
            return;
        }
        if (rooms.length === 0) {
            setError('Add at least one room before generating design.');
            return;
        }

        try {
            setDesignLoading(true);

            const roomRecords: RoomRecord[] = rooms.map((r) => ({
                id: r.id,
                name: r.name,
                usage: r.usage,
                lighting_pref: r.lighting_pref,
                length_m: Number(r.length_m),
                width_m: Number(r.width_m),
            }));

            const result = generateDesign(roomRecords, layoutsState as any);
            setDesignResult(result);

            setAiMessages([]);
            setAiInput('');
            setAiError(null);
            setRuleExplainText('');
            setRuleExplainError(null);
            setRuleExplainForId(null);
            setOptText('');
            setOptError(null);
            setLayoutAiText('');
            setLayoutAiError(null);

            setTabIndex(0);
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to generate design');
        } finally {
            setDesignLoading(false);
        }
    };

    // ------------- Compliance -------------

    const complianceReport = useMemo(() => {
        const roomInputs: RoomInput[] = rooms.map((r) => ({
            id: r.id,
            name: r.name,
            usage:
                r.usage === 'sleeping'
                    ? 'bedroom'
                    : r.usage === 'wet'
                        ? 'bathroom'
                        : r.usage === 'living'
                            ? 'living'
                            : r.usage,
            length_m: Number(r.length_m || 3),
            width_m: Number(r.width_m || 3),
        }));

        return evaluateCompliance(
            roomInputs,
            layoutsState,
            (designResult as unknown as CE_DesignResult) || undefined,
            { location: 'Mumbai, India' }
        );
    }, [rooms, layoutsState, designResult]);

    // ------------- BOM -------------

    const bom: BomRow[] = useMemo(() => {
        const rows: BomRow[] = [];
        if (rooms.length === 0) return rows;

        let lights = 0;
        let fans = 0;
        let socketsGeneral = 0;
        let socketsAC = 0;
        let socketsGeyser = 0;
        let socketsAppliance = 0;
        let switches = 0;
        let mcbSymbols = 0;
        let dbSymbols = 0;

        for (const room of rooms) {
            const layout: EditorRoomElement[] =
                (layoutsState[room.id] as unknown as EditorRoomElement[]) || [];
            for (const el of layout) {
                const device = (el.meta?.device || '') as string;

                if (el.type === 'light') {
                    if (device === 'fan') fans += 1;
                    else lights += 1;
                } else if (el.type === 'socket') {
                    if (device === 'ac') socketsAC += 1;
                    else if (device === 'geyser') socketsGeyser += 1;
                    else if (device === 'appliance') socketsAppliance += 1;
                    else socketsGeneral += 1;
                } else if (el.type === 'switch') {
                    if (device === 'mcb') mcbSymbols += 1;
                    else if (device === 'db') dbSymbols += 1;
                    else switches += 1;
                }
            }
        }

        if (designResult) {
            const layoutHasLights = lights + fans > 0;
            const layoutHasSockets =
                socketsGeneral + socketsAC + socketsGeyser + socketsAppliance > 0;

            if (!layoutHasLights) {
                lights = designResult.rooms.reduce(
                    (sum, r) => sum + (r.fixtures || 0),
                    0
                );
            }
            if (!layoutHasSockets) {
                socketsGeneral = designResult.rooms.reduce(
                    (sum, r) => sum + (r.sockets || 0),
                    0
                );
            }
        }

        const addRow = (
            category: string,
            item: string,
            qty: number,
            unit: string,
            notes?: string
        ) => {
            if (!qty || qty <= 0) return;
            rows.push({ category, item, qty, unit, notes });
        };

        addRow('Fixtures & Fittings', 'LED light points', lights, 'nos');
        addRow('Fixtures & Fittings', 'Ceiling fan points', fans, 'nos');
        addRow(
            'Fixtures & Fittings',
            'General 5/6A socket points',
            socketsGeneral,
            'nos'
        );
        addRow('Fixtures & Fittings', 'AC points', socketsAC, 'nos');
        addRow('Fixtures & Fittings', 'Geyser points', socketsGeyser, 'nos');
        addRow(
            'Fixtures & Fittings',
            'Heavy appliance points',
            socketsAppliance,
            'nos'
        );
        addRow('Fixtures & Fittings', 'Switch points', switches, 'nos');

        const dbQty =
            dbSymbols || (designResult && designResult.circuits.length > 0 ? 1 : 0);
        addRow('Protection Devices', 'Distribution board (DB)', dbQty, 'nos');

        if (designResult && designResult.circuits.length > 0) {
            const wireTotals: Record<string, number> = {};
            for (const c of designResult.circuits) {
                const size = wireSizeForBreaker(c.breaker_A);
                if (size === '-') continue;
                const lengthPerCircuit = 20;
                wireTotals[size] = (wireTotals[size] || 0) + lengthPerCircuit;
            }
            Object.entries(wireTotals).forEach(([size, len]) => {
                addRow(
                    'Cables & Wires',
                    `Copper cable ${size}`,
                    Math.round(len),
                    'm',
                    'Prototype estimate (~20 m per circuit)'
                );
            });
        }

        return rows;
    }, [rooms, layoutsState, designResult]);

    // ------------- BOM pricing (with manufacturer override) -------------

    const pricedBom = useMemo(() => {
        const rows: PricedBomRow[] = bom.map((row) => {
            const manufacturerPrice = priceMap[row.item];
            const fallbackPrice = PRICE_LIST[row.item];
            const unitPrice =
                manufacturerPrice != null
                    ? manufacturerPrice
                    : fallbackPrice != null
                        ? fallbackPrice
                        : undefined;

            const lineTotal =
                unitPrice != null ? Math.round(unitPrice * row.qty) : undefined;
            return { ...row, unitPrice, lineTotal };
        });

        const total = rows.reduce((sum, row) => sum + (row.lineTotal ?? 0), 0);

        return { rows, total };
    }, [bom, priceMap]);

    // ------------- AI Copilot -------------

    const handleAiAsk = async () => {
        if (!designResult || !project) {
            setAiError('Generate a design first.');
            return;
        }
        if (!aiInput.trim()) return;

        const userText = aiInput.trim();
        setAiError(null);

        const newMessages: AiMessage[] = [
            ...aiMessages,
            { role: 'user', text: userText },
        ];
        setAiMessages(newMessages);
        setAiInput('');
        setAiLoading(true);

        try {
            const res = await fetch('/api/ai/design-advice', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project,
                    designResult,
                    complianceReport,
                    bom,
                    pricedBom,
                    messages: newMessages,
                }),
            });

            if (!res.ok) {
                const text = await res.text();
                throw new Error(text || 'AI request failed');
            }

            const data = await res.json();
            const reply: string = data.reply || 'No answer received from AI.';

            setAiMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
        } catch (err: any) {
            console.error(err);
            setAiError(err.message || 'Failed to get AI response.');
        } finally {
            setAiLoading(false);
        }
    };

    // ------------- AI Optimise Design -------------

    const handleOptimiseDesign = async () => {
        if (!designResult || !project) {
            setOptError('Generate a design first.');
            return;
        }

        setOptError(null);
        setOptText('');
        setOptLoading(true);

        try {
            const res = await fetch('/api/ai/optimise-design', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project,
                    designResult,
                    complianceReport,
                    bom,
                    pricedBom,
                }),
            });

            if (!res.ok) {
                const text = await res.text();
                console.error('Optimise API error:', res.status, text);

                if (res.status === 404) {
                    throw new Error(
                        'Optimisation API route not found. Check app/api/ai/optimise-design/route.ts and restart the dev server.'
                    );
                }

                throw new Error(
                    'AI optimisation failed. Check server logs for details.'
                );
            }

            const data = await res.json();
            setOptText(data.suggestions || 'No optimisation suggestions returned.');
        } catch (err: any) {
            console.error(err);
            setOptError(
                err.message || 'Failed to get optimisation suggestions.'
            );
        } finally {
            setOptLoading(false);
        }
    };

    // ------------- Client Summary -------------

    const handleGenerateClientSummary = async () => {
        if (!project || !designResult) {
            setClientSummaryError('Generate a design first.');
            setClientSummaryOpen(true);
            return;
        }

        setClientSummaryError(null);
        setClientSummaryLoading(true);
        setClientSummaryText('');
        setClientSummaryOpen(true);

        try {
            const res = await fetch('/api/ai/client-summary', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project,
                    designResult,
                    complianceReport,
                    bom,
                    pricedBom,
                }),
            });

            if (!res.ok) {
                const text = await res.text();
                throw new Error(text || 'AI summary failed');
            }

            const data = await res.json();
            setClientSummaryText(data.summary || 'No summary generated.');
        } catch (err: any) {
            console.error(err);
            setClientSummaryError(
                err.message || 'Failed to generate summary.'
            );
        } finally {
            setClientSummaryLoading(false);
        }
    };

    // ------------- Explain Rule -------------

    const handleExplainRule = async (
        finding: (typeof complianceReport.findings)[number]
    ) => {
        if (!finding) return;
        setRuleExplainLoading(true);
        setRuleExplainError(null);
        setRuleExplainText('');
        setRuleExplainForId(finding.id);

        try {
            const res = await fetch('/api/ai/rules-qa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project,
                    designResult,
                    complianceReport,
                    finding,
                }),
            });

            if (!res.ok) {
                const text = await res.text();
                throw new Error(text || 'Failed to explain rule');
            }

            const data = await res.json();
            setRuleExplainText(data.explanation || 'No explanation returned.');
        } catch (err: any) {
            console.error(err);
            setRuleExplainError(err.message || 'Error explaining rule.');
        } finally {
            setRuleExplainLoading(false);
        }
    };

    // ------------- AI Layout Review (AI Suggestions tab) -------------

    const handleLayoutReview = async () => {
        if (!project || rooms.length === 0) {
            setLayoutAiError('Define rooms first.');
            setTabIndex(7);
            return;
        }

        const hasAnyLayout = Object.values(layoutsState).some(
            (arr) => arr && arr.length > 0
        );

        if (!hasAnyLayout && !designResult) {
            setLayoutAiError(
                'Add some elements in the layout or generate a design before asking AI.'
            );
            setTabIndex(7);
            return;
        }

        setLayoutAiError(null);
        setLayoutAiText('');
        setLayoutAiLoading(true);
        setTabIndex(7);

        try {
            const roomInputs: RoomInput[] = rooms.map((r) => ({
                id: r.id,
                name: r.name,
                usage:
                    r.usage === 'sleeping'
                        ? 'bedroom'
                        : r.usage === 'wet'
                            ? 'bathroom'
                            : r.usage === 'living'
                                ? 'living'
                                : r.usage,
                length_m: Number(r.length_m || 3),
                width_m: Number(r.width_m || 3),
            }));

            const res = await fetch('/api/ai/review', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project,
                    rooms: roomInputs,
                    layouts: layoutsState,
                    designResult,
                    complianceReport,
                    location: 'Mumbai, India',
                }),
            });

            if (!res.ok) {
                const text = await res.text();
                console.error('Layout review AI error:', res.status, text);
                throw new Error('AI layout review failed.');
            }

            const data = await res.json();
            setLayoutAiText(
                data.suggestions || 'No layout suggestions returned by AI.'
            );
        } catch (err: any) {
            console.error(err);
            setLayoutAiError(err.message || 'Failed to get layout review.');
        } finally {
            setLayoutAiLoading(false);
        }
    };

    // ======================================================
    const handleLogout = async () => {
        await supabase.auth.signOut();
        router.push('/');
    };
    return (
        <Box display="flex" flexDirection="column" gap={3}>
            {/* Header */}
            <Box
                display="flex"
                alignItems="center"
                justifyContent="space-between"
                gap={2}
            >
                <Box>
                    <Typography variant="h4" sx={{ fontWeight: 600, mt: 1 }}>
                        Project Design
                    </Typography>

                    {/* Dynamic city inserted inside parentheses; fallback to 'Selected City' */}
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        {`Define rooms and generate an initial electrical design using India (${project?.city || 'Selected City'}) rules.`}
                    </Typography>
                </Box>

                {/* Right side: Back to Dashboard + Log out */}
                <Box display="flex" gap={1} alignItems="center">
                    <Button
                        onClick={() => router.push('/dashboard')}
                        href="/dashboard"
                        variant="text"
                        sx={{
                            textTransform: 'none',
                            px: 2,
                            borderRadius: 999,
                            fontSize: '0.9rem',
                            color: '#38bdf8',
                        }}
                    >
                        Back to Dashboard
                    </Button>

                    <Button
                        onClick={handleLogout}
                        variant="text"
                        sx={{
                            textTransform: 'none',
                            px: 2,
                            borderRadius: 999,
                            fontSize: '0.9rem',
                            color: 'black',
                            background:
                                'linear-gradient(135deg, #38bdf8 0%, #0ea5e9 40%, #22c55e 100%)',
                        }}
                    >
                        Log out
                    </Button>
                </Box>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 3 }}>
                <Box>
                    {/* ... existing design canvas/editor ... */}
                </Box>

                <Box>
                    {/* Sidebar: contractors selector */}
                    <ContractorsSelector projectId={Number (projectId)} />
                </Box>
            </Box>
            {/* Project Header */}
            <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
                <CardContent>
                    {loading && !project ? (
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                            Loading project…
                        </Typography>
                    ) : project ? (
                        <>
                            <Typography variant="h6" sx={{ fontWeight: 600 }}>
                                {project.name}
                            </Typography>
                            <Typography
                                variant="body2"
                                sx={{ color: 'text.secondary', mt: 0.5 }}
                            >
                                {project.type === 'res_2bhk'
                                    ? 'Residential – 2BHK'
                                    : project.type === 'small_office'
                                        ? 'Small Office'
                                        : project.type}
                                {' · '}
                                {project.city}, {project.country} · {project.standard}
                            </Typography>
                        </>
                    ) : (
                        <Typography variant="body2" color="error">
                            {error || 'Project not found.'}
                        </Typography>
                    )}
                </CardContent>
            </Card>

            {/* Add Room */}
            <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
                <CardContent>
                    <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
                        Add Room
                    </Typography>
                    <Box
                        component="form"
                        onSubmit={handleRoomSubmit}
                        display="flex"
                        flexWrap="wrap"
                        gap={2}
                        alignItems="center"
                    >
                        <TextField
                            label="Room Name"
                            size="small"
                            value={roomForm.name}
                            onChange={(e) =>
                                setRoomForm((prev) => ({ ...prev, name: e.target.value }))
                            }
                            sx={{ minWidth: 200 }}
                        />
                        <Select
                            size="small"
                            value={roomForm.usage}
                            onChange={(e) =>
                                setRoomForm((prev) => ({
                                    ...prev,
                                    usage: e.target.value as Room['usage'],
                                }))
                            }
                            sx={{ minWidth: 160 }}
                        >
                            <MenuItem value="living">Living</MenuItem>
                            <MenuItem value="sleeping">Bedroom</MenuItem>
                            <MenuItem value="office">Office</MenuItem>
                            <MenuItem value="wet">Bathroom / Wet</MenuItem>
                            <MenuItem value="other">Other</MenuItem>
                        </Select>
                        <Select
                            size="small"
                            value={roomForm.lighting_pref}
                            onChange={(e) =>
                                setRoomForm((prev) => ({
                                    ...prev,
                                    lighting_pref:
                                        e.target.value as Room['lighting_pref'],
                                }))
                            }
                            sx={{ minWidth: 160 }}
                        >
                            <MenuItem value="standard">Standard</MenuItem>
                            <MenuItem value="bright">Bright</MenuItem>
                            <MenuItem value="cozy">Cozy</MenuItem>
                        </Select>
                        <TextField
                            label="Length (m)"
                            size="small"
                            type="number"
                            inputProps={{ step: '0.1', min: '1' }}
                            value={roomForm.length_m}
                            onChange={(e) =>
                                setRoomForm((prev) => ({
                                    ...prev,
                                    length_m: e.target.value,
                                }))
                            }
                            sx={{ width: 120 }}
                        />
                        <TextField
                            label="Width (m)"
                            size="small"
                            type="number"
                            inputProps={{ step: '0.1', min: '1' }}
                            value={roomForm.width_m}
                            onChange={(e) =>
                                setRoomForm((prev) => ({
                                    ...prev,
                                    width_m: e.target.value,
                                }))
                            }
                            sx={{ width: 120 }}
                        />

                        <Box flexGrow={1} />

                        <Button
                            type="submit"
                            variant="contained"
                            disabled={savingRoom}
                            sx={{ borderRadius: 2, textTransform: 'none' }}
                        >
                            {savingRoom ? 'Adding…' : 'Add Room'}
                        </Button>
                    </Box>

                    {rooms.length > 0 && (
                        <Box mt={3}>
                            <Typography
                                variant="subtitle1"
                                sx={{ fontWeight: 600, mb: 1 }}
                            >
                                Rooms in Project
                            </Typography>
                            <Box component="table" sx={{ width: '100%', borderSpacing: 0 }}>
                                <Box component="thead" sx={{ backgroundColor: '#f1f3f8' }}>
                                    <Box
                                        component="tr"
                                        sx={{
                                            '& th': {
                                                padding: '6px 10px',
                                                fontSize: '0.8rem',
                                            },
                                        }}
                                    >
                                        <Box component="th" align="left">
                                            Name
                                        </Box>
                                        <Box component="th" align="left">
                                            Usage
                                        </Box>
                                        <Box component="th" align="left">
                                            Lighting
                                        </Box>
                                        <Box component="th" align="left">
                                            Size (m)
                                        </Box>
                                        <Box component="th" align="left">
                                            Actions
                                        </Box>
                                    </Box>
                                </Box>
                                <Box component="tbody">
                                    {rooms.map((r) => (
                                        <Box
                                            component="tr"
                                            key={r.id}
                                            sx={{
                                                '& td': {
                                                    padding: '6px 10px',
                                                    fontSize: '0.85rem',
                                                },
                                                '&:nth-of-type(even)': {
                                                    backgroundColor: '#fafbff',
                                                },
                                            }}
                                        >
                                            <Box component="td">{r.name}</Box>
                                            <Box component="td">{r.usage}</Box>
                                            <Box component="td">{r.lighting_pref}</Box>
                                            <Box component="td">
                                                {Number(r.length_m).toFixed(1)} ×{' '}
                                                {Number(r.width_m).toFixed(1)}
                                            </Box>
                                            <Box component="td">
                                                <Button
                                                    size="small"
                                                    variant="text"
                                                    color="error"
                                                    sx={{
                                                        textTransform: 'none',
                                                        fontSize: '0.75rem',
                                                        p: 0,
                                                    }}
                                                    onClick={() => handleDeleteRoom(r.id)}
                                                >
                                                    Delete
                                                </Button>
                                            </Box>
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        </Box>
                    )}
                </CardContent>
            </Card>

            {/* Error banner */}
            {error && (
                <Typography
                    variant="body2"
                    sx={{ color: 'error.main', fontSize: '0.9rem' }}
                >
                    {error}
                </Typography>
            )}

            {/* Main Design Tabs */}
            <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
                <CardContent>
                    <Box
                        display="flex"
                        alignItems="center"
                        justifyContent="space-between"
                        mb={2}
                    >
                        <Typography variant="h6" sx={{ fontWeight: 600 }}>
                            Design & Layout
                        </Typography>
                        <Box display="flex" gap={1}>
                            <Button
                                variant="contained"
                                disabled={designLoading || rooms.length === 0}
                                onClick={handleGenerateDesign}
                                sx={{ borderRadius: 2, textTransform: 'none' }}
                            >
                                {designLoading ? 'Generating…' : 'Generate Design'}
                            </Button>
                            <Button
                                variant="outlined"
                                disabled={!projectId || rooms.length === 0}
                                onClick={() =>
                                    router.push(`/projects/${projectId}/report`)
                                }
                                sx={{ borderRadius: 2, textTransform: 'none' }}
                            >
                                View Report / PDF
                            </Button>
                        </Box>
                    </Box>

                    {rooms.length === 0 && (
                        <Typography
                            variant="body2"
                            sx={{ color: 'text.secondary', mb: 2 }}
                        >
                            Add a few rooms above, then generate a design.
                        </Typography>
                    )}

                    <Tabs
                        value={tabIndex}
                        onChange={(_, v) => setTabIndex(v)}
                        variant="scrollable"
                        scrollButtons="auto"
                        sx={{ borderBottom: '1px solid #e0e0e0', mb: 2 }}
                    >
                        <Tab label="Design Summary" />
                        <Tab label="Circuits" />
                        <Tab label="BOM" />
                        <Tab label="Compliance" />
                        <Tab label="Layout" />
                        <Tab label="Wiring" />
                        <Tab label="Pricing / Cost" />
                        <Tab label="AI Suggestions" />
                    </Tabs>

                    {/* Tab 0: Design Summary + Design Copilot */}
                    {tabIndex === 0 && (
                        <Box
                            mt={1}
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: { xs: '1fr', md: '2fr 1.2fr' },
                                gap: 2,
                                alignItems: 'flex-start',
                            }}
                        >
                            {/* Left: Design summary */}
                            <Box display="flex" flexDirection="column" gap={2}>
                                {designResult ? (
                                    <>
                                        <Box>
                                            <Typography
                                                variant="subtitle1"
                                                sx={{ fontWeight: 600, mb: 0.5 }}
                                            >
                                                Load Summary
                                            </Typography>
                                            <Typography variant="body2">
                                                Total lighting load:{' '}
                                                <strong>
                                                    {designResult.totalLightingLoadW} W
                                                </strong>{' '}
                                                · Total socket load:{' '}
                                                <strong>
                                                    {designResult.totalSocketLoadW} W
                                                </strong>
                                            </Typography>
                                            {designResult.circuits &&
                                                designResult.circuits.length > 0 && (
                                                    <Typography variant="body2">
                                                        Main circuits:{' '}
                                                        {designResult.circuits.map((c, idx) => (
                                                            <span key={c.id}>
                                                                {idx > 0 ? ' · ' : ''}
                                                                {c.name} – {c.breaker_A} A
                                                            </span>
                                                        ))}
                                                    </Typography>
                                                )}
                                        </Box>

                                        {designResult.warnings &&
                                            designResult.warnings.length > 0 && (
                                                <Box>
                                                    <Typography
                                                        variant="subtitle1"
                                                        sx={{ fontWeight: 600, mb: 0.5 }}
                                                    >
                                                        Warnings
                                                    </Typography>
                                                    {designResult.warnings.map((w, idx) => (
                                                        <Typography
                                                            key={idx}
                                                            variant="body2"
                                                            sx={{ color: 'warning.main' }}
                                                        >
                                                            • {w}
                                                        </Typography>
                                                    ))}
                                                </Box>
                                            )}

                                        <Box>
                                            <Typography
                                                variant="subtitle1"
                                                sx={{ fontWeight: 600, mb: 0.5 }}
                                            >
                                                Room-wise Fixtures & Sockets
                                            </Typography>
                                            <Box
                                                component="table"
                                                sx={{ width: '100%', borderSpacing: 0, mt: 0.5 }}
                                            >
                                                <Box
                                                    component="thead"
                                                    sx={{ backgroundColor: '#f1f3f8' }}
                                                >
                                                    <Box
                                                        component="tr"
                                                        sx={{
                                                            '& th': {
                                                                padding: '6px 10px',
                                                                fontSize: '0.8rem',
                                                            },
                                                        }}
                                                    >
                                                        <Box component="th" align="left">
                                                            Room
                                                        </Box>
                                                        <Box component="th" align="left">
                                                            Fixtures (12W)
                                                        </Box>
                                                        <Box component="th" align="left">
                                                            Sockets
                                                        </Box>
                                                        <Box component="th" align="left">
                                                            Lighting Load (W)
                                                        </Box>
                                                        <Box component="th" align="left">
                                                            Socket Load (W)
                                                        </Box>
                                                    </Box>
                                                </Box>
                                                <Box component="tbody">
                                                    {designResult.rooms.map((rd) => (
                                                        <Box
                                                            component="tr"
                                                            key={rd.roomId}
                                                            sx={{
                                                                '& td': {
                                                                    padding: '6px 10px',
                                                                    fontSize: '0.85rem',
                                                                },
                                                                '&:nth-of-type(even)': {
                                                                    backgroundColor: '#fafbff',
                                                                },
                                                            }}
                                                        >
                                                            <Box component="td">
                                                                {rd.roomName}
                                                            </Box>
                                                            <Box component="td">
                                                                {rd.fixtures}
                                                            </Box>
                                                            <Box component="td">
                                                                {rd.sockets}
                                                            </Box>
                                                            <Box component="td">
                                                                {rd.lightingLoadW}
                                                            </Box>
                                                            <Box component="td">
                                                                {rd.socketLoadW}
                                                            </Box>
                                                        </Box>
                                                    ))}
                                                </Box>
                                            </Box>
                                        </Box>
                                    </>
                                ) : (
                                    <Typography
                                        variant="body2"
                                        sx={{ color: 'text.secondary' }}
                                    >
                                        Run “Generate Design” to view summary.
                                    </Typography>
                                )}
                            </Box>

                            {/* Right: AI Copilot + summary + optimise */}
                            <Box
                                sx={{
                                    borderRadius: 2,
                                    border: '1px solid #e0e0e0',
                                    p: 2,
                                    backgroundColor: '#fafbff',
                                    minHeight: 260,
                                }}
                            >
                                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                                    Design Copilot (AI)
                                </Typography>

                                <Box
                                    sx={{
                                        maxHeight: 160,
                                        overflowY: 'auto',
                                        mb: 1,
                                        pr: 1,
                                        borderRadius: 1,
                                        border: '1px solid #e0e0e0',
                                        p: 1,
                                        backgroundColor: '#fff',
                                    }}
                                >
                                    {aiMessages.length === 0 ? (
                                        <Typography
                                            variant="body2"
                                            sx={{ color: 'text.secondary' }}
                                        >
                                            Ask questions like:
                                            <br />
                                            • “Is this design safe for a 2BHK in Mumbai?”
                                            <br />
                                            • “Can I reduce the number of circuits?”
                                            <br />
                                            • “Explain why you chose this wire size.”
                                        </Typography>
                                    ) : (
                                        aiMessages.map((m, idx) => (
                                            <Box
                                                key={idx}
                                                sx={{
                                                    mb: 0.5,
                                                    textAlign: m.role === 'user' ? 'right' : 'left',
                                                }}
                                            >
                                                <Box
                                                    sx={{
                                                        display: 'inline-block',
                                                        px: 1,
                                                        py: 0.5,
                                                        borderRadius: 1.5,
                                                        backgroundColor:
                                                            m.role === 'user' ? '#e3f2fd' : '#f5f5f5',
                                                        fontSize: '0.85rem',
                                                    }}
                                                >
                                                    {m.text}
                                                </Box>
                                            </Box>
                                        ))
                                    )}
                                </Box>

                                <TextField
                                    size="small"
                                    multiline
                                    minRows={2}
                                    maxRows={4}
                                    placeholder={
                                        designResult
                                            ? 'Type your question about this design…'
                                            : 'Generate a design first, then ask AI.'
                                    }
                                    value={aiInput}
                                    onChange={(e) => setAiInput(e.target.value)}
                                    disabled={!designResult || aiLoading}
                                />
                                <Box
                                    sx={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        mt: 1,
                                        gap: 1,
                                        flexWrap: 'wrap',
                                    }}
                                >
                                    <Typography
                                        variant="caption"
                                        sx={{ color: 'text.secondary' }}
                                    >
                                        AI uses your project data, circuits, compliance & BOM.
                                    </Typography>
                                    <Box display="flex" gap={1} flexWrap="wrap">
                                        <Button
                                            size="small"
                                            variant="contained"
                                            onClick={handleAiAsk}
                                            disabled={
                                                !designResult || aiLoading || !aiInput.trim()
                                            }
                                            sx={{ borderRadius: 2, textTransform: 'none' }}
                                        >
                                            {aiLoading ? 'Thinking…' : 'Ask AI'}
                                        </Button>
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            onClick={handleGenerateClientSummary}
                                            disabled={!designResult || clientSummaryLoading}
                                            sx={{ borderRadius: 2, textTransform: 'none' }}
                                        >
                                            {clientSummaryLoading
                                                ? 'Creating…'
                                                : 'Client Summary'}
                                        </Button>
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            onClick={handleOptimiseDesign}
                                            disabled={!designResult || optLoading}
                                            sx={{ borderRadius: 2, textTransform: 'none' }}
                                        >
                                            {optLoading ? 'Optimising…' : 'Optimise Design'}
                                        </Button>
                                    </Box>
                                </Box>

                                {aiError && (
                                    <Typography
                                        variant="caption"
                                        sx={{ color: 'error.main', mt: 0.5 }}
                                    >
                                        {aiError}
                                    </Typography>
                                )}

                                {(optText || optError) && (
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
                                            Optimisation Suggestions
                                        </Typography>
                                        {optError ? (
                                            <Typography
                                                variant="body2"
                                                sx={{ color: 'error.main' }}
                                            >
                                                {optError}
                                            </Typography>
                                        ) : (
                                            <Typography
                                                variant="body2"
                                                sx={{
                                                    whiteSpace: 'pre-line',
                                                    fontSize: '0.85rem',
                                                }}
                                            >
                                                {optText}
                                            </Typography>
                                        )}
                                    </Box>
                                )}
                            </Box>
                        </Box>
                    )}

                    {/* Tab 1: Circuits */}
                    {tabIndex === 1 && (
                        <Box mt={1}>
                            {designResult && designResult.circuits.length > 0 ? (
                                <Box>
                                    <Typography
                                        variant="subtitle1"
                                        sx={{ fontWeight: 600, mb: 0.5 }}
                                    >
                                        Circuit Summary
                                    </Typography>
                                    <Box
                                        component="table"
                                        sx={{ width: '100%', borderSpacing: 0, mt: 0.5 }}
                                    >
                                        <Box component="thead" sx={{ backgroundColor: '#f1f3f8' }}>
                                            <Box
                                                component="tr"
                                                sx={{
                                                    '& th': {
                                                        padding: '6px 10px',
                                                        fontSize: '0.8rem',
                                                    },
                                                }}
                                            >
                                                <Box component="th" align="left">
                                                    Circuit
                                                </Box>
                                                <Box component="th" align="left">
                                                    Type
                                                </Box>
                                                <Box component="th" align="left">
                                                    Load (W)
                                                </Box>
                                                <Box component="th" align="left">
                                                    Breaker (A)
                                                </Box>
                                                <Box component="th" align="left">
                                                    Suggested Wire Size
                                                </Box>
                                            </Box>
                                        </Box>
                                        <Box component="tbody">
                                            {designResult.circuits.map((c) => (
                                                <Box
                                                    component="tr"
                                                    key={c.id}
                                                    sx={{
                                                        '& td': {
                                                            padding: '6px 10px',
                                                            fontSize: '0.85rem',
                                                        },
                                                        '&:nth-of-type(even)': {
                                                            backgroundColor: '#fafbff',
                                                        },
                                                    }}
                                                >
                                                    <Box component="td">{c.name}</Box>
                                                    <Box component="td">
                                                        {circuitTypeLabel(c.id, c.name)}
                                                    </Box>
                                                    <Box component="td">
                                                        {Math.round(c.load_W)}
                                                    </Box>
                                                    <Box component="td">{c.breaker_A}</Box>
                                                    <Box component="td">
                                                        {wireSizeForBreaker(c.breaker_A)}
                                                    </Box>
                                                </Box>
                                            ))}
                                        </Box>
                                    </Box>
                                </Box>
                            ) : (
                                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                    Run “Generate Design” to view circuit details.
                                </Typography>
                            )}
                        </Box>
                    )}

                    {/* Tab 2: BOM */}
                    {tabIndex === 2 && (
                        <Box mt={1}>
                            <Typography
                                variant="subtitle1"
                                sx={{ fontWeight: 600, mb: 0.5 }}
                            >
                                Bill of Materials (Prototype)
                            </Typography>
                            <Typography
                                variant="body2"
                                sx={{ color: 'text.secondary', mb: 1 }}
                            >
                                Quantities are based on current layout and design. Wire lengths
                                are approximate (prototype) and should be refined during detailed
                                design.
                            </Typography>

                            {bom.length === 0 ? (
                                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                    Add layout elements and run “Generate Design” to see BOM.
                                </Typography>
                            ) : (
                                <Box
                                    component="table"
                                    sx={{ width: '100%', borderSpacing: 0, mt: 0.5 }}
                                >
                                    <Box component="thead" sx={{ backgroundColor: '#f1f3f8' }}>
                                        <Box
                                            component="tr"
                                            sx={{
                                                '& th': {
                                                    padding: '6px 10px',
                                                    fontSize: '0.8rem',
                                                },
                                            }}
                                        >
                                            <Box component="th" align="left">
                                                Category
                                            </Box>
                                            <Box component="th" align="left">
                                                Item
                                            </Box>
                                            <Box component="th" align="right">
                                                Qty
                                            </Box>
                                            <Box component="th" align="left">
                                                Unit
                                            </Box>
                                            <Box component="th" align="left">
                                                Notes
                                            </Box>
                                        </Box>
                                    </Box>
                                    <Box component="tbody">
                                        {bom.map((row, idx) => (
                                            <Box
                                                component="tr"
                                                key={idx}
                                                sx={{
                                                    '& td': {
                                                        padding: '6px 10px',
                                                        fontSize: '0.85rem',
                                                    },
                                                    '&:nth-of-type(even)': {
                                                        backgroundColor: '#fafbff',
                                                    },
                                                }}
                                            >
                                                <Box component="td">{row.category}</Box>
                                                <Box component="td">{row.item}</Box>
                                                <Box component="td" align="right">
                                                    {row.qty}
                                                </Box>
                                                <Box component="td">{row.unit}</Box>
                                                <Box component="td">
                                                    {row.notes || (
                                                        <span style={{ color: '#999' }}>—</span>
                                                    )}
                                                </Box>
                                            </Box>
                                        ))}
                                    </Box>
                                </Box>
                            )}
                        </Box>
                    )}

                    {/* Tab 3: Compliance */}
                    {tabIndex === 3 && (
                        <Box mt={1}>
                            <Typography
                                variant="subtitle1"
                                sx={{ fontWeight: 600, mb: 0.5 }}
                            >
                                Compliance & Safety Report
                            </Typography>
                            <Typography variant="body2" sx={{ mb: 0.5 }}>
                                Score: <strong>{complianceReport.score}%</strong>
                            </Typography>
                            <Typography
                                variant="body2"
                                sx={{ color: 'text.secondary', mb: 1 }}
                            >
                                Summary: {complianceReport.summary.totalRooms} rooms —{' '}
                                {complianceReport.summary.roomsWithIssues} rooms with issues.
                            </Typography>

                            {complianceReport.findings.length === 0 ? (
                                <Typography
                                    variant="body2"
                                    sx={{ color: 'text.secondary' }}
                                >
                                    No issues found.
                                </Typography>
                            ) : (
                                <>
                                    {complianceReport.findings.slice(0, 12).map((f) => (
                                        <Box
                                            key={f.id}
                                            sx={{
                                                mb: 0.5,
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                gap: 1,
                                            }}
                                        >
                                            <Typography
                                                variant="body2"
                                                sx={{
                                                    flexGrow: 1,
                                                    color:
                                                        f.level === 'critical'
                                                            ? 'error.main'
                                                            : f.level === 'warning'
                                                                ? 'warning.main'
                                                                : 'text.secondary',
                                                }}
                                            >
                                                {f.level === 'critical'
                                                    ? '❗'
                                                    : f.level === 'warning'
                                                        ? '⚠️'
                                                        : 'ℹ️'}{' '}
                                                {f.message}
                                                {f.suggestion && (
                                                    <strong> — {f.suggestion}</strong>
                                                )}
                                            </Typography>
                                            <Button
                                                size="small"
                                                variant="text"
                                                sx={{
                                                    textTransform: 'none',
                                                    minWidth: 0,
                                                    p: 0,
                                                }}
                                                onClick={() => handleExplainRule(f)}
                                            >
                                                Explain
                                            </Button>
                                        </Box>
                                    ))}
                                    {complianceReport.findings.length > 12 && (
                                        <Typography
                                            variant="body2"
                                            sx={{ color: 'text.secondary', mt: 1 }}
                                        >
                                            Showing first 12 findings. Check console for full
                                            report.
                                        </Typography>
                                    )}

                                    {(ruleExplainLoading ||
                                        ruleExplainText ||
                                        ruleExplainError) && (
                                            <Box
                                                mt={2}
                                                sx={{
                                                    borderRadius: 2,
                                                    border: '1px solid #e0e0e0',
                                                    p: 2,
                                                    backgroundColor: '#fafbff',
                                                }}
                                            >
                                                <Typography
                                                    variant="subtitle1"
                                                    sx={{ fontWeight: 600, mb: 0.5 }}
                                                >
                                                    Rule Explanation
                                                </Typography>
                                                {ruleExplainLoading ? (
                                                    <Typography variant="body2">
                                                        Explaining rule
                                                        {ruleExplainForId
                                                            ? ` (${ruleExplainForId})`
                                                            : ''}{' '}
                                                        …
                                                    </Typography>
                                                ) : ruleExplainError ? (
                                                    <Typography
                                                        variant="body2"
                                                        sx={{ color: 'error.main' }}
                                                    >
                                                        {ruleExplainError}
                                                    </Typography>
                                                ) : (
                                                    <Typography
                                                        variant="body2"
                                                        sx={{ whiteSpace: 'pre-line' }}
                                                    >
                                                        {ruleExplainText}
                                                    </Typography>
                                                )}
                                            </Box>
                                        )}
                                </>
                            )}
                        </Box>
                    )}

                    {/* Tab 4: Layout (editor + save) */}
                    {tabIndex === 4 && (
                        <Box mt={1}>
                            {rooms.length === 0 ? (
                                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                    Add at least one room above to start designing the layout.
                                </Typography>
                            ) : (
                                <>
                                    <Box
                                        sx={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            mb: 1,
                                            gap: 1,
                                            flexWrap: 'wrap',
                                        }}
                                    >
                                        <Typography
                                            variant="subtitle1"
                                            sx={{ fontWeight: 600 }}
                                        >
                                            Room Layout & Fixtures (Editor)
                                        </Typography>
                                        <Box display="flex" gap={1} flexWrap="wrap">
                                            <Button
                                                variant="contained"
                                                onClick={handleSaveLayoutsToDb}
                                                disabled={savingLayout || rooms.length === 0}
                                                sx={{ borderRadius: 2, textTransform: 'none' }}
                                            >
                                                {savingLayout
                                                    ? 'Saving…'
                                                    : 'Save Layout to Project'}
                                            </Button>
                                        </Box>
                                    </Box>

                                    {layoutSaveMessage && (
                                        <Typography
                                            variant="caption"
                                            sx={{
                                                display: 'block',
                                                mb: 1,
                                                color: layoutSaveMessage
                                                    .toLowerCase()
                                                    .includes('error')
                                                    ? 'error.main'
                                                    : 'success.main',
                                            }}
                                        >
                                            {layoutSaveMessage}
                                        </Typography>
                                    )}

                                    <RoomLayoutEditor
                                        rooms={rooms.map((r) => ({
                                            id: r.id,
                                            name: r.name,
                                            length_m: Number(r.length_m),
                                            width_m: Number(r.width_m),
                                        }))}
                                        layouts={layoutsState}
                                        onChange={(roomId, elements) =>
                                            setLayoutsState((prev) => ({
                                                ...prev,
                                                [roomId]:
                                                    elements as unknown as CE_RoomElement[],
                                            }))
                                        }
                                    />
                                </>
                            )}
                        </Box>
                    )}

                    {/* Tab 5: Wiring (preview only) */}
                    {tabIndex === 5 && (
                        <Box mt={1}>
                            {rooms.length === 0 ? (
                                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                    Add rooms and place some fixtures in the Layout tab to see the
                                    wiring preview.
                                </Typography>
                            ) : (
                                <>
                                    <Typography
                                        variant="subtitle1"
                                        sx={{ fontWeight: 600, mb: 1 }}
                                    >
                                        Wiring Preview (Based on Layout)
                                    </Typography>
                                    <Typography
                                        variant="body2"
                                        sx={{ color: 'text.secondary', mb: 1 }}
                                    >
                                        This is a conceptual representation of fixtures and sockets
                                        per room, based on your current layout grid.
                                    </Typography>

                                    <RoomWiringPreview
                                        rooms={rooms.map((r) => ({
                                            id: r.id,
                                            name: r.name,
                                            length_m: Number(r.length_m),
                                            width_m: Number(r.width_m),
                                        }))}
                                        layouts={layoutsState}
                                    />
                                </>
                            )}
                        </Box>
                    )}

                    {/* Tab 6: Pricing / Cost */}
                    {tabIndex === 6 && (
                        <Box mt={1}>
                            <Typography
                                variant="subtitle1"
                                sx={{ fontWeight: 600, mb: 0.5 }}
                            >
                                Pricing / Cost Estimate
                            </Typography>
                            <Typography
                                variant="body2"
                                sx={{ color: 'text.secondary', mb: 1 }}
                            >
                                Rough material cost based on a price list for Mumbai.
                                Labour, taxes and brand / quality variations are not included.
                            </Typography>

                            {/* Manufacturer selector */}
                            <Box
                                display="flex"
                                alignItems="center"
                                flexWrap="wrap"
                                gap={2}
                                sx={{ mb: 1.5 }}
                            >
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    Price list:
                                </Typography>
                                <Select
                                    size="small"
                                    value={selectedManufacturerId}
                                    onChange={(e) =>
                                        setSelectedManufacturerId(
                                            e.target.value
                                                ? String(e.target.value)
                                                : ''
                                        )
                                    }
                                    displayEmpty
                                    sx={{ minWidth: 240 }}
                                >
                                    <MenuItem value="">
                                        <em>Default (built-in prototype list)</em>
                                    </MenuItem>
                                    {manufacturers.map((m) => (
                                        <MenuItem key={m.id} value={m.id}>
                                            {m.name}
                                        </MenuItem>
                                    ))}
                                </Select>

                                {pricingLoading && (
                                    <Typography
                                        variant="body2"
                                        sx={{ color: 'text.secondary' }}
                                    >
                                        Loading prices…
                                    </Typography>
                                )}
                                {pricingError && (
                                    <Typography
                                        variant="body2"
                                        sx={{ color: 'error.main' }}
                                    >
                                        {pricingError}
                                    </Typography>
                                )}
                            </Box>

                            {pricedBom.rows.length === 0 ? (
                                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                    Add layout elements and run “Generate Design” to see BOM
                                    before viewing pricing.
                                </Typography>
                            ) : (
                                <>
                                    <Box
                                        component="table"
                                        sx={{ width: '100%', borderSpacing: 0, mt: 0.5 }}
                                    >
                                        <Box component="thead" sx={{ backgroundColor: '#f1f3f8' }}>
                                            <Box
                                                component="tr"
                                                sx={{
                                                    '& th': {
                                                        padding: '6px 10px',
                                                        fontSize: '0.8rem',
                                                    },
                                                }}
                                            >
                                                <Box component="th" align="left">
                                                    Category
                                                </Box>
                                                <Box component="th" align="left">
                                                    Item
                                                </Box>
                                                <Box component="th" align="right">
                                                    Qty
                                                </Box>
                                                <Box component="th" align="right">
                                                    Unit Price (₹)
                                                </Box>
                                                <Box component="th" align="right">
                                                    Line Total (₹)
                                                </Box>
                                            </Box>
                                        </Box>
                                        <Box component="tbody">
                                            {pricedBom.rows.map((row, idx) => (
                                                <Box
                                                    component="tr"
                                                    key={idx}
                                                    sx={{
                                                        '& td': {
                                                            padding: '6px 10px',
                                                            fontSize: '0.85rem',
                                                        },
                                                        '&:nth-of-type(even)': {
                                                            backgroundColor: '#fafbff',
                                                        },
                                                    }}
                                                >
                                                    <Box component="td">{row.category}</Box>
                                                    <Box component="td">{row.item}</Box>
                                                    <Box component="td" align="right">
                                                        {row.qty}
                                                    </Box>
                                                    <Box component="td" align="right">
                                                        {row.unitPrice != null
                                                            ? row.unitPrice.toLocaleString('en-IN')
                                                            : '–'}
                                                    </Box>
                                                    <Box component="td" align="right">
                                                        {row.lineTotal != null
                                                            ? row.lineTotal.toLocaleString('en-IN')
                                                            : '–'}
                                                    </Box>
                                                </Box>
                                            ))}
                                        </Box>
                                    </Box>

                                    <Box
                                        sx={{
                                            mt: 1.5,
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'flex-end',
                                            gap: 0.5,
                                        }}
                                    >
                                        <Typography
                                            variant="subtitle2"
                                            sx={{ color: 'text.secondary' }}
                                        >
                                            Price source:&nbsp;
                                            {selectedManufacturerId
                                                ? manufacturers.find(
                                                    (m) => m.id === selectedManufacturerId
                                                )?.name || 'Selected manufacturer'
                                                : 'Built-in prototype list'}
                                        </Typography>
                                        <Typography
                                            variant="subtitle1"
                                            sx={{ fontWeight: 600 }}
                                        >
                                            Estimated material total:{' '}
                                            {pricedBom.total > 0
                                                ? `₹ ${pricedBom.total.toLocaleString('en-IN')}`
                                                : 'N/A'}
                                        </Typography>
                                    </Box>
                                </>
                            )}
                        </Box>
                    )}

                    {/* Tab 7: AI Suggestions (layout-aware) */}
                    {tabIndex === 7 && (
                        <Box mt={1}>
                            <Typography
                                variant="subtitle1"
                                sx={{ fontWeight: 600, mb: 1 }}
                            >
                                AI Layout Suggestions
                            </Typography>
                            <Typography
                                variant="body2"
                                sx={{ color: 'text.secondary', mb: 1 }}
                            >
                                The AI will review your room definitions, grid layout (lights,
                                sockets, fans, appliances) and basic design data for this
                                project, then suggest improvements that are practical for
                                electricians and clients in Mumbai / India.
                            </Typography>

                            <Box
                                sx={{
                                    display: 'flex',
                                    gap: 1,
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    mb: 1,
                                }}
                            >
                                <Button
                                    variant="contained"
                                    onClick={handleLayoutReview}
                                    disabled={layoutAiLoading || rooms.length === 0}
                                    sx={{ borderRadius: 2, textTransform: 'none' }}
                                >
                                    {layoutAiLoading
                                        ? 'Reviewing Layout…'
                                        : 'Run AI Layout Review'}
                                </Button>
                                <Typography
                                    variant="caption"
                                    sx={{ color: 'text.secondary' }}
                                >
                                    Tip: for best results, place a few key fixtures in the layout
                                    (lights, sockets, AC, geyser, work areas) before running.
                                </Typography>
                            </Box>

                            {layoutAiError && (
                                <Typography
                                    variant="body2"
                                    sx={{ color: 'error.main', mb: 1 }}
                                >
                                    {layoutAiError}
                                </Typography>
                            )}

                            {layoutAiLoading && !layoutAiText && (
                                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                    AI is analysing your layout and design…
                                </Typography>
                            )}

                            {layoutAiText && (
                                <Box
                                    sx={{
                                        mt: 1,
                                        borderRadius: 2,
                                        border: '1px solid #e0e0e0',
                                        p: 2,
                                        backgroundColor: '#fafbff',
                                    }}
                                >
                                    <Typography
                                        variant="subtitle2"
                                        sx={{ fontWeight: 600, mb: 0.5 }}
                                    >
                                        Suggestions
                                    </Typography>
                                    <Typography
                                        variant="body2"
                                        sx={{ whiteSpace: 'pre-line', fontSize: '0.9rem' }}
                                    >
                                        {layoutAiText}
                                    </Typography>
                                </Box>
                            )}

                            {!layoutAiLoading && !layoutAiText && !layoutAiError && (
                                <Typography
                                    variant="body2"
                                    sx={{ color: 'text.secondary', mt: 1 }}
                                >
                                    No AI review has been run yet. Click “Run AI Layout Review” to
                                    generate suggestions.
                                </Typography>
                            )}
                        </Box>
                    )}
                </CardContent>
            </Card>

            {/* Client Summary Modal */}
            {clientSummaryOpen && (
                <Box
                    sx={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        width: '100vw',
                        height: '100vh',
                        bgcolor: 'rgba(0,0,0,0.35)',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        zIndex: 2000,
                        p: 2,
                    }}
                    onClick={() => setClientSummaryOpen(false)}
                >
                    <Card
                        sx={{ maxWidth: 600, width: '100%', maxHeight: '80vh', p: 2 }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
                            Client-Friendly Summary
                        </Typography>
                        {clientSummaryLoading ? (
                            <Typography>Generating summary…</Typography>
                        ) : clientSummaryError ? (
                            <Typography color="error">{clientSummaryError}</Typography>
                        ) : (
                            <Typography sx={{ whiteSpace: 'pre-line' }}>
                                {clientSummaryText}
                            </Typography>
                        )}
                        <Box mt={2} display="flex" justifyContent="flex-end">
                            <Button
                                variant="contained"
                                onClick={() => setClientSummaryOpen(false)}
                            >
                                Close
                            </Button>
                        </Box>
                    </Card>
                </Box>
            )}
        </Box>
    );
}
