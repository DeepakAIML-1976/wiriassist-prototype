'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, IconButton, Menu, MenuItem, Typography, Button } from '@mui/material';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import { supabase } from '@/lib/supabaseClient';

type UserSummary = {
    email: string | null;
};

export default function AuthHeaderRight() {
    const [user, setUser] = useState<UserSummary | null>(null);
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const router = useRouter();

    useEffect(() => {
        let mounted = true;

        (async () => {
            const { data, error } = await supabase.auth.getUser();
            if (!mounted) return;

            if (!error && data?.user) {
                setUser({ email: data.user.email ?? null });
            } else {
                setUser(null);
            }
        })();

        const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session?.user) {
                setUser({ email: session.user.email ?? null });
            } else {
                setUser(null);
            }
        });

        return () => {
            mounted = false;
            sub?.subscription.unsubscribe();
        };
    }, []);

    // When not logged in, we keep the header clean here.
    // Landing page already has Login / Sign Up buttons as you wanted.
    if (!user) {
        return null;
    }

    const open = Boolean(anchorEl);

    const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleMenuClose = () => setAnchorEl(null);

    const handleGoProjects = () => {
        handleMenuClose();
        router.push('/projects');
    };

    const handleLogout = async () => {
        handleMenuClose();
        await supabase.auth.signOut();
        router.push('/');
    };

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Button
                variant="text"
                size="small"
                onClick={handleGoProjects}
                sx={{ textTransform: 'none', color: '#ffffff', fontSize: '0.85rem' }}
            >
                Projects
            </Button>

            <IconButton
                size="small"
                onClick={handleMenuOpen}
                sx={{ color: '#ffffff' }}
            >
                <AccountCircleIcon fontSize="small" />
            </IconButton>

            <Menu
                anchorEl={anchorEl}
                open={open}
                onClose={handleMenuClose}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
                <MenuItem disabled>
                    <Typography variant="body2">
                        Hello{user.email ? `, ${user.email}` : ''}
                    </Typography>
                </MenuItem>
                <MenuItem onClick={handleGoProjects}>My Projects</MenuItem>
                <MenuItem onClick={handleLogout}>Logout</MenuItem>
            </Menu>
        </Box>
    );
}
