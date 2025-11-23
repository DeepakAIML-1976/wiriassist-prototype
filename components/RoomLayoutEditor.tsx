// components/RoomLayoutEditor.tsx
'use client';

import { useMemo, useState } from 'react';
import {
    Box,
    Button,
    Card,
    CardContent,
    MenuItem,
    Select,
    Typography,
} from '@mui/material';

export type RoomElement = {
    type: 'light' | 'socket' | 'switch';
    x: number; // grid column
    y: number; // grid row
    meta?: {
        device?: string; // e.g. 'fan', 'ac', 'geyser', 'appliance', 'mcb', 'db', 'tube', 'exhaust', 'tv', 'router'
        [key: string]: any;
    };
};

type Room = {
    id: string;
    name: string;
    length_m: number;
    width_m: number;
};

type Props = {
    rooms: Room[];
    layouts: Record<string, RoomElement[]>;
    onChange: (roomId: string, elements: RoomElement[]) => void;
};

// Grid settings (same as preview)
const GRID_COLS = 10;
const GRID_ROWS = 6;

type ToolId =
    | 'light'
    | 'tube'
    | 'fan'
    | 'exhaust'
    | 'socket6'
    | 'socket16'
    | 'ac'
    | 'geyser'
    | 'tv'
    | 'router'
    | 'switch'
    | 'mcb'
    | 'db'
    | 'erase';

type ToolConfig = {
    id: ToolId;
    label: string;
    symbol: string;
};

const TOOLS: ToolConfig[] = [
    { id: 'light', label: 'Ceiling Light', symbol: '💡' },
    { id: 'tube', label: 'Tube Light', symbol: '📏' },
    { id: 'fan', label: 'Fan', symbol: '🌀' },
    { id: 'exhaust', label: 'Exhaust', symbol: '🌪' },
    { id: 'socket6', label: 'Socket 6A', symbol: '🔌' },
    { id: 'socket16', label: 'Socket 16A', symbol: '🔌⚡' },
    { id: 'ac', label: 'AC Point', symbol: '❄' },
    { id: 'geyser', label: 'Geyser', symbol: '🚿' },
    { id: 'tv', label: 'TV Point', symbol: '📺' },
    { id: 'router', label: 'WiFi Router', symbol: '📡' },
    { id: 'switch', label: 'Switch', symbol: 'SW' },
    { id: 'mcb', label: 'MCB', symbol: 'MCB' },
    { id: 'db', label: 'DB', symbol: 'DB' },
    { id: 'erase', label: 'Erase', symbol: '⛔' },
];

/**
 * Convert the selected tool into a RoomElement to place at (col, row).
 * We keep device strings aligned with BOM & wiring preview.
 */
function toolToElement(
    tool: ToolId,
    x: number,
    y: number
): RoomElement | null {
    switch (tool) {
        // LIGHT FAMILY
        case 'light':
            // Ceiling light – 💡 12W
            return { type: 'light', x, y, meta: { device: undefined } };
        case 'tube':
            // Tube light – 📏 20W
            return { type: 'light', x, y, meta: { device: 'tube' } };
        case 'fan':
            // Fan – 🌀 75W
            return { type: 'light', x, y, meta: { device: 'fan' } };
        case 'exhaust':
            // Exhaust – 🌪 40W
            return { type: 'light', x, y, meta: { device: 'exhaust' } };

        // SOCKET FAMILY
        case 'socket6':
            // 6A socket – 🔌 100W (generic)
            return { type: 'socket', x, y, meta: { device: undefined } };
        case 'socket16':
            // 16A / heavy – 🔌⚡ 2kW, reuse 'appliance' for heavy load
            return { type: 'socket', x, y, meta: { device: 'appliance' } };
        case 'ac':
            // AC point – ❄ 1.5kW
            return { type: 'socket', x, y, meta: { device: 'ac' } };
        case 'geyser':
            // Geyser – 🚿 2kW
            return { type: 'socket', x, y, meta: { device: 'geyser' } };
        case 'tv':
            // TV point – 📺
            return { type: 'socket', x, y, meta: { device: 'tv' } };
        case 'router':
            // WiFi router – 📡
            return { type: 'socket', x, y, meta: { device: 'router' } };

        // SWITCH / PROTECTION FAMILY
        case 'switch':
            return { type: 'switch', x, y, meta: { device: undefined } };
        case 'mcb':
            return { type: 'switch', x, y, meta: { device: 'mcb' } };
        case 'db':
            return { type: 'switch', x, y, meta: { device: 'db' } };

        case 'erase':
        default:
            return null;
    }
}

