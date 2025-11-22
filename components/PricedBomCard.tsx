// components/PricedBomCard.tsx
'use client';

import { Card, CardContent, Typography, Box } from '@mui/material';
import type { DesignResult } from '@/lib/design-engine';
import {
  buildBomWithPricing,
  type BomItem,
} from '@/lib/bom-pricing';

type Props = {
  design: DesignResult | null;
};

export default function PricedBomCard({ design }: Props) {
  if (!design) return null;

  const { items, totalCostInr } = buildBomWithPricing(design);
  if (items.length === 0) return null;

  return (
    <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
      <CardContent>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          Bill of Materials – with Pricing (India, prototype)
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
          Approximate material list and cost in INR. Rates are static prototype
          values and must be verified with local suppliers.
        </Typography>

        <Box
          component="table"
          sx={{ width: '100%', borderSpacing: 0, fontSize: '0.85rem' }}
        >
          <Box component="thead" sx={{ backgroundColor: '#f3f4f6' }}>
            <Box component="tr">
              <Box component="th" sx={{ p: 0.5 }} align="left">
                Item
              </Box>
              <Box component="th" sx={{ p: 0.5 }} align="left">
                Unit
              </Box>
              <Box component="th" sx={{ p: 0.5 }} align="right">
                Qty
              </Box>
              <Box component="th" sx={{ p: 0.5 }} align="right">
                Rate (₹)
              </Box>
              <Box component="th" sx={{ p: 0.5 }} align="right">
                Amount (₹)
              </Box>
            </Box>
          </Box>
          <Box component="tbody">
            {items.map((item: BomItem) => (
              <Box
                component="tr"
                key={item.id}
                sx={{
                  '&:nth-of-type(even)': { backgroundColor: '#f9fafb' },
                }}
              >
                <Box component="td" sx={{ p: 0.5 }}>
                  {item.description}
                </Box>
                <Box component="td" sx={{ p: 0.5 }}>
                  {item.unit}
                </Box>
                <Box component="td" sx={{ p: 0.5 }} align="right">
                  {item.quantity}
                </Box>
                <Box component="td" sx={{ p: 0.5 }} align="right">
                  {item.unitPriceInr.toLocaleString('en-IN')}
                </Box>
                <Box component="td" sx={{ p: 0.5 }} align="right">
                  {item.totalPriceInr.toLocaleString('en-IN')}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <Box
          sx={{
            mt: 1.5,
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            Estimated Material Cost:{' '}
            <span>₹ {totalCostInr.toLocaleString('en-IN')}</span>
          </Typography>
        </Box>

        <Typography
          variant="caption"
          sx={{ display: 'block', mt: 1, color: 'text.secondary' }}
        >
          Note: Labour, taxes, overheads, brand selection and wastage are not
          included. This is a starting point for discussion, not a final quote.
        </Typography>
      </CardContent>
    </Card>
  );
}
