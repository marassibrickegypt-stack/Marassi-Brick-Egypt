import { useState, type FormEvent } from 'react';
import { ArrowLeft, ExternalLink, ShieldCheck } from 'lucide-react';
import { BRAND_LOGO_URL } from '../../data/marassiData';
import {
  auth,
  getFriendlyAuthErrorMessage,
  googleSignInAdmin,
  signInWithEmailAndPassword,
} from '../../lib/firebase';
import { GoogleSignInButton } from './AdminUi';

interface AdminLoginProps {
  onBackToSite: () => void;
}

export function AdminLogin({ onBackToSite }: AdminLoginProps) {
  const [email, setEmail] = useState('marassibrickegypt@gmail.com');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showOpenTabHint, setShowOpenTabHint] = useState(false);

  const isInsideIframe =
    typeof window !== 'undefined' && window.self !== window.top;

  const handleGoogleLogin = async () => {
    if (loading) return;
    setErrorMsg('');
    setShowOpenTabHint(false);
    setLoading(true);
    try {
      await googleSignInAdmin();
    } catch (err: unknown) {
      const friendly = getFriendlyAuthErrorMessage(err);
      setErrorMsg(friendly.message);
      if (friendly.isPopupIssue || isInsideIframe) {
        setShowOpenTabHint(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg('');
    setShowOpenTabHint(false);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: unknown) {
      const friendly = getFriendlyAuthErrorMessage(err);
      setErrorMsg(friendly.message);
    } finally {
      setLoading(false);
    }
  };

  const standaloneAdminHref =
    typeof window !== 'undefined' ? `${window.location.origin}/admin` : '/admin';

  return (
    <div
      dir="ltr"
      className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col justify-between p-6 sm:p-10"
    >
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="bg-[#0F172A] px-3 py-1.5 rounded-md flex items-center">
            <img
              src={BRAND_LOGO_URL}
              alt="Marassi Brick"
              referrerPolicy="no-referrer"
              className="h-7 w-auto object-contain mix-blend-lighten select-none"
            />
          </div>
          <div>
            <div className="text-sm font-bold text-[#0F2942]">
              MARASSI BRICK
            </div>
            <div className="text-[11px] font-medium text-[#C59B27]">
              Corporate Admin Portal
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-[#0F2942] bg-white border border-slate-200 rounded-md hover:border-slate-300 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>View Public Website</span>
        </button>
      </div>

      <div className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-lg shadow-sm p-8 space-y-6 my-8">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C59B27]">
            <ShieldCheck className="w-4 h-4" />
            <span>Authorized Personnel Only</span>
          </div>
          <h1 className="text-xl font-bold text-[#0F2942] tracking-tight">
            Sign in to Admin Dashboard
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            Authenticate with your authorized corporate account to manage products,
            quote requests, Google Drive media, Google Sheets, and website content.
          </p>
        </div>

        <GoogleSignInButton
          onClick={handleGoogleLogin}
          disabled={loading}
          label={loading ? 'Signing in...' : 'Sign in with Google'}
          className="w-full"
        />

        {isInsideIframe && !errorMsg && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Running inside preview frame. If Google popup gets blocked, open Admin in a full tab.
            </p>
            <a
              href={standaloneAdminHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:border-[#0F2942] text-[11px] font-semibold text-[#0F2942] rounded shrink-0"
            >
              <span>Full Tab</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            or email sign-in
          </span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="block text-xs font-medium text-slate-700">
              Corporate Email
            </label>
            <input
              id="admin-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white border border-slate-300 focus:border-[#0F2942] rounded-md px-3.5 py-2 text-sm text-slate-900 outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-password" className="block text-xs font-medium text-slate-700">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full bg-white border border-slate-300 focus:border-[#0F2942] rounded-md px-3.5 py-2 text-sm text-slate-900 outline-none"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md space-y-2"
            >
              <p className="leading-relaxed">{errorMsg}</p>
              {showOpenTabHint && (
                <a
                  href={standaloneAdminHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-rose-300 hover:border-[#0F2942] text-[#0F2942] font-semibold rounded text-[11px]"
                >
                  <span>فتح لوحة التحكم في تبويب مستقل (Open in New Tab)</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 text-xs font-semibold rounded-md transition-colors cursor-pointer"
          >
            Sign in with Email & Password
          </button>
        </form>
      </div>

      <div className="max-w-5xl w-full mx-auto text-center text-[11px] text-slate-400">
        Marassi Brick Corporate Administration · Firebase Authentication & Cloud SQL PostgreSQL
      </div>
    </div>
  );
}
