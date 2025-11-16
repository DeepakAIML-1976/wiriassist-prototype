// components/RoomWiringPreview.tsx
'use client';

import { useMemo, useState } from 'react';
import { Box, Card, CardContent, MenuItem, Select, Typography } from '@mui/material';

type Room = {
  id: string;
  name: string;
  length_m: number;
  width_m: number;
};

type RoomElement = {
  type: 'light' | 'socket' | 'switch';
  x: number;
  y: number;
  meta?: Record<string, any>;
};

type Props = {
  rooms: Room[];
  layouts: Record<string, RoomElement[]>;
};

const GRID_COLS = 10;
const GRID_ROWS = 6;
const CELL = 32;
const GAP = 4;

type NodeType = 'light' | 'socket' | 'switch';

type Node = {
  id: string;
  type: NodeType;
  x: number; // grid col
  y: number; // grid row
};

type EdgeKind = 'control' | 'power';

type Edge = {
  from: Node;
  to: Node;
  kind: EdgeKind;
};

function gridToPixelX(col: number) {
  return col * (CELL + GAP) + CELL / 2;
}
function gridToPixelY(row: number) {
  return row * (CELL + GAP) + CELL / 2;
}

export default function RoomWiringPreview({ rooms, layouts }: Props) {
  const [selectedRoomId, setSelectedRoomId] = useState<string | undefined>(
    () => rooms[0]?.id
  );

  const effectiveRoomId = useMemo(() => {
    if (!selectedRoomId && rooms.length > 0) return rooms[0].id;
    if (selectedRoomId && rooms.some((r) => r.id === selectedRoomId)) {
      return selectedRoomId;
    }
    return rooms[0]?.id;
  }, [selectedRoomId, rooms]);

  const { nodes, edges } = useMemo(() => {
    const els = layouts[effectiveRoomId ?? ''] ?? [];
    const lights: Node[] = [];
    const sockets: Node[] = [];
    const switches: Node[] = [];

    let lightIndex = 1;
    let socketIndex = 1;
    let switchIndex = 1;

    for (const e of els) {
      if (e.type === 'light') {
        lights.push({ id: `L${lightIndex++}`, type: 'light', x: e.x, y: e.y });
      } else if (e.type === 'socket') {
        sockets.push({ id: `S${socketIndex++}`, type: 'socket', x: e.x, y: e.y });
      } else if (e.type === 'switch') {
        switches.push({ id: `SW${switchIndex++}`, type: 'switch', x: e.x, y: e.y });
      }
    }

    const edges: Edge[] = [];

    // Control wiring: connect each switch to its nearest light
    const manhattan = (a: Node, b: Node) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

    for (const sw of switches) {
      if (lights.length === 0) continue;
      const nearest = [...lights].sort((a, b) => manhattan(sw, a) - manhattan(sw, b))[0];
      edges.push({ from: sw, to: nearest, kind: 'control' });
    }

    // Power wiring: daisy-chain sockets by position
    if (sockets.length > 1) {
      const ordered = [...sockets].sort((a, b) =>
        a.y === b.y ? a.x - b.x : a.y - b.y
      );
      for (let i = 1; i < ordered.length; i++) {
        edges.push({ from: ordered[i - 1], to: ordered[i], kind: 'power' });
      }
    }

    return { nodes: [...lights, ...sockets, ...switches], edges };
  }, [effectiveRoomId, layouts]);

  const widthPx =
    GRID_COLS * CELL + (GRID_COLS - 1) * GAP;
  const heightPx =
    GRID_ROWS * CELL + (GRID_ROWS - 1) * GAP;

  const currentRoomName =
    rooms.find((r) => r.id === effectiveRoomId)?.name ?? '—';

  return (
    <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
      <CardContent>
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          mb={2}
          flexWrap="wrap"
          gap={1}
        >
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Wiring Preview (Prototype)
          </Typography>

          <Box display="flex" alignItems="center" gap={1}>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              Room:
            </Typography>
            <Select
              size="small"
              value={effectiveRoomId ?? ''}
              onChange={(e) => setSelectedRoomId(e.target.value as string)}
              sx={{ minWidth: 200 }}
            >
              {rooms.map((r) => (
                <MenuItem key={r.id} value={r.id}>
                  {r.name}
                </MenuItem>
              ))}
            </Select>
          </Box>
        </Box>

        {nodes.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            No layout elements found for room <strong>{currentRoomName}</strong>.
            Place lights, sockets and switches in the Room Layout editor to see
            wiring paths here.
          </Typography>
        ) : (
          <>
            <Box
              sx={{
                position: 'relative',
                borderRadius: 2,
                border: '1px solid #e0e0e0',
                backgroundColor: 'white',
                padding: 1.5,
                display: 'inline-block',
              }}
            >
              {/* Grid */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${GRID_COLS}, ${CELL}px)`,
                  gridTemplateRows: `repeat(${GRID_ROWS}, ${CELL}px)`,
                  gap: `${GAP}px`,
                }}
              >
                {Array.from({ length: GRID_ROWS }).map((_, row) =>
                  Array.from({ length: GRID_COLS }).map((_, col) => {
                    const node = nodes.find((n) => n.x === col && n.y === row);
                    const label =
                      node?.type === 'light'
                        ? 'L'
                        : node?.type === 'socket'
                        ? 'S'
                        : node?.type === 'switch'
                        ? 'SW'
                        : '';
                    const bg =
                      node?.type === 'light'
                        ? '#ffe082'
                        : node?.type === 'socket'
                        ? '#80deea'
                        : node?.type === 'switch'
                        ? '#c5e1a5'
                        : 'transparent';
                    return (
                      <Box
                        key={`${col}-${row}`}
                        sx={{
                          width: CELL,
                          height: CELL,
                          borderRadius: 0.75,
                          border: '1px dashed #cfd8dc',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.7rem',
                          backgroundColor: bg,
                        }}
                      >
                        {label}
                      </Box>
                    );
                  })
                )}
              </Box>

              {/* Wiring overlay */}
              <Box
                component="svg"
                viewBox={`0 0 ${widthPx} ${heightPx}`}
                sx={{
                  position: 'absolute',
                  top: 1.5,
                  left: 1.5,
                  pointerEvents: 'none',
                  width: widthPx,
                  height: heightPx,
                  overflow: 'visible',
                }}
              >
                {edges.map((edge, idx) => {
                  const x1 = gridToPixelX(edge.from.x);
                  const y1 = gridToPixelY(edge.from.y);
                  const x2 = gridToPixelX(edge.to.x);
                  const y2 = gridToPixelY(edge.to.y);

                  const stroke =
                    edge.kind === 'control'
                      ? '#1976d2' // blue for control
                      : '#ef6c00'; // orange for power

                  return (
                    <line
                      key={idx}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={stroke}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  );
                })}
              </Box>
            </Box>

            <Typography
              variant="caption"
              sx={{ display: 'block', mt: 1, color: 'text.secondary' }}
            >
              Lines show prototype wiring paths: blue = switch-to-light control,
              orange = socket power loop. Layout is symbolic (not to scale) and
              should be refined by the electrician in final drawings.
            </Typography>
          </>
        )}
      </CardContent>
    </Card>
  );
}
