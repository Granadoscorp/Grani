import { useState } from 'react';
import { BrandLogo } from '@grani/ui';
import { LoginScreen } from './components/LoginScreen';
import { OrdersDashboard } from './components/OrdersDashboard';
import { AuthProvider } from './contexts/AuthProvider';
import { useAuth } from './contexts/auth-context';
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

function MerchantsErrorScreen() {
  const { merchantsError, refreshMerchants, signOut } = useAuth();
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
        <h1 className="status-title">No pudimos validar tu comercio</h1>
        <p className="status-text">{merchantsError}</p>
        <div className="status-actions">
          <button type="button" className="btn btn--primary btn--full" onClick={refreshMerchants}>
            Reintentar
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--full"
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

function NotMerchantScreen() {
  const { user, refreshMerchants, signOut } = useAuth();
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
        <BrandLogo className="brand-mark" alt="" />
        <h1 className="status-title">Tu cuenta no es un comercio</h1>
        <p className="status-text">
          La sesión <strong>{user?.email ?? ''}</strong> no tiene comercios asignados. Si eres
          aliado de Grani, solicita al administrador que vincule tu comercio a esta cuenta.
        </p>
        <div className="status-actions">
          <button type="button" className="btn btn--secondary btn--full" onClick={refreshMerchants}>
            Volver a verificar
          </button>
          <button
            type="button"
            className="btn btn--primary btn--full"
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
  const { session, merchants, authLoading, merchantsLoading, merchantsError } = useAuth();

  if (authLoading) {
    return <LoadingScreen message="Verificando sesión..." />;
  }

  if (!session) {
    return <LoginScreen />;
  }

  if (merchantsLoading) {
    return <LoadingScreen message="Buscando tu comercio..." />;
  }

  if (merchantsError) {
    return <MerchantsErrorScreen />;
  }

  if (merchants.length === 0) {
    return <NotMerchantScreen />;
  }

  return <OrdersDashboard merchants={merchants} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
