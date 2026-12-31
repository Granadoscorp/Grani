import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Merchant, OrderStatus } from '@grani/shared';
import { ClipboardList, Settings2, Utensils } from 'lucide-react';
import {
  AnimatePresence,
  BrandLogo,
  fadeInUp,
  graniSnappy,
  motion,
  SoundToggle,
  soundManager,
} from '@grani/ui';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import { formatDateTime, isClosedStatus, type MerchantOrder } from '../types/orders';
import { getDataErrorMessage } from '../utils/errors';
import { normalizeSearchText } from '../utils/search';
import { MerchantMenu } from './MerchantMenu';
import { MerchantSettings } from './MerchantSettings';
import { OrderCard, type BusyActionKind } from './OrderCard';

const ORDERS_SELECT = `
  id,
  order_code,
  customer_id,
  merchant_id,
  driver_id,
  zone_id,
  status,
  payment_method,
  payment_verified,
  payment_verified_at,
  delivery_address,
  delivery_landmark,
  customer_notes,
  subtotal,
  delivery_fee,
  merchant_commission,
  total_amount,
  created_at,
  updated_at,
  order_items (
    id,
    order_id,
    product_id,
    product_name,
    unit_price,
    quantity,
    subtotal
  )
`;

type FilterKey = 'all' | 'active' | 'pending' | 'preparing' | 'ready' | 'closed';
type MerchantSection = 'orders' | 'menu' | 'settings';
type RealtimeConnectionState = 'connecting' | 'connected' | 'reconnecting';

function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    value === 'pending' ||
    value === 'accepted' ||
    value === 'preparing' ||
    value === 'ready' ||
    value === 'picked_up' ||
    value === 'on_the_way' ||
    value === 'delivered' ||
    value === 'cancelled'
  );
}

interface OrdersState {
  merchantId: string;
  items: MerchantOrder[];
  error: string | null;
  lastUpdated: string | null;
}

const EMPTY_ORDERS_STATE: OrdersState = {
  merchantId: '',
  items: [],
  error: null,
  lastUpdated: null,
};

const FILTER_OPTIONS: ReadonlyArray<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Todos' },
  { key: 'active', label: 'Activos' },
  { key: 'pending', label: 'Pendientes' },
  { key: 'preparing', label: 'Preparando' },
  { key: 'ready', label: 'Listos' },
  { key: 'closed', label: 'Cerrados' },
];

function matchesFilter(order: MerchantOrder, filter: FilterKey): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'active':
      return !isClosedStatus(order.status);
    case 'pending':
      return order.status === 'pending';
    case 'preparing':
      return order.status === 'accepted' || order.status === 'preparing';
    case 'ready':
      return order.status === 'ready';
    case 'closed':
      return isClosedStatus(order.status);
  }
}

interface OrdersDashboardProps {
  merchants: Merchant[];
}

