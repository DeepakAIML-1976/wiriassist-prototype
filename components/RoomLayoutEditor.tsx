// components/RoomLayoutEditor.tsx
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  MenuItem,
  Select,
  Typography,
} from '@mui/material';
import { supabase } from '@/lib/supabaseClient';

type Room = {
  id: string;
  name: string;
  length_m: number;
  width_m: number;
};

// Base electrical element types the rest of the system understands
type BaseElementType = 'light' | 'socket' | 'switch';

// UI tool types: base + richer appliance/fan/breaker options
type ToolType =
  | BaseElementType
  | 'fan'
  | 'ac'
  | 'geyser'
  | 'appliance'
  | 'mcb'
  | 'db';

export type RoomElement = {
  type: BaseElementType; // underlying type for engine/compliance
  x: number;
  y: number;
  meta?: Record<string, any>; // holds device details like { device: 'fan' }
};

type Props = {
  rooms: Room[];
  // optional externally-controlled layouts (if parent wants to feed initial state)
  layouts?: Record<string, RoomElement[]>;
  // callback whenever the elements for a room change: onChange(roomId, elements)
  onChange?: (roomId: string, elements: RoomElement[]) => void;
};

const GRID_COLS = 10;
const GRID_ROWS = 6;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function RoomLayoutEditor({
  rooms,
  layouts: externalLayouts = {},
  onChange,
}: Props) {
  const [selectedRoomId, setSelectedRoomId] = useState<string | undefined>();
  const [layouts, setLayouts] = useState<Record<string, RoomElement[]>>(
    externalLayouts
  );
  const [selectedTool, setSelectedTool] = useState<ToolType>('light');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // toggle: if true, we persist layouts to Supabase (room_elements table)
  const usePersistence = true; // you can wire this to env if you like

  // keep internal layouts synced if parent passes external layouts later
  useEffect(() => {
    setLayouts((prev) => ({ ...prev, ...externalLayouts }));
  }, [externalLayouts]);

  // ensure room selected when rooms change
  useEffect(() => {
    if (rooms.length === 0) {
      setSelectedRoomId(undefined);
      return;
    }
    if (selectedRoomId && rooms.some((r) => r.id === selectedRoomId)) return;
    setSelectedRoomId(rooms[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms]);

  // elements for the currently selected room
  const elements = useMemo(() => {
    if (!selectedRoomId) return [];
    return layouts[selectedRoomId] ?? [];
  }, [layouts, selectedRoomId]);

  // ---------- Guarded onChange notifier to avoid infinite loops ----------
  const lastSentLayoutRef = useRef<Record<string, string>>({});

  useEffect(() => {
    if (!selectedRoomId) return;
    if (!onChange) return;

    const current = layouts[selectedRoomId] ?? [];
    let currentStr: string;
    try {
      currentStr = JSON.stringify(current);
    } catch {
      currentStr = String(current);
    }

    if (lastSentLayoutRef.current[selectedRoomId] === currentStr) {
      return;
    }

    lastSentLayoutRef.current[selectedRoomId] = currentStr;
    try {
      onChange(selectedRoomId, current);
    } catch (err) {
      console.error('onChange handler threw an error:', err);
    }
  }, [layouts, selectedRoomId, onChange]);
  // ---------------------------------------------------------------------

  // load from Supabase when selectedRoomId changes
  useEffect(() => {
    if (!selectedRoomId) return;
    if (!usePersistence) return;

    let cancelled = false;
    (async () => {
      setError(null);
      setMessage(null);
      setLoading(true);
      try {
        if (!UUID_RE.test(selectedRoomId)) {
          throw new Error('Invalid room id');
        }

        const { data, error } = await supabase
          .from('room_elements')
          .select('*')
          .eq('room_id', selectedRoomId);

        if (error) {
          throw new Error(error.message || 'Failed to load layout');
        }

        if (cancelled) return;

        const mapped: RoomElement[] =
          (data || []).map((row: any) => ({
            type: row.type as BaseElementType,
            x: Number(row.x),
            y: Number(row.y),
            meta: row.meta || undefined,
          })) ?? [];

        setLayouts((prev) => ({
          ...prev,
          [selectedRoomId]: mapped,
        }));
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Failed to load layout');
        console.error(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedRoomId, usePersistence]);

  const updateRoomElements = (roomId: string, newElements: RoomElement[]) => {
    setLayouts((prev) => {
      const next = { ...prev, [roomId]: newElements };
      return next;
    });
    // the guarded useEffect will call onChange if needed
  };

  const toolToElement = (
    tool: ToolType
  ): { type: BaseElementType; meta?: Record<string, any> } => {
    switch (tool) {
      case 'light':
        return { type: 'light' };
      case 'socket':
        return { type: 'socket' };
      case 'switch':
        return { type: 'switch' };
      case 'fan':
        return { type: 'light', meta: { device: 'fan' } };
      case 'ac':
        return { type: 'socket', meta: { device: 'ac' } };
      case 'geyser':
        return { type: 'socket', meta: { device: 'geyser' } };
      case 'appliance':
        return { type: 'socket', meta: { device: 'appliance' } };
      case 'mcb':
        return { type: 'switch', meta: { device: 'mcb' } };
      case 'db':
        return { type: 'switch', meta: { device: 'db' } };
      default:
        return { type: 'socket' };
    }
  };

  const handleCellClick = (x: number, y: number) => {
    setMessage(null);
    setError(null);
    if (!selectedRoomId) return;

    const cur = layouts[selectedRoomId] ?? [];
    const idx = cur.findIndex((el) => el.x === x && el.y === y);
    if (idx !== -1) {
      const copy = [...cur];
      copy.splice(idx, 1);
      updateRoomElements(selectedRoomId, copy);
    } else {
      const { type, meta } = toolToElement(selectedTool);
      updateRoomElements(selectedRoomId, [...cur, { type, x, y, meta }]);
    }
  };

  const handleSave = async () => {
    setMessage(null);
    setError(null);
    if (!selectedRoomId) {
      setError('Select a room before saving layout.');
      return;
    }

    const toSave = layouts[selectedRoomId] ?? [];

    if (!usePersistence) {
      setMessage('Layout saved for this session (in-memory).');
      console.log('In-memory layout for', selectedRoomId, toSave);
      return;
    }

    if (!UUID_RE.test(selectedRoomId)) {
      setError('Invalid room id. Cannot save.');
      return;
    }

    try {
      setSaving(true);

      // Simple strategy: delete existing elements for this room, then insert all
      const { error: delError } = await supabase
        .from('room_elements')
        .delete()
        .eq('room_id', selectedRoomId);

      if (delError) {
        throw new Error(delError.message || 'Failed to clear existing layout');
      }

      if (toSave.length > 0) {
        const payload = toSave.map((e) => ({
          room_id: selectedRoomId,
          type: e.type,
          x: Number(e.x),
          y: Number(e.y),
          meta: e.meta ?? {},
        }));

        const { error: insError } = await supabase
          .from('room_elements')
          .insert(payload);

        if (insError) {
          throw new Error(insError.message || 'Failed to save layout');
        }
      }

      setMessage('Layout saved to database.');
    } catch (err: any) {
      setError(err.message || 'Failed to save layout');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const renderCellContent = (x: number, y: number) => {
    const el = (layouts[selectedRoomId ?? ''] || []).find(
      (e) => e.x === x && e.y === y
    );
    if (!el) return null;

    const device = el.meta?.device as
      | 'fan'
      | 'ac'
      | 'geyser'
      | 'appliance'
      | 'mcb'
      | 'db'
      | undefined;

    let label = '';
    let bg = '';

    if (el.type === 'switch') {
      if (device === 'mcb') {
        label = 'MCB';
        bg = '#ffab91'; // orange-ish
      } else if (device === 'db') {
        label = 'DB';
        bg = '#b0bec5'; // grey
      } else {
        label = 'SW';
        bg = '#c5e1a5';
      }
    } else if (el.type === 'light') {
      if (device === 'fan') {
        label = 'F';
        bg = '#ffecb3';
      } else {
        label = 'L';
        bg = '#ffe082';
      }
    } else {
      // socket-based
      if (device === 'ac') {
        label = 'AC';
        bg = '#b3e5fc';
      } else if (device === 'geyser') {
        label = 'G';
        bg = '#b2dfdb';
      } else if (device === 'appliance') {
        label = 'AP';
        bg = '#d1c4e9';
      } else {
        label = 'S';
        bg = '#80deea';
      }
    }

    return (
      <Box
        sx={{
          width: 22,
          height: 22,
          borderRadius: '50%',
          fontSize: '0.7rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bg,
          border: '1px solid rgba(0,0,0,0.2)',
        }}
      >
        {label}
      </Box>
    );
  };

  const toolButton = (label: string, tool: ToolType) => (
    <Button
      variant={selectedTool === tool ? 'contained' : 'outlined'}
      size="small"
      onClick={() => setSelectedTool(tool)}
      sx={{ textTransform: 'none', borderRadius: 2 }}
    >
      {label}
    </Button>
  );

  return (
    <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
      <CardContent>
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          mb={2}
        >
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Room Layout (Prototype)
          </Typography>
        </Box>

        {rooms.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Add at least one room above to start designing the layout.
          </Typography>
        ) : (
          <>
            <Box
              display="flex"
              alignItems="center"
              gap={2}
              mb={2}
              flexWrap="wrap"
            >
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                Room:
              </Typography>

              <Select
                size="small"
                value={selectedRoomId ?? ''}
                onChange={(e) => setSelectedRoomId(e.target.value as string)}
                sx={{ minWidth: 200 }}
              >
                {rooms.map((r) => (
                  <MenuItem key={r.id} value={r.id}>
                    {r.name}
                  </MenuItem>
                ))}
              </Select>

              <Box flexGrow={1} />

              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                Tool:
              </Typography>

              {toolButton('Light', 'light')}
              {toolButton('Socket', 'socket')}
              {toolButton('Switch', 'switch')}
              {toolButton('Fan', 'fan')}
              {toolButton('AC', 'ac')}
              {toolButton('Geyser', 'geyser')}
              {toolButton('Appliance', 'appliance')}
              {toolButton('MCB', 'mcb')}
              {toolButton('DB', 'db')}

              <Button
                variant="contained"
                size="small"
                onClick={handleSave}
                disabled={saving || !selectedRoomId}
                sx={{ borderRadius: 2, textTransform: 'none', ml: 2 }}
              >
                {saving ? 'Saving…' : 'Save Layout'}
              </Button>
            </Box>

            {loading ? (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Loading layout…
              </Typography>
            ) : (
              <Box
                sx={{
                  borderRadius: 2,
                  border: '1px solid #e0e0e0',
                  backgroundColor: 'white',
                  padding: 1.5,
                  display: 'inline-block',
                }}
              >
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${GRID_COLS}, 32px)`,
                    gridTemplateRows: `repeat(${GRID_ROWS}, 32px)`,
                    gap: 0.5,
                  }}
                >
                  {Array.from({ length: GRID_ROWS }).map((_, row) =>
                    Array.from({ length: GRID_COLS }).map((_, col) => (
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
                          cursor: 'pointer',
                          '&:hover': { backgroundColor: '#f3f6fb' },
                        }}
                      >
                        {renderCellContent(col, row)}
                      </Box>
                    ))
                  )}
                </Box>
              </Box>
            )}

            <Typography
              variant="caption"
              sx={{ display: 'block', mt: 1, color: 'text.secondary' }}
            >
              Click on a cell to place or remove a symbol. Layout is a simplified
              grid for prototype. Appliance types (Fan, AC, Geyser, Appliance,
              MCB, DB) are stored as light/socket/switch points with extra
              metadata so future versions can compute dedicated loads and DB
              layouts.
            </Typography>
          </>
        )}

        {error && (
          <Typography variant="body2" sx={{ color: 'error.main', mt: 1 }}>
            {error}
          </Typography>
        )}
        {message && (
          <Typography variant="body2" sx={{ color: 'success.main', mt: 1 }}>
            {message}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
