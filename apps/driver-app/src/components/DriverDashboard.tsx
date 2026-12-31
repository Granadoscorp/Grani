import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  BrandLogo,
  fadeInUp,
  motion,
  SoundToggle,
  soundManager,
} from '@grani/ui';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import { formatDateTime, type DriverOrder, type MerchantSummary } from '../types/driver';
import { getDataErrorMessage } from '../utils/errors';
import { DriverOrderCard, type DriverBusyAction } from './DriverOrderCard';
import { ProfileDialog } from './ProfileDialog';

type TabKey = 'available' | 'mine';
type RealtimeConnectionState = 'connecting' | 'connected' | 'reconnecting';

const REALTIME_DEBOUNCE_MS = 250;

const ORDERS_SELECT = `
  id,
  order_code,
  merchant_id,
  driver_id,
  status,
  payment_method,
  payment_verified,
  delivery_address,
  delivery_landmark,
  customer_notes,
  total_amount,
  created_at,
  merchant:merchants (
    name,
    address,
    landmark,
    phone
  )
`;

interface RawDriverOrderRow extends Omit<DriverOrder, 'merchant'> {
  merchant: MerchantSummary | MerchantSummary[] | null;
}

function normalizeOrders(rows: RawDriverOrderRow[] | null): DriverOrder[] {
  return (rows ?? []).map((row) => ({
    ...row,
    merchant: Array.isArray(row.merchant) ? (row.merchant[0] ?? null) : row.merchant,
  }));
}

interface OrdersState {
  userId: string;
  available: DriverOrder[];
  mine: DriverOrder[];
  availableError: string | null;
  mineError: string | null;
  lastUpdated: string | null;
}

const EMPTY_ORDERS_STATE: OrdersState = {
  userId: '',
  available: [],
  mine: [],
  availableError: null,
  mineError: null,
  lastUpdated: null,
};

