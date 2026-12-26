import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminLoginSection } from '../components/admin/AdminLoginSection.tsx';

interface AdminLoginPageProps {
  onNavigate: (path: string) => void;
}

export function AdminLoginPage({ onNavigate }: AdminLoginPageProps) {
  const [needsFirstRunClaim, setNeedsFirstRunClaim] = useState(false);
  const [checking, setChecking] = useState(true);
  const [initialError, setInitialError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/me', {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as {
          authenticated?: boolean;
          needsFirstRunClaim?: boolean;
        };
      })
      .then((status) => {
        if (status?.authenticated) {
          onNavigate('/admin');
          return;
        }
        setNeedsFirstRunClaim(Boolean(status?.needsFirstRunClaim));
      })
      .catch(() => {
        setInitialError(
          'שגיאת תקשורת מול השרת. ודאו שהפריסה ב-Vercel ובשרת מעודכנות.',
        );
      })
      .finally(() => setChecking(false));
  }, [onNavigate]);

  if (checking) {
    return (
      <div
        dir="rtl"
        lang="he"
        className="min-h-screen bg-[#faf7f2] flex items-center justify-center"
      >
        <Loader2 className="h-8 w-8 animate-spin text-[#e06d1b]" />
      </div>
    );
  }

  return (
    <AdminLoginSection
      needsFirstRunClaim={needsFirstRunClaim}
      initialError={initialError}
      onAuthenticated={() => onNavigate('/admin')}
      onNavigate={onNavigate}
    />
  );
}
