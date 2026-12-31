import { useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { CatalogScreen } from './components/CatalogScreen';
import { PhoneSetupScreen } from './components/PhoneSetupScreen';
import { AuthProvider } from './contexts/AuthProvider';
import { useAuth } from './contexts/auth-context';
import { hasValidPhone } from './types/profile';
import './App.css';

function LoadingScreen({ message }: { message: string }) {
  return (
    <main className="status-layout" aria-busy="true" aria-live="polite">
      <div className="status-card">
        <div className="spinner" aria-hidden="true" />
        <p className="status-text">{message}</p>
      </div>
    </main>
  );
}

function ProfileErrorScreen() {
  const { profileError, refreshProfile, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="status-layout">
      <section className="status-card" role="alert">
        <h1 className="status-title">No pudimos cargar tu perfil</h1>
        <p className="status-text">{profileError}</p>
        <div className="status-actions">
          <button type="button" className="btn btn--primary btn--full" onClick={refreshProfile}>
            Reintentar
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--full"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
        </div>
      </section>
    </main>
  );
}

function InactiveAccountScreen() {
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="status-layout">
      <section className="status-card" role="alert">
        <h1 className="status-title">Cuenta desactivada</h1>
        <p className="status-text">
          Tu perfil se encuentra inactivo en este momento. Comunícate con soporte para más
          información.
        </p>
        <div className="status-actions">
          <button
            type="button"
            className="btn btn--secondary btn--full"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
        </div>
      </section>
    </main>
  );
}

function AppContent() {
  const { session, profile, authLoading, profileLoading, profileError } = useAuth();

  if (authLoading) {
    return <LoadingScreen message="Verificando sesión..." />;
  }

  if (!session) {
    return <AuthScreen />;
  }

  if (profileLoading || (!profile && !profileError)) {
    return <LoadingScreen message="Cargando tu perfil..." />;
  }

  if (profileError || !profile) {
    return <ProfileErrorScreen />;
  }

  if (!profile.is_active) {
    return <InactiveAccountScreen />;
  }

  if (!hasValidPhone(profile)) {
    return <PhoneSetupScreen />;
  }

  return <CatalogScreen />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
