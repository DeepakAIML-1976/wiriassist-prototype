'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import NextLink from 'next/link';
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    TextField,
    Typography,
} from '@mui/material';
import { supabase } from '@/lib/supabaseClient';

export default function LoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!email || !password) {
            setError('Please enter email and password.');
            return;
        }

        try {
            setLoading(true);
            const { error: signInError } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (signInError) {
                throw new Error(signInError.message || 'Login failed');
            }

            // ✅ After successful login, go to dashboard
            router.push('/dashboard');
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Login failed.');
        } finally {
            setLoading(false);
        }
    };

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
                    maxWidth: 420,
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
                        sx={{ fontWeight: 600, mb: 0.5, color: '#f9fafb' }}
                    >
                        Log in to WiriAssist
                    </Typography>
                    <Typography
                        variant="body2"
                        sx={{ color: '#9ca3af', mb: 2 }}
                    >
                        Use your email and password created via Sign up.
                    </Typography>

                    {error && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {error}
                        </Alert>
                    )}

                    <Box
                        component="form"
                        onSubmit={handleSubmit}
                        sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                    >

                        <TextField
                            label="Email"
                            type="email"
                            size="small"
                            fullWidth
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            InputLabelProps={{ style: { color: '#cbd5f5' } }}
                            InputProps={{
                                sx: {
                                    paddingTop: '12px',
                                    color: '#f9fafb',
                                    '& .MuiOutlinedInput-notchedOutline': {
                                        borderColor: 'rgba(148,163,184,0.4)',
                                    },
                                    '&:hover .MuiOutlinedInput-notchedOutline': {
                                        borderColor: '#38bdf8',
                                    },
                                    '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                        borderColor: '#22c55e',
                                    },
                                },
                            }}
                        />
                        <TextField
                            label="Password"
                            type="password"
                            size="small"
                            fullWidth
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            InputLabelProps={{ style: { color: '#cbd5f5' } }}
                            InputProps={{
                                sx: {
                                    paddingTop: '12px',
                                    color: '#f9fafb',
                                    '& .MuiOutlinedInput-notchedOutline': {
                                        borderColor: 'rgba(148,163,184,0.4)',
                                    },
                                    '&:hover .MuiOutlinedInput-notchedOutline': {
                                        borderColor: '#38bdf8',
                                    },
                                    '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                        borderColor: '#22c55e',
                                    },
                                },
                            }}
                        />

                        <Button
                            type="submit"
                            variant="contained"
                            disabled={loading}
                            sx={{
                                mt: 1,
                                borderRadius: 999,
                                textTransform: 'none',
                                py: 1,
                                background:
                                    'linear-gradient(135deg, #38bdf8 0%, #0ea5e9 40%, #22c55e 100%)',
                                '&:hover': {
                                    background:
                                        'linear-gradient(135deg, #0ea5e9 0%, #22c55e 60%, #22c55e 100%)',
                                },
                            }}
                        >
                            {loading ? 'Logging in…' : 'Log in'}
                        </Button>
                    </Box>

                    <Typography
                        variant="body2"
                        sx={{ mt: 2, color: '#9ca3af' }}
                    >
                        Don&apos;t have an account?{' '}
                        <Button
                            component={NextLink}
                            href="/auth/signup"
                            variant="text"
                            sx={{
                                textTransform: 'none',
                                p: 0,
                                minWidth: 0,
                                color: '#38bdf8',
                            }}
                        >
                            Sign up
                        </Button>
                    </Typography>

                    <Typography
                        variant="caption"
                        sx={{ display: 'block', mt: 2, color: '#6b7280' }}
                    >
                        Note: This prototype uses Supabase Auth. Check your email inbox for
                        any confirmation emails if configured.
                    </Typography>
                </CardContent>
            </Card>
        </Box>
    );
}