/**
 * Map a RoomElement to emoji / text + background colour.
 * This matches the wiring preview’s emoji scheme.
 */
function elementToVisual(
    el?: RoomElement
): { label: string; bg: string } {
    if (!el) return { label: '', bg: 'transparent' };
    const device = el.meta?.device as string | undefined;

    if (el.type === 'switch') {
        if (device === 'mcb') return { label: 'MCB', bg: '#ffab91' };
        if (device === 'db') return { label: 'DB', bg: '#b0bec5' };
        return { label: 'SW', bg: '#c5e1a5' };
    }

    if (el.type === 'light') {
        if (device === 'fan') return { label: '🌀', bg: '#fff3e0' };
        if (device === 'tube') return { label: '📏', bg: '#e3f2fd' };
        if (device === 'exhaust') return { label: '🌪', bg: '#ede7f6' };
        return { label: '💡', bg: '#fff9c4' }; // default ceiling light
    }

    if (el.type === 'socket') {
        if (device === 'ac') return { label: '❄', bg: '#b3e5fc' };
        if (device === 'geyser') return { label: '🚿', bg: '#b2dfdb' };
        if (device === 'appliance') return { label: '🔌⚡', bg: '#ffe0b2' };
        if (device === 'tv') return { label: '📺', bg: '#d1c4e9' };
        if (device === 'router' || device === 'wifi')
            return { label: '📡', bg: '#c5cae9' };
        return { label: '🔌', bg: '#80deea' }; // generic 6A socket
    }

    return { label: '', bg: 'transparent' };
}

