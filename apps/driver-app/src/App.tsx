import { useState } from 'react';
import { BrandLogo } from '@grani/ui';
import { DriverDashboard } from './components/DriverDashboard';
import { LoginScreen } from './components/LoginScreen';
import { AuthProvider } from './contexts/AuthProvider';
import { useAuth } from './contexts/auth-context';
import { isDriverAuthorized } from './types/driver';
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
        <h1 className="status-title">No pudimos validar tu perfil</h1>
        <p className="status-text">{profileError}</p>
        <div className="status-actions">
          <button
            type="button"
            className="btn btn--primary btn--lg btn--full"
            onClick={refreshProfile}
          >
            Reintentar
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--lg btn--full"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
        </div>
      </section>
    </main>
  );
}

function UnauthorizedDriverScreen() {
  const { profile, user, refreshProfile, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const isWrongRole = profile !== null && profile.role !== 'driver';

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
        <BrandLogo className="brand-mark" alt="" />
        <h1 className="status-title">
          {isWrongRole ? 'Sin permisos de repartidor' : 'Cuenta desactivada'}
        </h1>
        <p className="status-text">
          {isWrongRole ? (
            <>
              La cuenta <strong>{user?.email ?? ''}</strong> no tiene rol de repartidor activo
              para usar esta aplicación.
            </>
          ) : (
            <>
              Tu perfil de repartidor está inactivo en este momento. Comunícate con el
              administrador para habilitar tu acceso.
            </>
          )}
        </p>
        <div className="status-actions">
          <button
            type="button"
            className="btn btn--secondary btn--lg btn--full"
            onClick={refreshProfile}
          >
            Volver a verificar
          </button>
          <button
            type="button"
            className="btn btn--primary btn--lg btn--full"
            onClick={() => void handleSignOut()}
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
    return <LoginScreen />;
  }

  if (profileLoading || (!profile && !profileError)) {
    return <LoadingScreen message="Validando permisos..." />;
  }

  if (profileError || !profile) {
    return <ProfileErrorScreen />;
  }

  if (!isDriverAuthorized(profile)) {
    return <UnauthorizedDriverScreen />;
  }

  return <DriverDashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
