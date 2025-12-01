// app/page.tsx
'use client';

import NextLink from 'next/link';
import { Box, Button, Card, CardContent, Typography } from '@mui/material';
import { DEMO_PROJECT_ID } from '@/config/demoProject';
import ContractorRegistrationDialog from '@/components/ContractorRegistrationDialog';
import React, { useState } from 'react';

const demoConfigured = DEMO_PROJECT_ID !== 'DEMO_PROJECT_ID_NOT_SET';

export default function LandingPage() {
    // moved hook inside component (hooks must not be at module scope)
    const [showContractorDialog, setShowContractorDialog] = useState(false);

    return (
        <Box
            sx={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: '#0f172a',
                color: '#e5e7eb',
                px: 2,
            }}
        >
            <Card
                sx={{
                    maxWidth: 900,
                    width: '100%',
                    borderRadius: 3,
                    boxShadow: 6,
                    background:
                        'radial-gradient(circle at top left, #1f2937 0, #020617 55%, #020617 100%)',
                    border: '1px solid rgba(148,163,184,0.25)',
                }}
            >
                <CardContent
                    sx={{
                        p: { xs: 3, md: 4 },
                        display: 'flex',
                        flexDirection: { xs: 'column', md: 'row' },
                        gap: 4,
                    }}
                >
                    {/* Left column: pitch */}
                    <Box sx={{ flex: 1.4 }}>
                        <Typography
                            variant="overline"
                            sx={{ color: '#38bdf8', letterSpacing: 2 }}
                        >
                            Prototype · Mumbai · Residential & Office
                        </Typography>

                        <Typography
                            variant="h3"
                            sx={{
                                fontWeight: 700,
                                mt: 1,
                                mb: 2,
                                color: '#f9fafb',
                                lineHeight: 1.2,
                            }}
                        >
                            AI-assisted electrical layout
                            <br />
                            for electricians & designers.
                        </Typography>

                        <Typography
                            variant="body1"
                            sx={{ color: '#cbd5f5', maxWidth: 520, mb: 3 }}
                        >
                            Sketch rooms, place fixtures, and get instant circuits, breaker
                            sizing, BOM and safety checks tuned for Indian (Mumbai) practice.
                            Built for freelance contractors, interior designers and
                            consultants who want a fast, safe starting point.
                        </Typography>

                        {/* Main CTAs + Auth buttons */}
                        <Box
                            sx={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 2,
                                alignItems: 'center',
                            }}
                        >
                            {demoConfigured ? (
                                <Button
                                    component={NextLink}
                                    href={`/projects/${DEMO_PROJECT_ID}/design`}
                                    variant="contained"
                                    sx={{
                                        borderRadius: 999,
                                        textTransform: 'none',
                                        px: 3,
                                        py: 1.1,
                                        fontSize: '0.95rem',
                                        fontWeight: 600,
                                        background:
                                            'linear-gradient(135deg, #38bdf8 0%, #0ea5e9 40%, #22c55e 100%)',
                                        boxShadow:
                                            '0 10px 30px rgba(56,189,248,0.4), 0 0 0 1px rgba(15,23,42,0.4)',
                                        '&:hover': {
                                            background:
                                                'linear-gradient(135deg, #0ea5e9 0%, #22c55e 60%, #22c55e 100%)',
                                        },
                                    }}
                                >
                                    Start demo project
                                </Button>
                            ) : (
                                <Button
                                    variant="contained"
                                    disabled
                                    sx={{
                                        borderRadius: 999,
                                        textTransform: 'none',
                                        px: 3,
                                        py: 1.1,
                                        fontSize: '0.95rem',
                                        fontWeight: 600,
                                        background: '#4b5563',
                                    }}
                                >
                                    Set NEXT_PUBLIC_DEMO_PROJECT_ID to enable demo
                                </Button>
                            )}

                            <Button
                                variant="outlined"
                                sx={{
                                    borderRadius: 999,
                                    textTransform: 'none',
                                    px: 3,
                                    py: 1.1,
                                    fontSize: '0.9rem',
                                    borderColor: 'rgba(148,163,184,0.6)',
                                    color: '#e5e7eb',
                                    '&:hover': {
                                        borderColor: '#e5e7eb',
                                        backgroundColor: 'rgba(15,23,42,0.6)',
                                    },
                                }}
                                href="mailto:you@example.com"
                            >
                                Book a walkthrough
                            </Button>

                            {/* NEW: Login & Signup */}
                            <Button
                                component={NextLink}
                                href="/auth/login"
                                variant="text"
                                sx={{
                                    textTransform: 'none',
                                    px: 2,
                                    fontSize: '0.9rem',
                                    color: '#e5e7eb',
                                    '&:hover': {
                                        backgroundColor: 'rgba(15,23,42,0.6)',
                                    },
                                }}
                            >
                                Log in
                            </Button>
                            <Button
                                component={NextLink}
                                href="/auth/signup"
                                variant="outlined"
                                sx={{
                                    borderRadius: 999,
                                    textTransform: 'none',
                                    px: 2.5,
                                    py: 0.8,
                                    fontSize: '0.9rem',
                                    borderColor: '#22c55e',
                                    color: '#bbf7d0',
                                    '&:hover': {
                                        borderColor: '#bbf7d0',
                                        backgroundColor: 'rgba(22,163,74,0.25)',
                                    },
                                }}
                            >
                                Sign up
                            </Button>
                            <Button
                                variant="outlined"
                                onClick={() => setShowContractorDialog(true)}
                                sx={{
                                    borderRadius: 999,
                                    textTransform: 'none',
                                    px: 2.5,
                                    py: 0.8,
                                    fontSize: '0.9rem',
                                    borderColor: '#22c55e',
                                    color: '#bbf7d0',
                                    '&:hover': {
                                        borderColor: '#bbf7d0',
                                        backgroundColor: 'rgba(22,163,74,0.25)',
                                    },
                                }}
                            >
                                Contractor Registration
                            </Button>
                            <ContractorRegistrationDialog open={showContractorDialog} onClose={() => setShowContractorDialog(false)} />
                        </Box>

                        <Typography
                            variant="caption"
                            sx={{ display: 'block', mt: 2, color: '#9ca3af' }}
                        >
                            Disclaimer: Prototype tool — final designs must be validated by a
                            licensed electrical engineer and local DISCOM rules.
                        </Typography>
                    </Box>

                    {/* Right column: feature bullets */}
                    <Box
                        suppressHydrationWarning
                        sx={{
                            flex: 1,
                            borderRadius: 2,
                            border: '1px solid rgba(148,163,184,0.35)',
                            background:
                                'radial-gradient(circle at top, rgba(56,189,248,0.20), transparent 55%)',
                            p: 2.5,
                        }}
                    >
                        <Typography
                            variant="subtitle1"
                            sx={{ fontWeight: 600, mb: 1.5, color: '#e5e7eb' }}
                        >
                            What this demo shows
                        </Typography>

                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.4 }}>
                            <FeatureLine
                                title="Room-based load & circuit suggestions"
                                body="Define BED, LIVING, KITCHEN, etc. The engine maps fixtures and sockets into lighting & power circuits with suggested breakers."
                            />
                            <FeatureLine
                                title="Drag-and-drop wiring layout"
                                body="Place lights, fans, sockets, switches and DB symbols on a simple grid per room."
                            />
                            <FeatureLine
                                title="Compliance hints for India"
                                body="Prototype checks for wet-area safety, circuit separation and overload risk with explainable AI rule helper."
                            />
                            <FeatureLine
                                title="AI design copilot"
                                body='Ask questions like "Can I add one more AC?" or "Why this breaker size?" and get context-aware answers.'
                            />
                            <FeatureLine
                                title="Client-friendly summary"
                                body="Generate a non-technical explanation suitable for homeowners or interior designers, ready to paste into proposals."
                            />
                        </Box>
                    </Box>
                </CardContent>
            </Card>
        </Box>
    );
}

type FeatureLineProps = {
    title: string;
    body: string;
};

function FeatureLine({ title, body }: FeatureLineProps) {
    return (
        <Box>
            <Typography
                variant="body2"
                sx={{ fontWeight: 600, color: '#f9fafb', mb: 0.3 }}
            >
                • {title}
            </Typography>
            <Typography
                variant="body2"
                sx={{ color: '#cbd5f5', fontSize: '0.85rem' }}
            >
                {body}
            </Typography>
        </Box>
    );
}
