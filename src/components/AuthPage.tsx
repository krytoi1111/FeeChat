import { useState, type FormEvent } from 'react';
import { Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { checkUsernameAvailable } from '@/lib/api';

type Mode = 'login' | 'register';

export function AuthPage() {
  const { signIn, signUp } = useAuth();
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [usernameChecked, setUsernameChecked] = useState(true);

  const checkUsername = async (val: string) => {
    setUsername(val);
    if (val.length >= 3 && /^[a-zA-Z0-9_]+$/.test(val)) {
      const available = await checkUsernameAvailable(val);
      setUsernameChecked(available);
    } else {
      setUsernameChecked(true);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (mode === 'register') {
      if (username.length < 3 || username.length > 20) {
        setError(t('auth.errUsernameLength'));
        setLoading(false);
        return;
      }
      if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        setError(t('auth.errUsernameChars'));
        setLoading(false);
        return;
      }
      if (!displayName.trim()) {
        setError(t('auth.errDisplayNameRequired'));
        setLoading(false);
        return;
      }
      if (password.length < 6) {
        setError(t('auth.errPasswordLength'));
        setLoading(false);
        return;
      }
      const available = await checkUsernameAvailable(username);
      if (!available) {
        setError(t('auth.errUsernameTaken'));
        setLoading(false);
        return;
      }

      const { error } = await signUp({
        username: username.toLowerCase(),
        display_name: displayName.trim(),
        password,
      });
      if (error) setError(error);
    } else {
      if (!identifier.trim() || !password) {
        setError(t('auth.errEnterCredentials'));
        setLoading(false);
        return;
      }
      const { error } = await signIn(identifier.trim(), password);
      if (error) setError(error);
    }

    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md animate-slide-up">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-violet to-brand-purple flex items-center justify-center shadow-lg shadow-brand-violet/30 mb-4">
            <Sparkles className="text-white" size={28} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">FeeChat</h1>
          <p className="text-gray-500 text-sm mt-1">
            {mode === 'login' ? t('auth.welcomeLogin') : t('auth.welcomeRegister')}
          </p>
        </div>

        <div className="card p-6">
          {/* Tabs */}
          <div className="flex gap-1 p-1 rounded-xl bg-white/[0.03] mb-6">
            <button
              onClick={() => { setMode('login'); setError(null); }}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${mode === 'login' ? 'bg-white/10 text-white shadow-sm' : 'text-gray-500 hover:text-gray-300'}`}
            >
              {t('auth.signIn')}
            </button>
            <button
              onClick={() => { setMode('register'); setError(null); }}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${mode === 'register' ? 'bg-white/10 text-white shadow-sm' : 'text-gray-500 hover:text-gray-300'}`}
            >
              {t('auth.signUp')}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('auth.username')}</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => checkUsername(e.target.value)}
                    placeholder={t('auth.usernamePlaceholder')}
                    className="input-field"
                    autoComplete="username"
                    maxLength={20}
                  />
                  {mode === 'register' && username.length >= 3 && /^[a-zA-Z0-9_]+$/.test(username) && (
                    <p className={`text-xs mt-1 ${usernameChecked ? 'text-green-400' : 'text-red-400'}`}>
                      {usernameChecked ? t('settings.usernameAvailable') : t('auth.errUsernameTaken')}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('auth.displayName')}</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={t('auth.namePlaceholder')}
                    className="input-field"
                    autoComplete="name"
                    maxLength={50}
                  />
                </div>
              </>
            )}

            {mode === 'login' && (
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('auth.username')}</label>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t('auth.handlePlaceholder')}
                  className="input-field"
                  autoComplete="username"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('auth.password')}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                className="input-field"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 animate-fade-in">
                <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-300">{error}</p>
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? <Loader2 size={16} className="animate-spin" /> : null}
              {mode === 'login' ? t('auth.signInBtn') : t('auth.createAccount')}
            </button>
          </form>

          <p className="text-center text-xs text-gray-600 mt-4">
            {mode === 'login' ? t('auth.noAccount') : t('auth.haveAccount')}
            <button
              onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}
              className="text-brand-violet hover:underline font-medium"
            >
              {mode === 'login' ? t('auth.signUpLink') : t('auth.signInLink')}
            </button>
          </p>
          <p className="text-center text-xs text-gray-600 mt-3">
            <a
              href="#/privacy"
              className="text-gray-500 hover:text-brand-violet transition-colors underline"
            >
              Политика конфиденциальности
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
