import { useState, type FormEvent } from 'react';
import { BrandLogo } from '@grani/ui';
import { useAuth } from '../contexts/auth-context';

export function LoginScreen() {
  const { signIn, authError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);
    setSubmitting(true);

    try {
      const result = await signIn(email, password);
      if (result.error) {
        setFormError(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const displayedError = formError ?? authError;

  return (
    <main className="auth-layout">
      <section className="auth-card" aria-labelledby="merchant-login-heading">
        <header className="auth-header">
          <BrandLogo
            variant="horizontal"
            className="auth-brand-logo"
            alt="Grani — Compra, pide y recibe"
          />
          <p className="brand-label">Comercios aliados</p>
          <h1 id="merchant-login-heading" className="auth-title">
            Acceso para comercios
          </h1>
          <p className="auth-subtitle">
            Inicia sesión con tu cuenta autorizada para gestionar los pedidos entrantes.
          </p>
        </header>

        {displayedError && (
          <div className="alert alert--error" role="alert">
            {displayedError}
          </div>
        )}

        <form className="form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="merchant-email" className="field-label">
              Correo electrónico
            </label>
            <input
              id="merchant-email"
              name="email"
              type="email"
              inputMode="email"
              className="field-input"
              placeholder="comercio@ejemplo.com"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="merchant-password" className="field-label">
              Contraseña
            </label>
            <div className="password-wrapper">
              <input
                id="merchant-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="field-input field-input--password"
                placeholder="Tu contraseña"
                autoComplete="current-password"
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
            {submitting ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>
      </section>
    </main>
  );
}
