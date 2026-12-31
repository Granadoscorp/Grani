import { useState, type FormEvent } from 'react';
import { BrandLogo } from '@grani/ui';
import { useAuth } from '../contexts/auth-context';

type AuthMode = 'login' | 'register';

export function AuthScreen() {
  const { signIn, signUp, authError } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isRegister = mode === 'register';

  function handleSwitchMode(nextMode: AuthMode) {
    if (nextMode === mode || submitting) return;
    setMode(nextMode);
    setFormError(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      if (isRegister) {
        const result = await signUp({ email, password, fullName });
        if (result.error) {
          setFormError(result.error);
        } else if (result.needsEmailConfirmation) {
          setSuccessMessage(
            'Cuenta creada. Revisa tu correo electrónico para confirmarla y luego inicia sesión.',
          );
          setMode('login');
          setPassword('');
        }
      } else {
        const result = await signIn(email, password);
        if (result.error) {
          setFormError(result.error);
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  const displayedError = formError ?? authError;

  return (
    <main className="auth-layout">
      <section className="auth-card" aria-labelledby="auth-heading">
        <header className="auth-header">
          <BrandLogo
            variant="horizontal"
            className="auth-brand-logo"
            alt="Grani — Compra, pide y recibe"
          />
          <h1 id="auth-heading" className="auth-title">
            {isRegister ? 'Crea tu cuenta' : 'Inicia sesión'}
          </h1>
          <p className="auth-subtitle">
            {isRegister
              ? 'Regístrate para descubrir comercios y servicios cerca de ti.'
              : 'Ingresa para explorar comercios, productos y servicios disponibles.'}
          </p>
        </header>

        <div className="mode-switch" role="tablist" aria-label="Modo de autenticación">
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={!isRegister ? 'mode-tab mode-tab--active' : 'mode-tab'}
            onClick={() => handleSwitchMode('login')}
            disabled={submitting}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={isRegister ? 'mode-tab mode-tab--active' : 'mode-tab'}
            onClick={() => handleSwitchMode('register')}
            disabled={submitting}
          >
            Registrarse
          </button>
        </div>

        {displayedError && (
          <div className="alert alert--error" role="alert">
            {displayedError}
          </div>
        )}

        {successMessage && (
          <div className="alert alert--success" role="status" aria-live="polite">
            {successMessage}
          </div>
        )}

        <form className="form" onSubmit={handleSubmit} noValidate>
          {isRegister && (
            <div className="field">
              <label htmlFor="full-name" className="field-label">
                Nombre completo
              </label>
              <input
                id="full-name"
                name="fullName"
                type="text"
                className="field-input"
                placeholder="Ej. María Gómez"
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                disabled={submitting}
                required
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="email" className="field-label">
              Correo electrónico
            </label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              className="field-input"
              placeholder="tu@correo.com"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password" className="field-label">
              Contraseña
            </label>
            <div className="password-wrapper">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="field-input field-input--password"
                placeholder={isRegister ? 'Mínimo 6 caracteres' : 'Tu contraseña'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={submitting}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                disabled={submitting}
              >
                {showPassword ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn--primary btn--full" disabled={submitting}>
            {submitting
              ? isRegister
                ? 'Creando cuenta...'
                : 'Ingresando...'
              : isRegister
                ? 'Crear cuenta'
                : 'Iniciar sesión'}
          </button>
        </form>
      </section>
    </main>
  );
}
