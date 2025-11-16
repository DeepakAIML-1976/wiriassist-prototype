// lib/rules-india-mumbai.ts

export const indiaMumbaiRules = {
  region: 'IN-Mumbai',
  voltage: 230,
  lighting_wire_mm2: 1.5,
  socket_wire_mm2: 2.5,
  heavy_wire_mm2: 4.0,
  lighting_mcb_A: 10,
  socket_mcb_A: 16,
  max_lighting_circuit_w: 1000,
  max_socket_circuit_w: 3500,
  require_rcd_bathroom: true,
  lighting_lux: {
    living: 150,
    sleeping: 100,
    office: 300,
    wet: 150,
    other: 150,
  },
} as const;

export type IndiaMumbaiRules = typeof indiaMumbaiRules;
