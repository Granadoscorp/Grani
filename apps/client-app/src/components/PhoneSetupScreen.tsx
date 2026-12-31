import { useState, type FormEvent } from 'react';
import { BrandLogo } from '@grani/ui';
import { useAuth } from '../contexts/auth-context';

export function PhoneSetupScreen() {
  const { profile, savePhone, signOut } = useAuth();
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || signingOut) return;

    setError(null);
    setSubmitting(true);

    try {
      const result = await savePhone(phone);
      if (result.error) {
        setError(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    if (signingOut || submitting) return;
    setError(null);
    setSigningOut(true);
    try {
      const result = await signOut();
      if (result.error) {
        setError(result.error);
      }
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-card" aria-labelledby="phone-heading">
        <header className="auth-header">
          <BrandLogo className="brand-mark" alt="" />
          <p className="brand-label">Paso obligatorio</p>
          <h1 id="phone-heading" className="auth-title">
            Agrega tu teléfono
          </h1>
          <p className="auth-subtitle">
            Hola{profile?.full_name ? `, ${profile.full_name}` : ''}. Necesitamos tu número de
            teléfono para que los comercios y domiciliarios puedan coordinar tus pedidos.
          </p>
        </header>

        {error && (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        )}

        <form className="form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="phone-input" className="field-label">
              Número de teléfono / WhatsApp
            </label>
            <input
              id="phone-input"
              name="phone"
              type="tel"
              inputMode="tel"
              className="field-input"
              placeholder="Ej. 300 123 4567"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              disabled={submitting || signingOut}
              required
            />
            <span className="field-hint">
              Este dato es obligatorio para continuar al catálogo y crear pedidos.
            </span>
          </div>

          <button
            type="submit"
            className="btn btn--primary btn--full"
            disabled={submitting || signingOut}
          >
            {submitting ? 'Guardando teléfono...' : 'Guardar y continuar'}
          </button>
        </form>

        <div className="card-footer">
          <button
            type="button"
            className="btn btn--ghost btn--full"
            onClick={handleSignOut}
            disabled={submitting || signingOut}
          >
            {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
        </div>
      </section>
    </main>
  );
}
