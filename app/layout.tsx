// app/layout.tsx
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WiriAssist Prototype',
  description: 'AI-assisted electrical layout prototype for India (Mumbai)',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          backgroundColor: '#f5f7fb',
        }}
      >
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <header
            style={{
              padding: '12px 24px',
              backgroundColor: '#0b1020',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: '1.1rem' }}>
              WiriAssist Prototype
            </div>
            <div style={{ fontSize: '0.85rem', opacity: 0.7 }}>
              AI Electrical Design · Mumbai · India
            </div>
          </header>

          <main
            style={{
              flex: 1,
              maxWidth: '1200px',
              margin: '24px auto',
              padding: '0 16px 32px',
              width: '100%',
            }}
          >
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
