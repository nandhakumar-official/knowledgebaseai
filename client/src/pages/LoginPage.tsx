import { useQuery } from '@tanstack/react-query';
import { Check, Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { fetchAuthProviders } from '../lib/api';
import { useLogin, useRegister } from '../lib/auth';
import { formatFriendlyError, useToast } from '../lib/toast';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: 'Google sign-in was cancelled.',
  google_oauth_unconfigured: 'Google OAuth is not configured on the server yet.',
  invalid_oauth_state: 'Sign-in session expired. Please try again.',
  google_auth_failed: 'Could not complete Google sign-in. Please try again.',
};

const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { id: 'upper', label: 'One uppercase letter (A–Z)', test: (p: string) => /[A-Z]/.test(p) },
  { id: 'lower', label: 'One lowercase letter (a–z)', test: (p: string) => /[a-z]/.test(p) },
  { id: 'number', label: 'One number (0–9)', test: (p: string) => /[0-9]/.test(p) },
  {
    id: 'special',
    label: 'One special character (!@#$...)',
    test: (p: string) => /[^A-Za-z0-9]/.test(p),
  },
];

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();

  const providersQuery = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: fetchAuthProviders,
  });

  const loginMutation = useLogin();
  const registerMutation = useRegister();

  const activeMutation = mode === 'login' ? loginMutation : registerMutation;
  const oauthErrorCode = searchParams.get('error');
  const oauthErrorMessage = oauthErrorCode
    ? OAUTH_ERROR_MESSAGES[oauthErrorCode] ?? `Authentication failed (${oauthErrorCode}).`
    : null;

  useEffect(() => {
    if (oauthErrorMessage) {
      showToast({
        type: 'error',
        title: 'Sign-in interrupted',
        message: oauthErrorMessage,
      });
    }
  }, [oauthErrorMessage, showToast]);

  const destination =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';

  const ruleStatuses = PASSWORD_RULES.map((rule) => ({
    ...rule,
    passed: rule.test(password),
  }));
  const passwordValid = ruleStatuses.every((r) => r.passed);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (mode === 'register' && !passwordValid) {
      showToast({
        type: 'error',
        title: 'Password is too weak',
        message: 'Please satisfy all password requirements before creating an account.',
      });
      return;
    }

    try {
      if (mode === 'login') {
        await loginMutation.mutateAsync({ email, password });
      } else {
        await registerMutation.mutateAsync({ name, email, password });
      }
      navigate(destination, { replace: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: mode === 'login' ? 'Sign in failed' : 'Sign up failed',
        message: formatFriendlyError(err),
      });
    }
  }

  function switchMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    loginMutation.reset();
    registerMutation.reset();
  }

  const googleEnabled = providersQuery.data?.google ?? false;

  return (
    <div className="mx-auto max-w-md pt-4">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <div className="flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-400">
          <ShieldCheck className="h-4 w-4" />
          <span>OAuth 2.0 & JWT Protected Workspace</span>
        </div>

        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          {mode === 'login' ? 'Sign in to KnowledgeBase AI' : 'Create your account'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Store notes and multi-format documents, translate, and ask grounded AI questions.
        </p>

        <div className="mt-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-medium dark:bg-slate-800">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`rounded-lg py-1.5 transition-all ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`rounded-lg py-1.5 transition-all ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Sign Up
          </button>
        </div>

        <div className="mt-5">
          {googleEnabled ? (
            <a
              href="/api/auth/google"
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="flex w-full cursor-not-allowed items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-500"
            >
              Google OAuth unavailable (not configured)
            </button>
          )}
        </div>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            or
          </span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Full name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Password
            </label>
            <div className="relative mt-1">
              <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                }}
                placeholder={
                  mode === 'register' ? 'Strong password (8+ chars)' : 'Enter your password'
                }
                className="block w-full rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-2 right-2.5 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {mode === 'register' && (
              <ul
                aria-label="Password requirements"
                className="mt-2.5 space-y-1 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60"
              >
                {ruleStatuses.map((rule) => (
                  <li
                    key={rule.id}
                    className={`flex items-center gap-1.5 ${
                      rule.passed
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {rule.passed ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <X className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                    )}
                    <span>{rule.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="submit"
            disabled={activeMutation.isPending}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            {activeMutation.isPending
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Want to learn why this app & AI agents were built?{' '}
          <Link
            to="/about"
            className="font-medium text-slate-900 underline underline-offset-4 dark:text-indigo-300"
          >
            About & Architecture
          </Link>
        </div>
      </div>
    </div>
  );
}
