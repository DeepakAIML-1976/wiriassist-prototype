// config/demoProject.ts

/**
 * DEMO_PROJECT_ID is the project that the landing-page "Start Demo"
 * button will open.
 *
 * Recommended: set this via .env.local in development and in Vercel:
 *   NEXT_PUBLIC_DEMO_PROJECT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
 */
export const DEMO_PROJECT_ID =
  process.env.NEXT_PUBLIC_DEMO_PROJECT_ID || 'DEMO_PROJECT_ID_NOT_SET';