export default function RoomLayoutEditor({
    rooms,
    layouts,
    onChange,
}: Props) {
    const [selectedRoomId, setSelectedRoomId] = useState<string | undefined>(
        () => rooms[0]?.id
    );
    const [selectedTool, setSelectedTool] = useState<ToolId>('light');

    const effectiveRoomId = useMemo(() => {
        if (!selectedRoomId && rooms.length > 0) return rooms[0].id;
        if (selectedRoomId && rooms.some((r) => r.id === selectedRoomId)) {
            return selectedRoomId;
        }
        return rooms[0]?.id;
    }, [selectedRoomId, rooms]);

    const activeLayout: RoomElement[] = useMemo(() => {
        if (!effectiveRoomId) return [];
        return layouts[effectiveRoomId] || [];
    }, [effectiveRoomId, layouts]);

    const handleCellClick = (x: number, y: number) => {
        if (!effectiveRoomId) return;

        // Remove anything already in this cell
        const existingFiltered = activeLayout.filter(
            (el) => el.x !== x || el.y !== y
        );

        if (selectedTool === 'erase') {
            onChange(effectiveRoomId, existingFiltered);
            return;
        }

        const newEl = toolToElement(selectedTool, x, y);
        if (!newEl) {
            onChange(effectiveRoomId, existingFiltered);
            return;
        }

        onChange(effectiveRoomId, [...existingFiltered, newEl]);
    };

    const currentRoomName =
        rooms.find((r) => r.id === effectiveRoomId)?.name ?? '—';

    return (
        <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
            <CardContent>
                {/* Header */}
                <Box
                    display="flex"
                    justifyContent="space-between"
                    alignItems="center"
                    mb={2}
                    flexWrap="wrap"
                    gap={1}
                >
                    <Box>
                        <Typography variant="h6" sx={{ fontWeight: 600 }}>
                            Room Layout Editor
                        </Typography>
                        <Typography
                            variant="body2"
                            sx={{ color: 'text.secondary' }}
                        >
                            Click on the grid to place fixtures and points. These layouts
                            drive the wiring preview, BOM and AI suggestions.
                        </Typography>
                    </Box>

                    <Box display="flex" alignItems="center" gap={1}>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            Room:
                        </Typography>
                        <Select
                            size="small"
                            value={effectiveRoomId ?? ''}
                            onChange={(e) =>
                                setSelectedRoomId(e.target.value as string)
                            }
                            sx={{ minWidth: 180 }}
                        >
                            {rooms.map((r) => (
                                <MenuItem key={r.id} value={r.id}>
                                    {r.name}
                                </MenuItem>
                            ))}
                        </Select>
                    </Box>
                </Box>

                {rooms.length === 0 ? (
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        Add a room above to start placing fixtures.
                    </Typography>
                ) : (
                    <Box
                        sx={{
                            display: 'grid',
                            // Left: layout grid, Right: tools/legend
                            gridTemplateColumns: {
                                xs: '1fr',
                                md: 'minmax(0, 1.7fr) minmax(320px, 1.1fr)',
                                lg: 'minmax(0, 2fr) minmax(360px, 1.2fr)',
                            },
                            gap: 3,
                            alignItems: 'flex-start',
                        }}
                    >
                        {/* Grid */}
                        <Box
                            sx={{
                                borderRadius: 2,
                                border: '1px solid #e0e0e0',
                                padding: 1.5,
                                backgroundColor: 'white',
                                display: 'inline-block',
                            }}
                        >
                            <Typography
                                variant="subtitle2"
                                sx={{ mb: 1, fontWeight: 600 }}
                            >
                                Layout – {currentRoomName}
                            </Typography>
                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: `repeat(${GRID_COLS}, 32px)`,
                                    gridTemplateRows: `repeat(${GRID_ROWS}, 32px)`,
                                    gap: '4px',
                                }}
                            >
                                {Array.from({ length: GRID_ROWS }).map((_, row) =>
                                    Array.from({ length: GRID_COLS }).map((_, col) => {
                                        const el = activeLayout.find(
                                            (e) => e.x === col && e.y === row
                                        );
                                        const { label, bg } = elementToVisual(el);

                                        return (
                                            <Box
                                                key={`${col}-${row}`}
                                                onClick={() => handleCellClick(col, row)}
                                                sx={{
                                                    width: 32,
                                                    height: 32,
                                                    borderRadius: 0.75,
                                                    border: '1px dashed #cfd8dc',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontSize: label ? '1.1rem' : '0.8rem',
                                                    backgroundColor: bg,
                                                    cursor: 'pointer',
                                                    '&:hover': {
                                                        borderColor: '#90caf9',
                                                        boxShadow: '0 0 0 1px rgba(25, 118, 210, 0.25)',
                                                    },
                                                }}
                                            >
                                                {label}
                                            </Box>
                                        );
                                    })
                                )}
                            </Box>
                            <Typography
                                variant="caption"
                                sx={{ display: 'block', mt: 1, color: 'text.secondary' }}
                            >
                                Click cells to place symbols. Use “Erase ⛔” to clear a
                                cell. Layout is symbolic (not to scale).
                            </Typography>
                        </Box>

                        {/* Tools / Legend */}
                        <Box
                            sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 2,
                                maxHeight: 420,
                                // allow scroll if content taller than card
                                overflowY: 'auto',
                                pr: 1,
                            }}
                        >
                            <Typography
                                variant="subtitle2"
                                sx={{ fontWeight: 600 }}
                            >
                                Tools &amp; Legend
                            </Typography>

                            {/* Tools */}
                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                                    gap: 1,
                                }}
                            >
                                {TOOLS.map((tool) => (
                                    <Button
                                        key={tool.id}
                                        variant={
                                            selectedTool === tool.id ? 'contained' : 'outlined'
                                        }
                                        size="small"
                                        onClick={() => setSelectedTool(tool.id)}
                                        sx={{
                                            borderRadius: 999,
                                            textTransform: 'none',
                                            paddingInline: 1.25,
                                            minWidth: 0,
                                            justifyContent: 'flex-start',
                                            fontSize: '0.8rem',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        <span style={{ marginRight: 6 }}>{tool.symbol}</span>
                                        {tool.label}
                                    </Button>
                                ))}
                            </Box>

                            {/* Legend */}
                            <Box
                                sx={{
                                    fontSize: '0.8rem',
                                    color: 'text.secondary',
                                    mt: 1,
                                }}
                            >
                                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                                    Fixture defaults (prototype):
                                </Typography>
                                <ul style={{ paddingLeft: '1.2rem', margin: 0 }}>
                                    <li>💡 Ceiling Light – 12W</li>
                                    <li>📏 Tube Light – 20W</li>
                                    <li>🌀 Fan – 75W</li>
                                    <li>❄ AC – ~1.5kW</li>
                                    <li>🔌 Socket 6A – ~100W (general)</li>
                                    <li>🔌⚡ Socket 16A / heavy – ~2kW</li>
                                    <li>🚿 Geyser – ~2kW</li>
                                    <li>🌪 Exhaust – 40W</li>
                                    <li>📺 TV point – low load (ignored for now)</li>
                                    <li>📡 WiFi router – low load (ignored for now)</li>
                                    <li>SW Switch, MCB, DB – protection / control only</li>
                                </ul>
                                <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
                                    Exact load calculations are approximated in the prototype
                                    design engine and should be refined project-wise.
                                </Typography>
                            </Box>
                        </Box>
                    </Box>
                )}
            </CardContent>
        </Card>
    );
}
