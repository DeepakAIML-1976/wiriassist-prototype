'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import NextLink from 'next/link';
import {
    Box,
    Button,
    Card,
    CardContent,
    CircularProgress,
    Typography,
} from '@mui/material';
import { supabase } from '@/lib/supabaseClient';
import { DEMO_PROJECT_ID } from '@/config/demoProject';

type UserInfo = {
    email: string | null;
};

export default function DashboardPage() {
    const router = useRouter();
    const [user, setUser] = useState<UserInfo | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;

        const loadUser = async () => {
            try {
                const {
                    data: { user },
                } = await supabase.auth.getUser();

                if (!isMounted) return;

                if (user) {
                    setUser({ email: user.email ?? null });
                } else {
                    setUser(null);
                }
            } catch (err) {
                console.error('Error fetching user:', err);
                setUser(null);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        void loadUser();

        return () => {
            isMounted = false;
        };
    }, []);

    const handleLogout = async () => {
        await supabase.auth.signOut();
        router.push('/');
    };

    const demoConfigured = DEMO_PROJECT_ID !== 'DEMO_PROJECT_ID_NOT_SET';

    if (loading) {
        return (
            <Box
                sx={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: '#0f172a',
                }}
            >
                <CircularProgress />
            </Box>
        );
    }

    if (!user) {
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
                        maxWidth: 480,
                        width: '100%',
                        borderRadius: 3,
                        boxShadow: 6,
                        background:
                            'radial-gradient(circle at top left, #1f2937 0, #020617 55%, #020617 100%)',
                        border: '1px solid rgba(148,163,184,0.25)',
                    }}
                >
                    <CardContent sx={{ p: 3 }}>
                        <Typography
                            variant="h5"
                            sx={{ fontWeight: 600, mb: 1, color: '#f9fafb' }}
                        >
                            Not logged in
                        </Typography>
                        <Typography
                            variant="body2"
                            sx={{ color: '#9ca3af', mb: 2 }}
                        >
                            Please log in to access your dashboard.
                        </Typography>
                        <Button
                            component={NextLink}
                            href="/auth/login"
                            variant="contained"
                            sx={{
                                borderRadius: 999,
                                textTransform: 'none',
                                background:
                                    'linear-gradient(135deg, #38bdf8 0%, #0ea5e9 40%, #22c55e 100%)',
                            }}
                        >
                            Go to login
                        </Button>
                    </CardContent>
                </Card>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                bgcolor: '#0f172a',
                color: '#e5e7eb',
                px: 2,
                py: 6,
            }}
        >
            <Card
                sx={{
                    maxWidth: 1000,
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
                    {/* Left: Greeting & quick actions */}
                    <Box sx={{ flex: 1.4 }}>
                        <Typography
                            variant="overline"
                            sx={{ color: '#38bdf8', letterSpacing: 2 }}
                        >
                            WiriAssist · Dashboard
                        </Typography>

                        <Typography
                            variant="h4"
                            sx={{
                                fontWeight: 700,
                                mt: 1,
                                mb: 1,
                                color: '#f9fafb',
                            }}
                        >
                            Welcome back,
                        </Typography>
                        <Typography
                            variant="body1"
                            sx={{ color: '#cbd5f5', mb: 3 }}
                        >
                            {user.email}
                        </Typography>

                        <Typography
                            variant="body2"
                            sx={{ color: '#9ca3af', mb: 2 }}
                        >
                            From here you can jump into the demo project, or go back to the
                            landing page and create/select a project as usual. In a future
                            iteration this dashboard can list projects owned by your account.
                        </Typography>

                        <Box
                            sx={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 2,
                                alignItems: 'center',
                                mt: 2,
                            }}
                        >
                            {demoConfigured && (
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
                                        '&:hover': {
                                            background:
                                                'linear-gradient(135deg, #0ea5e9 0%, #22c55e 60%, #22c55e 100%)',
                                        },
                                    }}
                                >
                                    Open demo project
                                </Button>
                            )}

                            <Button
                                component={NextLink}
                                href="/"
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
                            >
                                Back to landing
                            </Button>

                            <Button
                                onClick={handleLogout}
                                variant="text"
                                sx={{
                                    textTransform: 'none',
                                    px: 2,
                                    fontSize: '0.9rem',
                                    color: '#f97373',
                                }}
                            >
                                Log out
                            </Button>
                        </Box>
                    </Box>

                    {/* Right: simple “coming soon” area */}
                    <Box
                        sx={{
                            flex: 1,
                            borderRadius: 2,
                            border: '1px solid rgba(148,163,184,0.35)',
                            background:
                                'radial-gradient(circle at top, rgba(56,189,248,0.15), transparent 60%)',
                            p: 2.5,
                        }}
                    >
                        <Typography
                            variant="subtitle1"
                            sx={{ fontWeight: 600, mb: 1.5, color: '#e5e7eb' }}
                        >
                            What this dashboard will grow into
                        </Typography>
                        <Typography
                            variant="body2"
                            sx={{ color: '#cbd5f5', mb: 1 }}
                        >
                            In next iterations we can:
                        </Typography>
                        <ul style={{ marginTop: 0, paddingLeft: '1.2rem', color: '#cbd5f5' }}>
                            <li>List your recent projects linked to your Supabase user.</li>
                            <li>Show BOM cost snapshots per project.</li>
                            <li>Display open AI suggestions or warnings.</li>
                            <li>Provide quick links to export PDFs for clients.</li>
                        </ul>
                    </Box>
                </CardContent>
            </Card>
        </Box>
    );
}
