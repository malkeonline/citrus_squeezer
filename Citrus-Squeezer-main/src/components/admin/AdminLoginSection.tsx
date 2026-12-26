import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Shield,
} from 'lucide-react';
import { signInWithGoogle } from '../../lib/firebase.ts';
import { ASSET_IMAGES } from '../../shared/types.ts';
import { SafeImage } from '../SafeImage.tsx';

interface AdminLoginSectionProps {
  needsFirstRunClaim: boolean;
  initialError?: string | null;
  onAuthenticated: (email: string) => void;
  onNavigate: (path: string) => void;
}

export function AdminLoginSection({
  needsFirstRunClaim,
  initialError = null,
  onAuthenticated,
  onNavigate,
}: AdminLoginSectionProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('יש להזין אימייל או שם משתמש.');
      return;
    }

    if (needsFirstRunClaim) {
      if (password.length < 8) {
        setError('הסיסמה חייבת להכיל לפחות 8 תווים.');
        return;
      }
      if (password !== confirmPassword) {
        setError('הסיסמאות אינן תואמות.');
        return;
      }
    } else if (!password) {
      setError('יש להזין סיסמה.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = needsFirstRunClaim
        ? '/api/admin/auth/claim'
        : '/api/admin/login';

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        email?: string;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok) {
        if (res.status === 401) {
          setError(json?.error || 'פרטי ההתחברות שגויים');
        } else if (res.status === 404) {
          setError('נתיב האימות לא נמצא בשרת. יש לוודא שפריסת ה-Proxy ב-Vercel מעודכנת.');
        } else {
          setError(json?.error || 'שגיאת תקשורת מול השרת');
        }
        return;
      }

      onAuthenticated(json.email || trimmedEmail);
    } catch {
      setError('שגיאת תקשורת מול השרת');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const credential = await signInWithGoogle();
      const idToken = await credential.user.getIdToken();
      const res = await fetch('/api/admin/auth/google', {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        email?: string;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok) {
        setError(json?.error || 'חשבון Google זה אינו מורשה לניהול החנות.');
        return;
      }
      onAuthenticated(json.email || credential.user.email || '');
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        setError(
          'הדומיין עדיין לא מאושר ב-Firebase לכניסה עם Google. ניתן להתחבר מיד באמצעות אימייל וסיסמה למעלה.',
        );
      } else {
        setError('ההתחברות עם Google בוטלה או נכשלה.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      lang="he"
      className="min-h-screen bg-[#faf7f2] text-[#1c1b18] flex flex-col justify-center px-4 py-10 sm:px-6"
    >
      <div className="mx-auto w-full max-w-[440px]">
        {/* Brand Header */}
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SafeImage
              src={ASSET_IMAGES.logo}
              alt="לוגו קפה מלכה"
              className="h-9 w-9 rounded-full object-cover border border-[#e6e0d6]"
            />
            <span className="font-editorial text-xl font-bold text-[#1c1b18]">
              קפה מלכה · ניהול
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#e6e0d6] bg-[#ffffff] px-3 py-1.5 text-xs font-medium text-[#5c584f] hover:text-[#1c1b18] transition-colors"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>חזרה לחנות</span>
          </button>
        </div>

        {/* Centered Login Card */}
        <section
          aria-labelledby="admin-login-heading"
          className="rounded-[14px] border border-[#e6e0d6] bg-[#ffffff] p-6 sm:p-7 shadow-[0_6px_24px_rgba(28,27,24,0.05)]"
        >
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#e06d1b]/12 text-[#e06d1b]">
              {needsFirstRunClaim ? (
                <Shield className="h-5 w-5" />
              ) : (
                <KeyRound className="h-5 w-5" />
              )}
            </div>
            <div>
              <h1
                id="admin-login-heading"
                className="font-editorial text-2xl font-bold text-[#1c1b18] leading-tight"
              >
                {needsFirstRunClaim ? 'הגדרת כניסת מנהל ראשונית' : 'כניסת מנהל'}
              </h1>
              <p className="mt-0.5 text-xs text-[#5c584f]">
                {needsFirstRunClaim
                  ? 'בחרו אימייל וסיסמת מנהל ראשונית (לפחות 8 תווים) לאבטחת לוח הבקרה.'
                  : 'הזינו את פרטי המנהל כדי לגשת ללוח הבקרה ועורך דף הבית.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Email / Username */}
            <div>
              <label
                htmlFor="admin-email-input"
                className="mb-1.5 block text-xs font-semibold text-[#1c1b18]"
              >
                אימייל / שם משתמש
              </label>
              <div className="relative">
                <input
                  id="admin-email-input"
                  name="email"
                  type="text"
                  inputMode="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  dir="ltr"
                  className="w-full rounded-[10px] border border-[#e6e0d6] bg-[#faf7f2]/70 py-2.5 pr-10 pl-3.5 text-sm text-[#1c1b18] placeholder:text-[#5c584f]/60 focus:border-[#e06d1b] focus:bg-[#ffffff] focus:outline-none focus:ring-2 focus:ring-[#e06d1b]/25 transition-colors text-left"
                />
                <Mail
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c584f]"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Password with Show/Hide toggle */}
            <div>
              <label
                htmlFor="admin-password-input"
                className="mb-1.5 block text-xs font-semibold text-[#1c1b18]"
              >
                {needsFirstRunClaim ? 'סיסמה חדשה (לפחות 8 תווים)' : 'סיסמה'}
              </label>
              <div className="relative">
                <input
                  id="admin-password-input"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    needsFirstRunClaim ? 'new-password' : 'current-password'
                  }
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className="w-full rounded-[10px] border border-[#e6e0d6] bg-[#faf7f2]/70 py-2.5 pr-3.5 pl-11 text-sm text-[#1c1b18] placeholder:text-[#5c584f]/60 focus:border-[#e06d1b] focus:bg-[#ffffff] focus:outline-none focus:ring-2 focus:ring-[#e06d1b]/25 transition-colors text-left"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'הסתר סיסמה' : 'הצג סיסמה'}
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-[8px] text-[#5c584f] hover:bg-[#faf7f2] hover:text-[#1c1b18] transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {needsFirstRunClaim && (
              <div>
                <label
                  htmlFor="admin-password-confirm-input"
                  className="mb-1.5 block text-xs font-semibold text-[#1c1b18]"
                >
                  אימות סיסמה
                </label>
                <input
                  id="admin-password-confirm-input"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className="w-full rounded-[10px] border border-[#e6e0d6] bg-[#faf7f2]/70 px-3.5 py-2.5 text-sm text-[#1c1b18] placeholder:text-[#5c584f]/60 focus:border-[#e06d1b] focus:bg-[#ffffff] focus:outline-none focus:ring-2 focus:ring-[#e06d1b]/25 transition-colors text-left"
                />
              </div>
            )}

            {/* Inline Hebrew Error Message */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {/* Primary Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#e06d1b] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#b9530c] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>
                {needsFirstRunClaim
                  ? 'שמירת סיסמה והתחברות'
                  : 'התחבר ללוח הבקרה'}
              </span>
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[#5c584f]">
            <div className="h-px flex-1 bg-[#e6e0d6]" />
            <span>או</span>
            <div className="h-px flex-1 bg-[#e6e0d6]" />
          </div>

          <button
            type="button"
            disabled={googleLoading}
            onClick={handleGoogleSignIn}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#e6e0d6] bg-[#faf7f2] px-4 py-2 text-sm font-medium text-[#1c1b18] hover:bg-[#f2ece2] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {googleLoading && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>כניסת מנהל עם Google</span>
          </button>
        </section>
      </div>
    </div>
  );
}