export function DriverDashboard() {
  const { user, profile, signOut } = useAuth();
  const userId = user?.id ?? '';

  const [tab, setTab] = useState<TabKey>('available');
  const [profileOpen, setProfileOpen] = useState(false);
  const [ordersState, setOrdersState] = useState<OrdersState>(EMPTY_ORDERS_STATE);
  const [refreshing, setRefreshing] = useState(false);

  const [busyActions, setBusyActions] = useState<Record<string, DriverBusyAction>>({});
  const [orderErrors, setOrderErrors] = useState<Record<string, string>>({});
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [realtimeState, setRealtimeState] = useState<RealtimeConnectionState>('connecting');

  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isCurrent = userId !== '' && ordersState.userId === userId;
  const availableOrders = useMemo(
    () => (isCurrent ? ordersState.available : []),
    [isCurrent, ordersState.available],
  );
  const myOrders = useMemo(
    () => (isCurrent ? ordersState.mine : []),
    [isCurrent, ordersState.mine],
  );
  const availableError = isCurrent ? ordersState.availableError : null;
  const mineError = isCurrent ? ordersState.mineError : null;
  const loading = userId !== '' && !isCurrent;
  const lastUpdated = isCurrent ? ordersState.lastUpdated : null;

  const activeDeliveriesCount = myOrders.filter(
    (order) => order.status === 'picked_up' || order.status === 'on_the_way',
  ).length;

  useEffect(() => {
    const ids = new Set<string>();
    for (const order of availableOrders) ids.add(order.id);
    for (const order of myOrders) ids.add(order.id);
    knownOrderIdsRef.current = ids;
  }, [availableOrders, myOrders]);

  const fetchAllOrders = useCallback(async (currentUserId: string) => {
    const [availableRes, mineRes] = await Promise.all([
      supabase
        .from('orders')
        .select(ORDERS_SELECT)
        .eq('status', 'ready')
        .is('driver_id', null)
        .order('created_at', { ascending: true }),
      supabase
        .from('orders')
        .select(ORDERS_SELECT)
        .eq('driver_id', currentUserId)
        .order('created_at', { ascending: false }),
    ]);

    return {
      available: availableRes.error
        ? []
        : normalizeOrders(availableRes.data as RawDriverOrderRow[] | null),
      availableError: availableRes.error
        ? getDataErrorMessage(
            availableRes.error,
            'No pudimos cargar los pedidos disponibles.',
          )
        : null,
      mine: mineRes.error ? [] : normalizeOrders(mineRes.data as RawDriverOrderRow[] | null),
      mineError: mineRes.error
        ? getDataErrorMessage(mineRes.error, 'No pudimos cargar tus entregas.')
        : null,
    };
  }, []);

  useEffect(() => {
    if (!userId) return;

    let isCancelled = false;

    async function loadInitial() {
      try {
        const result = await fetchAllOrders(userId);
        if (isCancelled) return;

        setOrdersState({
          userId,
          available: result.available,
          mine: result.mine,
          availableError: result.availableError,
          mineError: result.mineError,
          lastUpdated:
            result.availableError && result.mineError ? null : new Date().toISOString(),
        });
      } catch (err) {
        if (isCancelled) return;
        const message = getDataErrorMessage(err, 'No pudimos cargar los pedidos.');
        setOrdersState({
          userId,
          available: [],
          mine: [],
          availableError: message,
          mineError: message,
          lastUpdated: null,
        });
      }
    }

    void loadInitial();

    return () => {
      isCancelled = true;
    };
  }, [userId, fetchAllOrders]);

  const applyRefresh = useCallback(
    async (preserveOnError: boolean) => {
      if (!userId) return;

      // Coalesce overlapping refreshes so simultaneous Realtime events
      // trigger at most one active request plus one trailing reload.
      if (refreshInFlightRef.current) {
        refreshQueuedRef.current = true;
        return;
      }

      refreshInFlightRef.current = true;

      try {
        do {
          refreshQueuedRef.current = false;
          const result = await fetchAllOrders(userId);
          if (!isMountedRef.current) return;

          setOrdersState((current) => {
            const sameUser = current.userId === userId;
            return {
              userId,
              available:
                result.availableError && preserveOnError && sameUser
                  ? current.available
                  : result.available,
              mine:
                result.mineError && preserveOnError && sameUser ? current.mine : result.mine,
              availableError: result.availableError,
              mineError: result.mineError,
              lastUpdated:
                result.availableError && result.mineError
                  ? sameUser
                    ? current.lastUpdated
                    : null
                  : new Date().toISOString(),
            };
          });
        } while (refreshQueuedRef.current && isMountedRef.current);
      } finally {
        refreshInFlightRef.current = false;
      }
    },
    [userId, fetchAllOrders],
  );

  useEffect(() => {
    if (!userId) return;

    let isCancelled = false;
    let debounceTimer: number | null = null;

    function scheduleReload() {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }

      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (isCancelled) return;
        void applyRefresh(true);
      }, REALTIME_DEBOUNCE_MS);
    }

    function isRelevantChange(
      row: Record<string, unknown> | null,
      oldRow: Record<string, unknown> | null,
    ): boolean {
      const newId = row && typeof row.id === 'string' ? row.id : null;
      const oldId = oldRow && typeof oldRow.id === 'string' ? oldRow.id : null;

      if (newId && knownOrderIdsRef.current.has(newId)) return true;
      if (oldId && knownOrderIdsRef.current.has(oldId)) return true;

      if (!row) return false;
      if (row.driver_id === userId) return true;
      if (row.status === 'ready' && row.driver_id === null) return true;

      return false;
    }

    const channel = supabase
      .channel(`driver-orders-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'orders',
        },
        (payload) => {
          const inserted = payload.new as Record<string, unknown> | null;
          if (!isRelevantChange(inserted, null)) return;

          if (inserted?.status === 'ready' && inserted.driver_id === null) {
            setStatusBanner('Nuevo pedido listo para recoger.');
            soundManager.play('order_available_driver');
          }
          scheduleReload();
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
        },
        (payload) => {
          const updated = payload.new as Record<string, unknown> | null;
          const previous = payload.old as Record<string, unknown> | null;
          if (!isRelevantChange(updated, previous)) return;

          const updatedId = updated && typeof updated.id === 'string' ? updated.id : null;
          if (
            updated?.status === 'ready' &&
            updated.driver_id === null &&
            (!updatedId || !knownOrderIdsRef.current.has(updatedId))
          ) {
            setStatusBanner('Nuevo pedido listo para recoger.');
            soundManager.play('order_available_driver');
          }
          scheduleReload();
        },
      )
      .subscribe((status) => {
        if (isCancelled) return;
        if (status === 'SUBSCRIBED') {
          setRealtimeState('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeState('reconnecting');
        }
      });

    return () => {
      isCancelled = true;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      void supabase.removeChannel(channel);
    };
  }, [userId, applyRefresh]);

  async function handleRefresh() {
    if (refreshing || loading) return;
    setRefreshing(true);
    setStatusBanner(null);

    try {
      await applyRefresh(true);
    } catch (err) {
      const message = getDataErrorMessage(err, 'No pudimos actualizar los pedidos.');
      setOrdersState((current) => ({
        ...current,
        userId,
        availableError: message,
        mineError: message,
      }));
    } finally {
      setRefreshing(false);
    }
  }

  function clearOrderError(orderId: string) {
    setOrderErrors((current) => {
      if (!(orderId in current)) return current;
      const next = { ...current };
      delete next[orderId];
      return next;
    });
  }

  async function runOrderStatusRpc(
    orderId: string,
    nextStatus: 'picked_up' | 'on_the_way' | 'delivered',
    successMessage: string,
    switchToMine = false,
  ) {
    clearOrderError(orderId);
    setStatusBanner(null);
    setBusyActions((current) => ({ ...current, [orderId]: nextStatus }));

    try {
      const { error } = await supabase.rpc('driver_update_order_status', {
        p_order_id: orderId,
        p_new_status: nextStatus,
      });

      if (error) {
        setOrderErrors((current) => ({
          ...current,
          [orderId]: getDataErrorMessage(error, 'No se pudo actualizar el pedido.'),
        }));
        return;
      }

      if (nextStatus === 'delivered') {
        soundManager.play('order_delivered');
      }
      await applyRefresh(true);
      setStatusBanner(successMessage);
      if (switchToMine) {
        setTab('mine');
      }
    } catch (err) {
      setOrderErrors((current) => ({
        ...current,
        [orderId]: getDataErrorMessage(err, 'No se pudo actualizar el pedido.'),
      }));
    } finally {
      setBusyActions((current) => {
        const next = { ...current };
        delete next[orderId];
        return next;
      });
    }
  }

  async function handleVerifyPayment(orderId: string) {
    clearOrderError(orderId);
    setStatusBanner(null);
    setBusyActions((current) => ({ ...current, [orderId]: 'verify_payment' }));

    try {
      const { error } = await supabase.rpc('verify_order_payment', {
        p_order_id: orderId,
      });

      if (error) {
        setOrderErrors((current) => ({
          ...current,
          [orderId]: getDataErrorMessage(error, 'No se pudo confirmar el pago.'),
        }));
        return;
      }

      await applyRefresh(true);
      setStatusBanner('Pago manual confirmado. Ya puedes marcar la entrega como completada.');
    } catch (err) {
      setOrderErrors((current) => ({
        ...current,
        [orderId]: getDataErrorMessage(err, 'No se pudo confirmar el pago.'),
      }));
    } finally {
      setBusyActions((current) => {
        const next = { ...current };
        delete next[orderId];
        return next;
      });
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSignOutError(null);
    setSigningOut(true);

    try {
      const result = await signOut();
      if (result.error) {
        setSignOutError(result.error);
      }
    } finally {
      setSigningOut(false);
    }
  }

  const currentOrders = tab === 'available' ? availableOrders : myOrders;
  const currentError = tab === 'available' ? availableError : mineError;

  return (
    <div className="driver-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-brand">
            <BrandLogo className="brand-mark brand-mark--sm" alt="" />
            <div className="topbar-identity">
              <span className="topbar-title">Grani · Repartidor</span>
              <span className="topbar-user">{profile?.full_name ?? user?.email ?? ''}</span>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setProfileOpen(true)}
              aria-label="Abrir mi perfil"
            >
              Mi perfil
            </button>
            <SoundToggle className="btn btn--ghost btn--sm sound-toggle" />
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
            >
              {signingOut ? 'Saliendo...' : 'Salir'}
            </button>
          </div>
        </div>

        <div className="topbar-tabs-wrap">
          <div className="tab-bar" role="tablist" aria-label="Secciones de pedidos">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'available'}
              className={tab === 'available' ? 'tab-btn tab-btn--active' : 'tab-btn'}
              onClick={() => setTab('available')}
            >
              {tab === 'available' && (
                <motion.span
                  layoutId="driver-tab-active-indicator"
                  className="tab-active-indicator"
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                />
              )}
              <span>Disponibles</span>
              <span className="tab-count">{availableOrders.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mine'}
              className={tab === 'mine' ? 'tab-btn tab-btn--active' : 'tab-btn'}
              onClick={() => setTab('mine')}
            >
              {tab === 'mine' && (
                <motion.span
                  layoutId="driver-tab-active-indicator"
                  className="tab-active-indicator"
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                />
              )}
              <span>Mis entregas</span>
              <span className="tab-count">
                {activeDeliveriesCount > 0 ? activeDeliveriesCount : myOrders.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {profileOpen && <ProfileDialog onClose={() => setProfileOpen(false)} />}
      </AnimatePresence>

      <main className="driver-main">
        {signOutError && (
          <div className="alert alert--error" role="alert">
            {signOutError}
          </div>
        )}

        <div className="refresh-row">
          <div className="refresh-meta">
            <span
              className={
                realtimeState === 'connected'
                  ? 'live-pill live-pill--connected'
                  : 'live-pill live-pill--waiting'
              }
              aria-live="polite"
            >
              {realtimeState === 'connected'
                ? 'En vivo'
                : realtimeState === 'connecting'
                  ? 'Conectando...'
                  : 'Sin tiempo real'}
            </span>
            <span className="last-updated">
              {lastUpdated ? `Actualizado: ${formatDateTime(lastUpdated)}` : 'Sin actualizar'}
            </span>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => void handleRefresh()}
            disabled={refreshing || loading}
          >
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>

        {statusBanner && (
          <div className="alert alert--success" role="status" aria-live="polite">
            {statusBanner}
          </div>
        )}

        {loading ? (
          <div className="orders-list" aria-busy="true" aria-label="Cargando pedidos">
            {[1, 2].map((item) => (
              <div key={item} className="order-card order-card--skeleton">
                <div className="skeleton-line skeleton-line--sm" />
                <div className="skeleton-line skeleton-line--lg" />
                <div className="skeleton-line skeleton-line--full" />
              </div>
            ))}
          </div>
        ) : currentError ? (
          <div className="alert alert--error alert--with-action" role="alert">
            <span>{currentError}</span>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
            >
              {refreshing ? 'Reintentando...' : 'Reintentar'}
            </button>
          </div>
        ) : currentOrders.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">
              {tab === 'available'
                ? 'No hay pedidos listos por recoger'
                : 'Aún no tienes entregas asignadas'}
            </p>
            <p className="empty-state-text">
              {tab === 'available'
                ? 'Pulsa "Actualizar" para revisar si algún comercio ya marcó un pedido como listo.'
                : 'Toma un pedido en la pestaña "Disponibles" para empezar tu entrega.'}
            </p>
          </div>
        ) : (
          <div className="orders-list">
            <AnimatePresence initial={false}>
              {currentOrders.map((order) => (
                <motion.div
                  key={order.id}
                  className="order-card-motion"
                  layout
                  variants={fadeInUp}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                >
                  <DriverOrderCard
                    order={order}
                    mode={tab}
                    busyAction={busyActions[order.id] ?? null}
                    actionError={orderErrors[order.id] ?? null}
                    onClaimOrder={(orderId) =>
                      void runOrderStatusRpc(
                        orderId,
                        'picked_up',
                        'Pedido asignado. Revisa los datos de entrega en "Mis entregas".',
                        true,
                      )
                    }
                    onMarkOnTheWay={(orderId) =>
                      void runOrderStatusRpc(
                        orderId,
                        'on_the_way',
                        'Pedido marcado como "En camino".',
                      )
                    }
                    onVerifyPayment={(orderId) => void handleVerifyPayment(orderId)}
                    onMarkDelivered={(orderId) =>
                      void runOrderStatusRpc(
                        orderId,
                        'delivered',
                        '¡Entrega completada con éxito!',
                      )
                    }
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>
    </div>
  );
}