export function OrdersDashboard({ merchants }: OrdersDashboardProps) {
  const { user, signOut, updateMerchant } = useAuth();

  const [selectedMerchantId, setSelectedMerchantId] = useState<string>(
    () => merchants[0]?.id ?? '',
  );
  const [activeSection, setActiveSection] = useState<MerchantSection>('orders');
  const selectedMerchant =
    merchants.find((merchant) => merchant.id === selectedMerchantId) ?? merchants[0];

  const [ordersState, setOrdersState] = useState<OrdersState>(EMPTY_ORDERS_STATE);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('active');
  const [orderSearch, setOrderSearch] = useState('');

  const [busyActions, setBusyActions] = useState<Record<string, BusyActionKind>>({});
  const [orderErrors, setOrderErrors] = useState<Record<string, string>>({});
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [realtimeState, setRealtimeState] = useState<RealtimeConnectionState>('connecting');

  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const activeMerchantId = selectedMerchant?.id ?? '';
  const isOrdersCurrent = activeMerchantId !== '' && ordersState.merchantId === activeMerchantId;
  const orders = useMemo(
    () => (isOrdersCurrent ? ordersState.items : []),
    [isOrdersCurrent, ordersState.items],
  );
  const ordersError = isOrdersCurrent ? ordersState.error : null;
  const ordersLoading = activeMerchantId !== '' && !isOrdersCurrent;
  const lastUpdated = isOrdersCurrent ? ordersState.lastUpdated : null;
  const normalizedOrderSearch = normalizeSearchText(orderSearch);

  const fetchOrdersForMerchant = useCallback(async (merchantId: string) => {
    const { data, error } = await supabase
      .from('orders')
      .select(ORDERS_SELECT)
      .eq('merchant_id', merchantId)
      .order('created_at', { ascending: false });

    if (error) {
      return {
        items: [] as MerchantOrder[],
        error: getDataErrorMessage(error, 'No pudimos cargar los pedidos de este comercio.'),
      };
    }

    const rows = ((data ?? []) as MerchantOrder[]).map((row) => ({
      ...row,
      order_items: Array.isArray(row.order_items) ? row.order_items : [],
    }));

    return { items: rows, error: null };
  }, []);

  useEffect(() => {
    if (!activeMerchantId) return;

    let isCancelled = false;

    async function loadInitialOrders() {
      try {
        const result = await fetchOrdersForMerchant(activeMerchantId);
        if (isCancelled) return;
        setOrdersState({
          merchantId: activeMerchantId,
          items: result.items,
          error: result.error,
          lastUpdated: result.error ? null : new Date().toISOString(),
        });
      } catch (err) {
        if (isCancelled) return;
        setOrdersState({
          merchantId: activeMerchantId,
          items: [],
          error: getDataErrorMessage(err, 'No pudimos cargar los pedidos de este comercio.'),
          lastUpdated: null,
        });
      }
    }

    void loadInitialOrders();

    return () => {
      isCancelled = true;
    };
  }, [activeMerchantId, fetchOrdersForMerchant]);

  useEffect(() => {
    if (!activeMerchantId) return;

    let isCancelled = false;

    const channel = supabase
      .channel(`merchant-orders-${activeMerchantId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'orders',
          filter: `merchant_id=eq.${activeMerchantId}`,
        },
        (payload) => {
          const inserted = payload.new as Record<string, unknown> | null;
          const orderCode =
            inserted && typeof inserted.order_code === 'string'
              ? ` #${inserted.order_code}`
              : '';

          soundManager.play('order_new_merchant');

          setActionBanner(`Nuevo pedido recibido${orderCode}.`);

          void fetchOrdersForMerchant(activeMerchantId).then((result) => {
            if (isCancelled) return;
            setOrdersState((current) => {
              if (current.merchantId !== activeMerchantId && result.error) return current;
              return {
                merchantId: activeMerchantId,
                items: result.error
                  ? current.merchantId === activeMerchantId
                    ? current.items
                    : []
                  : result.items,
                error: result.error,
                lastUpdated: result.error ? current.lastUpdated : new Date().toISOString(),
              };
            });
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `merchant_id=eq.${activeMerchantId}`,
        },
        (payload) => {
          const updated = payload.new as Record<string, unknown> | null;
          if (!updated || typeof updated.id !== 'string') return;

          const updatedId = updated.id;
          let needsReload = false;

          setOrdersState((current) => {
            if (current.merchantId !== activeMerchantId) {
              needsReload = true;
              return current;
            }

            const exists = current.items.some((order) => order.id === updatedId);
            if (!exists) {
              needsReload = true;
              return current;
            }

            return {
              ...current,
              lastUpdated: new Date().toISOString(),
              items: current.items.map((order) => {
                if (order.id !== updatedId) return order;

                return {
                  ...order,
                  status: isOrderStatus(updated.status) ? updated.status : order.status,
                  driver_id:
                    typeof updated.driver_id === 'string' || updated.driver_id === null
                      ? updated.driver_id
                      : order.driver_id,
                  payment_verified:
                    typeof updated.payment_verified === 'boolean'
                      ? updated.payment_verified
                      : order.payment_verified,
                  payment_verified_at:
                    typeof updated.payment_verified_at === 'string' ||
                    updated.payment_verified_at === null
                      ? updated.payment_verified_at
                      : order.payment_verified_at,
                  total_amount:
                    typeof updated.total_amount === 'number'
                      ? updated.total_amount
                      : order.total_amount,
                  updated_at:
                    typeof updated.updated_at === 'string'
                      ? updated.updated_at
                      : order.updated_at,
                };
              }),
            };
          });

          if (needsReload) {
            void fetchOrdersForMerchant(activeMerchantId).then((result) => {
              if (isCancelled || result.error) return;
              setOrdersState({
                merchantId: activeMerchantId,
                items: result.items,
                error: null,
                lastUpdated: new Date().toISOString(),
              });
            });
          }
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
      void supabase.removeChannel(channel);
    };
  }, [activeMerchantId, fetchOrdersForMerchant]);

  const handleRefresh = useCallback(async () => {
    if (!activeMerchantId || refreshing) return;
    setRefreshing(true);
    setActionBanner(null);

    try {
      const result = await fetchOrdersForMerchant(activeMerchantId);
      setOrdersState((current) => ({
        merchantId: activeMerchantId,
        items: result.error ? (current.merchantId === activeMerchantId ? current.items : []) : result.items,
        error: result.error,
        lastUpdated: result.error ? current.lastUpdated : new Date().toISOString(),
      }));
    } catch (err) {
      setOrdersState((current) => ({
        merchantId: activeMerchantId,
        items: current.merchantId === activeMerchantId ? current.items : [],
        error: getDataErrorMessage(err, 'No pudimos actualizar los pedidos.'),
        lastUpdated: current.lastUpdated,
      }));
    } finally {
      setRefreshing(false);
    }
  }, [activeMerchantId, fetchOrdersForMerchant, refreshing]);

  async function handleUpdateStatus(orderId: string, nextStatus: OrderStatus) {
    if (
      nextStatus !== 'accepted' &&
      nextStatus !== 'preparing' &&
      nextStatus !== 'ready' &&
      nextStatus !== 'cancelled'
    ) {
      return;
    }

    setOrderErrors((current) => {
      const next = { ...current };
      delete next[orderId];
      return next;
    });
    setActionBanner(null);
    setBusyActions((current) => ({ ...current, [orderId]: nextStatus }));

    try {
      const { error } = await supabase.rpc('merchant_update_order_status', {
        p_order_id: orderId,
        p_new_status: nextStatus,
      });

      if (error) {
        setOrderErrors((current) => ({
          ...current,
          [orderId]: getDataErrorMessage(
            error,
            'No se pudo actualizar el estado del pedido.',
          ),
        }));
        return;
      }

      const refreshed = await fetchOrdersForMerchant(activeMerchantId);
      setOrdersState((current) => {
        if (current.merchantId !== activeMerchantId && refreshed.error) {
          return current;
        }
        return {
          merchantId: activeMerchantId,
          items: refreshed.error
            ? current.merchantId === activeMerchantId
              ? current.items
              : []
            : refreshed.items,
          error: refreshed.error,
          lastUpdated: refreshed.error ? current.lastUpdated : new Date().toISOString(),
        };
      });
      setActionBanner('Estado del pedido actualizado correctamente.');
    } catch (err) {
      setOrderErrors((current) => ({
        ...current,
        [orderId]: getDataErrorMessage(err, 'No se pudo actualizar el estado del pedido.'),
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
    setOrderErrors((current) => {
      const next = { ...current };
      delete next[orderId];
      return next;
    });
    setActionBanner(null);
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

      const refreshed = await fetchOrdersForMerchant(activeMerchantId);
      setOrdersState((current) => {
        if (current.merchantId !== activeMerchantId && refreshed.error) {
          return current;
        }
        return {
          merchantId: activeMerchantId,
          items: refreshed.error
            ? current.merchantId === activeMerchantId
              ? current.items
              : []
            : refreshed.items,
          error: refreshed.error,
          lastUpdated: refreshed.error ? current.lastUpdated : new Date().toISOString(),
        };
      });
      setActionBanner('Pago manual confirmado y registrado.');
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

  const matchingOrders = useMemo(() => {
    if (!normalizedOrderSearch) return orders;

    return orders.filter((order) =>
      [
        order.order_code,
        order.delivery_address,
        order.delivery_landmark,
        order.customer_notes ?? '',
        ...order.order_items.map((item) => item.product_name),
      ].some((value) => normalizeSearchText(value).includes(normalizedOrderSearch)),
    );
  }, [orders, normalizedOrderSearch]);

  const filterCounts = useMemo<Record<FilterKey, number>>(
    () => ({
      all: matchingOrders.length,
      active: matchingOrders.filter((order) => matchesFilter(order, 'active')).length,
      pending: matchingOrders.filter((order) => matchesFilter(order, 'pending')).length,
      preparing: matchingOrders.filter((order) => matchesFilter(order, 'preparing')).length,
      ready: matchingOrders.filter((order) => matchesFilter(order, 'ready')).length,
      closed: matchingOrders.filter((order) => matchesFilter(order, 'closed')).length,
    }),
    [matchingOrders],
  );

  const visibleOrders = useMemo(
    () =>
      matchingOrders
        .filter((order) => matchesFilter(order, filter))
        .sort(
          (left, right) =>
            Number(right.status === 'pending') - Number(left.status === 'pending'),
        ),
    [matchingOrders, filter],
  );
  const pendingOrdersCount = orders.filter((order) => order.status === 'pending').length;

  if (!selectedMerchant) {
    return null;
  }

  return (
    <div className="panel-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-brand">
            <BrandLogo className="brand-mark brand-mark--sm" alt="" />
            <div className="topbar-identity">
              <span className="topbar-title">Grani · Panel de Comercio</span>
              <span className="topbar-user">{user?.email ?? ''}</span>
            </div>
          </div>

          <div className="topbar-actions">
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
            <SoundToggle className="btn btn--secondary btn--sm sound-toggle" />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => void handleRefresh()}
              disabled={refreshing || ordersLoading}
            >
              {refreshing ? 'Actualizando...' : 'Actualizar'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
            >
              {signingOut ? 'Saliendo...' : 'Cerrar sesión'}
            </button>
          </div>
        </div>
      </header>

      <main className="dashboard-main">
        {signOutError && (
          <div className="alert alert--error" role="alert">
            {signOutError}
          </div>
        )}

        <section className="merchant-banner" aria-label="Información del comercio">
          <div className="merchant-banner-info">
            <div className="merchant-banner-title-row">
              <h1 className="dashboard-title">{selectedMerchant.name}</h1>
              <span
                className={
                  selectedMerchant.is_active
                    ? selectedMerchant.is_open
                      ? 'store-pill store-pill--open'
                      : 'store-pill store-pill--closed'
                    : 'store-pill store-pill--inactive'
                }
              >
                {!selectedMerchant.is_active
                  ? 'Comercio inactivo'
                  : selectedMerchant.is_open
                    ? 'Abierto'
                    : 'Cerrado'}
              </span>
            </div>
            <p className="merchant-banner-meta">
              {selectedMerchant.category} · {selectedMerchant.address} · Tel:{' '}
              {selectedMerchant.phone}
            </p>
            {lastUpdated && (
              <p className="last-updated">
                Última actualización: {formatDateTime(lastUpdated)}
              </p>
            )}
          </div>

          {merchants.length > 1 && (
            <div className="field merchant-switcher">
              <label htmlFor="merchant-select" className="field-label">
                Cambiar comercio
              </label>
              <select
                id="merchant-select"
                className="field-select"
                value={selectedMerchant.id}
                onChange={(event) => {
                  setSelectedMerchantId(event.target.value);
                  setOrderSearch('');
                  setOrderErrors({});
                  setActionBanner(null);
                }}
              >
                {merchants.map((merchant) => (
                  <option key={merchant.id} value={merchant.id}>
                    {merchant.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        {!selectedMerchant.is_active && (
          <div className="alert alert--warning" role="alert">
            Este comercio está marcado como inactivo. Puedes consultar el historial, pero no
            procesar cambios de estado hasta que sea reactivado.
          </div>
        )}

        <div className="merchant-workspace">
          <nav className="merchant-section-tabs" role="tablist" aria-label="Secciones del comercio">
            {(
              [
                ['orders', 'Pedidos', ClipboardList],
                ['menu', 'Menú', Utensils],
                ['settings', 'Configuración', Settings2],
              ] as const
            ).map(([key, label, Icon]) => {
              const isActive = activeSection === key;
              return (
                <motion.button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={
                    key === 'orders' && pendingOrdersCount > 0
                      ? `${label}, ${pendingOrdersCount} pedidos pendientes`
                      : label
                  }
                  className={
                    isActive
                      ? 'merchant-section-tab merchant-section-tab--active'
                      : 'merchant-section-tab'
                  }
                  onClick={() => setActiveSection(key)}
                  whileTap={{ scale: 0.97 }}
                  transition={graniSnappy}
                >
                  {isActive && (
                    <motion.span
                      layoutId="merchant-nav-indicator"
                      className="merchant-section-tab-indicator"
                      transition={graniSnappy}
                    />
                  )}
                  <Icon className="merchant-section-tab-icon" size={19} strokeWidth={2} aria-hidden="true" />
                  <span className="merchant-section-tab-label">{label}</span>
                  {key === 'orders' && pendingOrdersCount > 0 && (
                    <motion.span
                      className="merchant-section-tab-count"
                      aria-hidden="true"
                      animate={{ scale: [1, 1.035, 1] }}
                      transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                    >
                      {pendingOrdersCount}
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
          </nav>

          <div className="merchant-workspace-content">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeSection}
                className="merchant-section-content"
                variants={fadeInUp}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
            {activeSection === 'orders' ? (
              <>
                {actionBanner && (
                  <div className="alert alert--success" role="status" aria-live="polite">
                    {actionBanner}
                  </div>
                )}

                <section className="orders-toolbar" aria-label="Filtros de pedidos">
                  <div className="filter-tabs" role="tablist" aria-label="Filtrar pedidos por estado">
                    {FILTER_OPTIONS.map((option) => {
                      const active = filter === option.key;
                      return (
                        <button
                          key={option.key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          className={active ? 'filter-tab filter-tab--active' : 'filter-tab'}
                          onClick={() => setFilter(option.key)}
                        >
                          {active && (
                            <motion.span
                              layoutId="merchant-filter-active-indicator"
                              className="filter-tab-indicator"
                              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                            />
                          )}
                          <span>{option.label}</span>
                          <span className="filter-count">{filterCounts[option.key]}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <div className="orders-search">
                  <label className="sr-only" htmlFor="order-search">
                    Buscar por código, dirección o producto
                  </label>
                  <input
                    id="order-search"
                    type="search"
                    className="field-input"
                    placeholder="Buscar pedido, dirección o producto"
                    value={orderSearch}
                    onChange={(event) => setOrderSearch(event.target.value)}
                  />
                  {orderSearch && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => setOrderSearch('')}
                    >
                      Limpiar
                    </button>
                  )}
                </div>

                {ordersLoading ? (
                  <div className="orders-list" aria-busy="true" aria-label="Cargando pedidos">
                    {[1, 2, 3].map((item) => (
                      <div key={item} className="order-card order-card--skeleton">
                        <div className="skeleton-line skeleton-line--sm" />
                        <div className="skeleton-line skeleton-line--md" />
                        <div className="skeleton-line skeleton-line--full" />
                      </div>
                    ))}
                  </div>
                ) : ordersError ? (
                  <div className="alert alert--error alert--with-action" role="alert">
                    <span>{ordersError}</span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => void handleRefresh()}
                      disabled={refreshing}
                    >
                      {refreshing ? 'Reintentando...' : 'Reintentar'}
                    </button>
                  </div>
                ) : visibleOrders.length === 0 ? (
                  <div className="empty-state">
                    <p className="empty-state-title">
                      {orders.length === 0
                        ? 'Aún no hay pedidos para este comercio'
                        : matchingOrders.length === 0
                          ? 'No encontramos pedidos con esa búsqueda'
                          : 'No hay pedidos en este filtro'}
                    </p>
                    <p className="empty-state-text">
                      {orders.length === 0
                        ? 'Pulsa "Actualizar" para revisar si han llegado nuevos pedidos.'
                        : matchingOrders.length === 0
                          ? 'Prueba con otro código, dirección o nombre de producto.'
                          : 'Prueba cambiando de filtro o pulsa "Actualizar".'}
                    </p>
                  </div>
                ) : (
                  <div className="orders-list">
                    <AnimatePresence initial={false}>
                      {visibleOrders.map((order) => (
                        <motion.div
                          key={order.id}
                          className="order-card-motion"
                          layout
                          variants={fadeInUp}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                        >
                          <OrderCard
                            order={order}
                            busyAction={busyActions[order.id] ?? null}
                            actionError={orderErrors[order.id] ?? null}
                            merchantIsActive={selectedMerchant.is_active}
                            onUpdateStatus={(orderId, nextStatus) =>
                              void handleUpdateStatus(orderId, nextStatus)
                            }
                            onVerifyPayment={(orderId) => void handleVerifyPayment(orderId)}
                          />
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </>
            ) : activeSection === 'menu' ? (
              <MerchantMenu key={selectedMerchant.id} merchantId={selectedMerchant.id} />
            ) : (
              <MerchantSettings
                key={selectedMerchant.id}
                merchant={selectedMerchant}
                onSave={updateMerchant}
              />
            )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}
