// app/dashboard/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import NextLink from 'next/link';
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    MenuItem,
    TextField,
    Typography,
} from '@mui/material';
import { supabase } from '@/lib/supabaseClient';
import { DEMO_PROJECT_ID } from '@/config/demoProject';

type UserInfo = {
    id: string;
    email: string | null;
};

type Project = {
    id: string;
    name: string;
    type: string | null;
    city: string | null;
    country: string | null;
    standard: string | null;
    created_at: string;
    owner_user_id: string | null;
};

export default function DashboardPage() {
    const router = useRouter();
    const [user, setUser] = useState<UserInfo | null>(null);
    const [loadingUser, setLoadingUser] = useState(true);

    const [projects, setProjects] = useState<Project[]>([]);
    const [loadingProjects, setLoadingProjects] = useState(false);
    const [projectsError, setProjectsError] = useState<string | null>(null);

    const demoConfigured = DEMO_PROJECT_ID !== 'DEMO_PROJECT_ID_NOT_SET';

    // ---- New Project dialog state ----
    const [newDialogOpen, setNewDialogOpen] = useState(false);
    const [newName, setNewName] = useState('');
    const [newType, setNewType] = useState<'res_2bhk' | 'small_office' | 'warehouse'>(
        'res_2bhk'
    );

    // NOTE: keep city as string to avoid changing your current projects table format.
    // We populate this string from the locations.city_name values.
    const [newCity, setNewCity] = useState('');
    const [newCountry, setNewCountry] = useState('India');
    const [newStandard, setNewStandard] = useState('IS');
    const [creatingProject, setCreatingProject] = useState(false);
    const [newProjectError, setNewProjectError] = useState<string | null>(null);

    // NEW: locations list for dropdown
    const [locations, setLocations] = useState<{ id: number; city_name: string }[]>([]);

    // Friendly label helper for project.type codes
    const displayProjectType = (typeValue?: string | null) => {
        if (!typeValue) return 'Project';

        // common mappings (extend as needed)
        const map: Record<string, string> = {
            res_2bhk: 'Residential – 2BHK',
            small_office: 'Small Office',
            warehouse: 'Warehouse',
            large_office: 'Large Office',
            res_3bhk: 'Residential – 3BHK',
        };

        if (map[typeValue]) return map[typeValue];

        // fallback: turn snake/kebab/space case into Title Case
        const cleaned = String(typeValue)
            .replace(/[-_]/g, ' ')
            .replace(/\b\w/g, (m) => m.toUpperCase());
        return cleaned;
    };

    useEffect(() => {
        let isMounted = true;

        const loadUserAndProjects = async () => {
            try {
                setLoadingUser(true);
                setProjectsError(null);

                // 1) Get current user from Supabase Auth
                const {
                    data: { user },
                    error: userError,
                } = await supabase.auth.getUser();

                if (!isMounted) return;

                if (userError) {
                    console.error('Error fetching user:', userError);
                    setUser(null);
                    return;
                }

                if (!user) {
                    setUser(null);
                    return;
                }

                const u: UserInfo = {
                    id: user.id,
                    email: user.email ?? null,
                };
                setUser(u);

                // 2) Load this user's projects
                setLoadingProjects(true);

                const { data, error } = await supabase
                    .from('projects')
                    .select('*')
                    .eq('owner_user_id', user.id)
                    .order('created_at', { ascending: false });

                if (error) {
                    console.error('Error fetching projects:', error);
                    setProjects([]);
                    setProjectsError(
                        error.message || 'Failed to load your projects. Please try again.'
                    );
                } else {
                    setProjects((data || []) as Project[]);
                }

                // 3) NEW: load available locations for city dropdown
                const { data: locData, error: locError } = await supabase
                    .from('locations')
                    .select('id, city_name')
                    .order('city_name', { ascending: true });

                if (locError) {
                    console.warn('Could not load locations for dropdown:', locError.message);
                    // keep locations empty — fallback existing UI
                } else if (isMounted && locData) {
                    setLocations(locData);
                    // If user hasn't selected city yet, optionally pick first
                    if (!newCity && locData.length > 0) {
                        setNewCity(locData[0].city_name);
                    }
                }
            } catch (err: any) {
                console.error('Unexpected error loading dashboard:', err);
                if (isMounted) {
                    setProjects([]);
                    setProjectsError(
                        err?.message || 'Unexpected error loading dashboard data.'
                    );
                }
            } finally {
                if (isMounted) {
                    setLoadingUser(false);
                    setLoadingProjects(false);
                }
            }
        };

        void loadUserAndProjects();

        return () => {
            isMounted = false;
        };
    }, []); // keep existing deps

    const handleLogout = async () => {
        await supabase.auth.signOut();
        router.push('/');
    };

    // ---- New Project dialog handlers ----

    const openNewProjectDialog = () => {
        setNewProjectError(null);
        setNewName('');
        setNewType('res_2bhk');
        setNewCity(locations.length ? locations[0].city_name : '');
        setNewCountry('India');
        setNewStandard('IS');
        setNewDialogOpen(true);
    };

    const closeNewProjectDialog = () => {
        if (creatingProject) return;
        setNewDialogOpen(false);
    };

    const handleCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        setNewProjectError(null);

        if (!newName.trim()) {
            setNewProjectError('Please enter a project name.');
            return;
        }

        try {
            setCreatingProject(true);

            // Ensure user is still available
            const {
                data: { user },
                error: userError,
            } = await supabase.auth.getUser();

            if (userError || !user) {
                throw new Error('You must be logged in to create a project.');
            }

            const { data, error } = await supabase
                .from('projects')
                .insert({
                    name: newName.trim(),
                    type: newType,
                    // keep storing the city as text (city_name) to avoid DB schema changes
                    city: newCity?.trim() || null,
                    country: newCountry.trim() || null,
                    standard: newStandard.trim() || null,
                    owner_user_id: user.id,
                })
                .select('*')
                .single();

            if (error) {
                console.error('Error creating project:', error);
                throw new Error(error.message || 'Failed to create project.');
            }

            const created = data as Project;

            // Update local list
            setProjects((prev) => [created, ...prev]);

            // Close dialog
            setNewDialogOpen(false);

            // SAFE: log created project and avoid automatic navigation to an unknown route
            console.log('Project created successfully:', created);

            // OPTIONAL: if you want to auto-open design, ensure the route exists and uncomment:
            // try {
            //   await router.push(`/projects/${created.id}/design`);
            // } catch (navErr) {
            //   console.error('Navigation failed — staying on dashboard:', navErr);
            // }

        } catch (err: any) {
            console.error(err);
            setNewProjectError(err.message || 'Failed to create project.');
        } finally {
            setCreatingProject(false);
        }
    };

    // ---------- Loading state ----------
    if (loadingUser) {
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

    // ---------- Not logged in ----------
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

    // ---------- Logged in: main dashboard ----------
    return (
        <>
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
                        maxWidth: 1100,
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
                        <Box sx={{ flex: 1.2 }}>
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
                                From here you can jump into the demo project, or into projects owned
                                by your account. In future iterations this dashboard can also show
                                BOM summaries, open warnings and client-ready exports.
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
                                    component={NextLink}
                                    href="/dashboard"
                                    variant="text"
                                    sx={{
                                        textTransform: 'none',
                                        px: 2,
                                        fontSize: '0.9rem',
                                        color: '#38bdf8',
                                    }}
                                >
                                    Back to Dashboard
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

                        {/* Right: Your Projects */}
                        <Box
                            sx={{
                                flex: 1.3,
                                borderRadius: 2,
                                border: '1px solid rgba(148,163,184,0.35)',
                                background:
                                    'radial-gradient(circle at top, rgba(56,189,248,0.15), transparent 60%)',
                                p: 2.5,
                            }}
                        >
                            {/* Header row with title + New Project button */}
                            <Box
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    mb: 1,
                                }}
                            >
                                <Typography
                                    variant="subtitle1"
                                    sx={{ fontWeight: 600, color: '#e5e7eb' }}
                                >
                                    Your Projects
                                </Typography>

                                <Button
                                    variant="contained"
                                    size="small"
                                    onClick={openNewProjectDialog}
                                    sx={{
                                        borderRadius: 999,
                                        textTransform: 'none',
                                        fontSize: '0.8rem',
                                        py: 0.4,
                                        px: 1.6,
                                        background:
                                            'linear-gradient(135deg, #22c55e 0%, #16a34a 50%, #15803d 100%)',
                                        '&:hover': {
                                            background:
                                                'linear-gradient(135deg, #16a34a 0%, #15803d 60%, #15803d 100%)',
                                        },
                                    }}
                                >
                                    + New Project
                                </Button>
                            </Box>

                            <Typography
                                variant="body2"
                                sx={{ color: '#9ca3af', mb: 2 }}
                            >
                                These are projects where <code>owner_user_id</code> matches your
                                Supabase user. You can create new ones or link existing rows by
                                setting ownership in Supabase.
                            </Typography>

                            {projectsError && (
                                <Typography
                                    variant="body2"
                                    sx={{ color: '#fca5a5', mb: 1.5 }}
                                >
                                    {projectsError}
                                </Typography>
                            )}

                            {loadingProjects ? (
                                <Box
                                    sx={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 1,
                                        color: '#cbd5f5',
                                    }}
                                >
                                    <CircularProgress size={18} />
                                    <Typography variant="body2">
                                        Loading your projects…
                                    </Typography>
                                </Box>
                            ) : projects.length === 0 ? (
                                <Box
                                    sx={{
                                        borderRadius: 2,
                                        border: '1px dashed rgba(148,163,184,0.6)',
                                        p: 2,
                                        mt: 1,
                                    }}
                                >
                                    <Typography
                                        variant="body2"
                                        sx={{ color: '#cbd5f5', mb: 1 }}
                                    >
                                        No projects are currently linked to your account.
                                    </Typography>
                                    <Typography
                                        variant="body2"
                                        sx={{ color: '#9ca3af', mb: 1.5 }}
                                    >
                                        You can:
                                    </Typography>
                                    <ul
                                        style={{
                                            marginTop: 0,
                                            marginBottom: 0,
                                            paddingLeft: '1.2rem',
                                            color: '#cbd5f5',
                                            fontSize: '0.9rem',
                                        }}
                                    >
                                        <li>
                                            Use <strong>+ New Project</strong> to create a project
                                            owned by you, or
                                        </li>
                                        <li>
                                            Manually set <code>owner_user_id</code> in Supabase for your
                                            existing demo project row.
                                        </li>
                                    </ul>
                                </Box>
                            ) : (
                                <Box
                                    sx={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 1.5,
                                        mt: 1,
                                    }}
                                >
                                    {projects.map((p) => (
                                        <Card
                                            key={p.id}
                                            sx={{
                                                borderRadius: 2,
                                                border: '1px solid rgba(148,163,184,0.4)',
                                                backgroundColor: 'rgba(15,23,42,0.85)',
                                            }}
                                        >
                                            <CardContent
                                                sx={{
                                                    py: 1.5,
                                                    px: 2,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: 2,
                                                }}
                                            >
                                                <Box>
                                                    <Typography
                                                        variant="body1"
                                                        sx={{ fontWeight: 600, color: '#f9fafb' }}
                                                    >
                                                        {p.name}
                                                    </Typography>
                                                    <Typography
                                                        variant="body2"
                                                        sx={{
                                                            color: '#9ca3af',
                                                            fontSize: '0.8rem',
                                                            mt: 0.3,
                                                        }}
                                                    >
                                                        {displayProjectType(p.type) + ' · ' + [p.city, p.country].filter(Boolean).join(', ')}
                                                    </Typography>
                                                </Box>
                                                <Box sx={{ display: 'flex', gap: 1.5 }}>
                                                    <Button
                                                        component={NextLink}
                                                        href={`/projects/${p.id}/design`}
                                                        variant="contained"
                                                        sx={{
                                                            textTransform: 'none',
                                                            borderRadius: 999,
                                                            fontSize: '0.85rem',
                                                            py: 0.7,
                                                            px: 2,
                                                            background:
                                                                'linear-gradient(135deg, #38bdf8 0%, #0ea5e9 40%, #22c55e 100%)',
                                                            '&:hover': {
                                                                background:
                                                                    'linear-gradient(135deg, #0ea5e9 0%, #22c55e 60%, #22c55e 100%)',
                                                            },
                                                        }}
                                                    >
                                                        Open
                                                    </Button>
                                                </Box>
                                            </CardContent>
                                        </Card>
                                    ))}
                                </Box>
                            )}

                            <Divider sx={{ my: 2, borderColor: 'rgba(148,163,184,0.4)' }} />

                            <Typography
                                variant="body2"
                                sx={{ color: '#9ca3af', mb: 1 }}
                            >
                                In a future step, we can add richer project templates (office,
                                warehouse, villa) and client-facing metadata, all tied to your
                                Supabase user.
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Box>

            {/* New Project Dialog */}
            <Dialog open={newDialogOpen} onClose={closeNewProjectDialog} fullWidth maxWidth="sm">
                <DialogTitle>Create New Project</DialogTitle>
                <Box component="form" onSubmit={handleCreateProject}>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                        {newProjectError && (
                            <Alert severity="error" sx={{ mb: 1 }}>
                                {newProjectError}
                            </Alert>
                        )}

                        <TextField
                            label="Project Name"
                            fullWidth
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            required
                            size="small"
                        />

                        <TextField
                            label="Project Type"
                            select
                            fullWidth
                            value={newType}
                            onChange={(e) =>
                                setNewType(e.target.value as 'res_2bhk' | 'small_office' | 'warehouse')
                            }
                            size="small"
                        >
                            <MenuItem value="res_2bhk">Residential – 2BHK</MenuItem>
                            <MenuItem value="small_office">Small Office</MenuItem>
                            <MenuItem value="warehouse">Warehouse</MenuItem>
                        </TextField>

                        {/* --- REPLACED: free-text City -> dropdown loaded from locations --- */}
                        <TextField
                            label="City"
                            select
                            fullWidth
                            value={newCity}
                            onChange={(e) => setNewCity(e.target.value)}
                            size="small"
                        >
                            {locations.length > 0 ? (
                                locations.map((loc) => (
                                    <MenuItem key={loc.id} value={loc.city_name}>
                                        {loc.city_name}
                                    </MenuItem>
                                ))
                            ) : (
                                // Fallback to allow manual entry if locations table not populated
                                <MenuItem value="">
                                    No locations available — you may type a city
                                </MenuItem>
                            )}
                        </TextField>

                        <TextField
                            label="Country"
                            fullWidth
                            value={newCountry}
                            onChange={(e) => setNewCountry(e.target.value)}
                            size="small"
                        />

                        <TextField
                            label="Standard (e.g. IS, NEC, IEC)"
                            fullWidth
                            value={newStandard}
                            onChange={(e) => setNewStandard(e.target.value)}
                            size="small"
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2 }}>
                        <Button
                            onClick={closeNewProjectDialog}
                            disabled={creatingProject}
                            sx={{ textTransform: 'none' }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={creatingProject}
                            sx={{
                                textTransform: 'none',
                                borderRadius: 999,
                                px: 2.5,
                                background:
                                    'linear-gradient(135deg, #22c55e 0%, #16a34a 50%, #15803d 100%)',
                                '&:hover': {
                                    background:
                                        'linear-gradient(135deg, #16a34a 0%, #15803d 60%, #15803d 100%)',
                                },
                            }}
                        >
                            {creatingProject ? 'Creating…' : 'Create Project'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>
        </>
    );
}
