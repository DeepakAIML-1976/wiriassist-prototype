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

export default function SignupPage() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setInfo(null);

        if (!email || !password || !confirm) {
            setError('Please fill all fields.');
            return;
        }
        if (password !== confirm) {
            setError('Passwords do not match.');
            return;
        }
        if (password.length < 6) {
            setError('Password should be at least 6 characters.');
            return;
        }

        try {
            setLoading(true);
            const { error: signUpError } = await supabase.auth.signUp({
                email,
                password,
            });

            if (signUpError) {
                throw new Error(signUpError.message || 'Sign up failed');
            }

            // In many Supabase setups, email confirmation may be required.
            setInfo(
                'Sign up successful. If email confirmation is enabled, please check your inbox.'
            );

            // Redirect after a short delay
            setTimeout(() => {
                router.push('/auth/login');
            }, 1500);
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Sign up failed.');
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
                        Sign up for WiriAssist
                    </Typography>
                    <Typography
                        variant="body2"
                        sx={{ color: '#9ca3af', mb: 2 }}
                    >
                        Create an account with your email and password.
                    </Typography>

                    {error && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {error}
                        </Alert>
                    )}
                    {info && (
                        <Alert severity="success" sx={{ mb: 2 }}>
                            {info}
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
                        <TextField
                            label="Confirm password"
                            type="password"
                            size="small"
                            fullWidth
                            value={confirm}
                            onChange={(e) => setConfirm(e.target.value)}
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
                                    'linear-gradient(135deg, #22c55e 0%, #16a34a 40%, #15803d 100%)',
                                '&:hover': {
                                    background:
                                        'linear-gradient(135deg, #16a34a 0%, #15803d 60%, #15803d 100%)',
                                },
                            }}
                        >
                            {loading ? 'Creating account…' : 'Sign up'}
                        </Button>
                    </Box>

                    <Typography
                        variant="body2"
                        sx={{ mt: 2, color: '#9ca3af' }}
                    >
                        Already have an account?{' '}
                        <Button
                            component={NextLink}
                            href="/auth/login"
                            variant="text"
                            sx={{
                                textTransform: 'none',
                                p: 0,
                                minWidth: 0,
                                color: '#38bdf8',
                            }}
                        >
                            Log in
                        </Button>
                    </Typography>
                </CardContent>
            </Card>
        </Box>
    );
}
