// app/page.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Box,
  Button,
  Card,
  CardContent,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';

type Project = {
  id: string;
  name: string;
  type: string;
  city: string;
  country: string;
  standard: string;
  created_at: string;
};

type ProjectFormState = {
  name: string;
  type: string;
};

export default function HomePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [form, setForm] = useState<ProjectFormState>({
    name: '',
    type: 'res_2bhk',
  });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = async () => {
    try {
      setLoadingProjects(true);
      const res = await fetch('/api/projects');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to load projects');
      }
      setProjects(json.projects || []);
      setError(null);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to load projects');
    } finally {
      setLoadingProjects(false);
    }
  };

  useEffect(() => {
    void loadProjects();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.name.trim()) {
      setError('Project name is required');
      return;
    }

    try {
      setCreating(true);
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to create project');
      }
      setProjects((prev) => [json.project as Project, ...prev]);
      setForm((prev) => ({ ...prev, name: '' }));
      setError(null);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to create project');
    } finally {
      setCreating(false);
    }
  };

  const projectTypeLabel = (type: string): string => {
    switch (type) {
      case 'res_2bhk':
        return 'Residential – 2BHK';
      case 'small_office':
        return 'Small Office';
      default:
        return type;
    }
  };

  return (
    <Box display="flex" flexDirection="column" gap={3}>
      <Typography variant="h4" sx={{ fontWeight: 600, mt: 1 }}>
        Projects
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
        Create and manage electrical layout projects for Mumbai, India.
      </Typography>

      <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
            New Project
          </Typography>
          <Box
            component="form"
            onSubmit={handleCreate}
            display="flex"
            flexWrap="wrap"
            gap={2}
            alignItems="center"
          >
            <TextField
              label="Project Name"
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, name: e.target.value }))
              }
              sx={{ minWidth: 260 }}
              size="small"
              required
            />
            <Select
              size="small"
              value={form.type}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  type: e.target.value as string,
                }))
              }
              sx={{ minWidth: 220 }}
              displayEmpty
            >
              <MenuItem value="res_2bhk">Residential – 2BHK</MenuItem>
              <MenuItem value="small_office">Small Office</MenuItem>
            </Select>

            <Box flexGrow={1} />

            <Button
              type="submit"
              variant="contained"
              disabled={creating}
              sx={{ borderRadius: 2, textTransform: 'none' }}
            >
              {creating ? 'Creating...' : 'Create Project'}
            </Button>
          </Box>

          {error && (
            <Typography
              variant="body2"
              sx={{ color: 'error.main', mt: 1, fontSize: '0.85rem' }}
            >
              {error}
            </Typography>
          )}

          <Typography
            variant="caption"
            sx={{ mt: 1, display: 'block', color: 'text.secondary' }}
          >
            Location is fixed to Mumbai, India for this prototype. Standards:
            IS 732 / NEC India.
          </Typography>
        </CardContent>
      </Card>

      <Card sx={{ borderRadius: 2, boxShadow: 1 }}>
        <CardContent>
          <Box
            display="flex"
            justifyContent="space-between"
            alignItems="center"
            mb={2}
          >
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              Existing Projects
            </Typography>
            {loadingProjects && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Loading...
              </Typography>
            )}
          </Box>

          {projects.length === 0 && !loadingProjects ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              No projects yet. Create your first Mumbai 2BHK or Small Office
              project above.
            </Typography>
          ) : (
            <Box component="table" sx={{ width: '100%', borderSpacing: 0 }}>
              <Box component="thead" sx={{ backgroundColor: '#f1f3f8' }}>
                <Box
                  component="tr"
                  sx={{ '& th': { padding: '8px 12px', fontSize: '0.85rem' } }}
                >
                  <Box component="th" align="left">
                    Name
                  </Box>
                  <Box component="th" align="left">
                    Type
                  </Box>
                  <Box component="th" align="left">
                    City
                  </Box>
                  <Box component="th" align="left">
                    Standard
                  </Box>
                  <Box component="th" align="left">
                    Created
                  </Box>
                  <Box component="th" align="left">
                    Actions
                  </Box>
                </Box>
              </Box>
              <Box component="tbody">
                {projects.map((p) => (
                  <Box
                    component="tr"
                    key={p.id}
                    sx={{
                      '& td': { padding: '8px 12px', fontSize: '0.9rem' },
                      '&:nth-of-type(even)': {
                        backgroundColor: '#fafbff',
                      },
                    }}
                  >
                    <Box component="td">{p.name}</Box>
                    <Box component="td">{projectTypeLabel(p.type)}</Box>
                    <Box component="td">{p.city}</Box>
                    <Box component="td">{p.standard}</Box>
                    <Box component="td">
                      {new Date(p.created_at).toLocaleString()}
                    </Box>
                    <Box component="td">
                      <Link
                        href={`/projects/${p.id}/design`}
                        style={{
                          color: '#1976d2',
                          textDecoration: 'none',
                          fontSize: '0.85rem',
                          fontWeight: 500,
                        }}
                      >
                        Open Design
                      </Link>
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
