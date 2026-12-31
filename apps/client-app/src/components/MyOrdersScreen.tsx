import { useCallback, useEffect, useRef, useState } from 'react';
import { Bike } from 'lucide-react';
import { formatCOP, type OrderStatus } from '@grani/shared';
import { graniSpring, motion, soundManager } from '@grani/ui';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import {
  formatDateTime,
  getOrderStepIndex,
  getPaymentMethodLabel,
  isOrderStatus,
  ORDER_PROGRESS_STEPS,
  ORDER_STATUS_LABELS,
  type CustomerOrder,
  type CustomerOrderMerchant,
} from '../types/order';
import { getDataErrorMessage } from '../utils/errors';

const CUSTOMER_ORDERS_SELECT = `
  id,
  order_code,
  customer_id,
  merchant_id,
  status,
  payment_method,
  payment_verified,
  total_amount,
  created_at,
  updated_at,
  merchant:merchants (
    name
  )
`;

interface RawCustomerOrderRow extends Omit<CustomerOrder, 'merchant'> {
  merchant: CustomerOrderMerchant | CustomerOrderMerchant[] | null;
}

interface OrdersState {
  userId: string;
  items: CustomerOrder[];
  error: string | null;
}

type RealtimeConnectionState = 'connecting' | 'connected' | 'reconnecting';

const EMPTY_ORDERS_STATE: OrdersState = {
  userId: '',
  items: [],
  error: null,
};

function normalizeOrders(rows: RawCustomerOrderRow[] | null): CustomerOrder[] {
  return (rows ?? []).map((row) => ({
    ...row,
    merchant: Array.isArray(row.merchant) ? (row.merchant[0] ?? null) : row.merchant,
  }));
}

interface OrderProgressProps {
  orderId: string;
  status: OrderStatus;
}

function getOrderGuidance(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'El comercio debe confirmar si puede preparar este pedido.';
    case 'accepted':
      return 'El comercio confirmó tu pedido.';
    case 'preparing':
      return 'El comercio está preparando tu pedido.';
    case 'ready':
      return 'Tu pedido está listo para que lo recoja el domiciliario.';
    case 'picked_up':
      return 'El domiciliario ya recogió tu pedido.';
    case 'on_the_way':
      return 'El domiciliario va en camino a la dirección registrada.';
    case 'delivered':
      return 'Este pedido figura como entregado.';
    case 'cancelled':
      return 'Este pedido fue cancelado.';
  }
}

function OrderProgress({ orderId, status }: OrderProgressProps) {
  if (status === 'cancelled') {
    return (
      <div className="progress-cancelled" role="status">
        Este pedido fue cancelado.
      </div>
    );
  }

  const currentIndex = getOrderStepIndex(status);
  const progressPercent =
    currentIndex <= 0 ? 0 : Math.round((currentIndex / (ORDER_PROGRESS_STEPS.length - 1)) * 100);

  return (
    <div
      className="order-progress"
      role="group"
      aria-label={`Progreso: ${ORDER_STATUS_LABELS[status]}`}
    >
      <p className="progress-summary">
        <strong>{ORDER_STATUS_LABELS[status]}</strong>
        <span>
          Etapa {currentIndex + 1} de {ORDER_PROGRESS_STEPS.length}
        </span>
      </p>
      <p className="progress-guidance">{getOrderGuidance(status)}</p>
      <div className="progress-track" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
        <motion.span
          layout
          layoutId={`order-progress-motor-${orderId}`}
          className="progress-motor"
          style={{ left: `${5 + progressPercent * 0.9}%` }}
          transition={graniSpring}
        >
          <Bike size={22} strokeWidth={2.1} aria-hidden="true" />
        </motion.span>
      </div>

      <ol className="progress-steps" aria-label="Etapas del pedido">
        {ORDER_PROGRESS_STEPS.map((step, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent = index === currentIndex;
          const stepClass = isCurrent
            ? 'progress-step progress-step--current'
            : isCompleted
              ? 'progress-step progress-step--done'
              : 'progress-step';

          return (
            <li key={step.status} className={stepClass} aria-current={isCurrent ? 'step' : undefined}>
              {isCurrent && (
                <motion.span
                  layoutId={`order-progress-step-${orderId}`}
                  className="progress-active-indicator"
                  transition={graniSpring}
                />
              )}
              <span className="progress-dot" aria-hidden="true" />
              <span className="sr-only">{step.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface MyOrdersScreenProps {
  onBackToCatalog: () => void;
}

export function MyOrdersScreen({ onBackToCatalog }: MyOrdersScreenProps) {
  const { user } = useAuth();
  const userId = user?.id ?? '';

  const [ordersState, setOrdersState] = useState<OrdersState>(EMPTY_ORDERS_STATE);
  const ordersStateRef = useRef(ordersState);
  const [refreshing, setRefreshing] = useState(false);
  const [realtimeState, setRealtimeState] = useState<RealtimeConnectionState>('connecting');

  const isCurrent = userId !== '' && ordersState.userId === userId;
  const orders = isCurrent ? ordersState.items : [];
  const error = isCurrent ? ordersState.error : null;
  const loading = userId !== '' && !isCurrent;

  useEffect(() => {
    ordersStateRef.current = ordersState;
  }, [ordersState]);

  const fetchOrders = useCallback(async (currentUserId: string) => {
    const { data, error: queryError } = await supabase
      .from('orders')
      .select(CUSTOMER_ORDERS_SELECT)
      .eq('customer_id', currentUserId)
      .order('created_at', { ascending: false });

    if (queryError) {
      return {
        items: [] as CustomerOrder[],
        error: getDataErrorMessage(queryError, 'No pudimos cargar tus pedidos.'),
      };
    }

    return {
      items: normalizeOrders(data as RawCustomerOrderRow[] | null),
      error: null,
    };
  }, []);

  useEffect(() => {
    if (!userId) return;

    let isCancelled = false;

    async function loadInitial() {
      try {
        const result = await fetchOrders(userId);
        if (isCancelled) return;
        setOrdersState({
          userId,
          items: result.items,
          error: result.error,
        });
      } catch (err) {
        if (isCancelled) return;
        setOrdersState({
          userId,
          items: [],
          error: getDataErrorMessage(err, 'No pudimos cargar tus pedidos.'),
        });
      }
    }

    void loadInitial();

    return () => {
      isCancelled = true;
    };
  }, [userId, fetchOrders]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`customer-orders-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `customer_id=eq.${userId}`,
        },
        (payload) => {
          const updated = payload.new as Record<string, unknown> | null;
          if (!updated || typeof updated.id !== 'string') return;

          const updatedStatus = isOrderStatus(updated.status) ? updated.status : null;
          const previousStatus = ordersStateRef.current.items.find(
            (order) => order.id === updated.id,
          )?.status;
          if (updatedStatus && previousStatus && updatedStatus !== previousStatus) {
            if (updatedStatus === 'delivered') {
              soundManager.play('order_delivered');
            } else if (
              getOrderStepIndex(updatedStatus) > getOrderStepIndex(previousStatus)
            ) {
              soundManager.play('order_status_up');
            }
          }

          setOrdersState((current) => {
            if (current.userId !== userId) return current;

            const updatedId = updated.id;
            const exists = current.items.some((order) => order.id === updatedId);
            if (!exists) return current;

            return {
              ...current,
              items: current.items.map((order) => {
                if (order.id !== updatedId) return order;

                return {
                  ...order,
                  status: isOrderStatus(updated.status) ? updated.status : order.status,
                  payment_verified:
                    typeof updated.payment_verified === 'boolean'
                      ? updated.payment_verified
                      : order.payment_verified,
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
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeState('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeState('reconnecting');
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  async function handleRefresh() {
    if (!userId || refreshing || loading) return;
    setRefreshing(true);

    try {
      const result = await fetchOrders(userId);
      setOrdersState((current) => {
        if (current.userId !== userId && result.error) return current;
        return {
          userId,
          items: result.error
            ? current.userId === userId
              ? current.items
              : []
            : result.items,
          error: result.error,
        };
      });
    } catch (err) {
      setOrdersState((current) => ({
        userId,
        items: current.userId === userId ? current.items : [],
        error: getDataErrorMessage(err, 'No pudimos actualizar tus pedidos.'),
      }));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="screen-stack">
      <div className="back-row">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onBackToCatalog}>
          ← Volver a comercios
        </button>

        <div className="orders-top-controls">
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

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => void handleRefresh()}
            disabled={refreshing || loading}
          >
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>
      </div>

      <section className="section-header" aria-labelledby="my-orders-heading">
        <div>
          <h1 id="my-orders-heading" className="catalog-title">
            Mis pedidos
          </h1>
          <p className="catalog-subtitle">
            El estado de tus pedidos se actualiza automáticamente en tiempo real.
          </p>
        </div>

        {!loading && !error && (
          <span className="count-pill">
            {orders.length} {orders.length === 1 ? 'pedido' : 'pedidos'}
          </span>
        )}
      </section>

      {loading ? (
        <div className="orders-list" aria-busy="true" aria-label="Cargando tus pedidos">
          {[1, 2].map((item) => (
            <div key={item} className="order-track-card order-track-card--skeleton">
              <div className="skeleton-line skeleton-line--sm" />
              <div className="skeleton-line skeleton-line--md" />
              <div className="skeleton-line skeleton-line--lg" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="alert alert--error alert--with-action" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
          >
            {refreshing ? 'Reintentando...' : 'Reintentar'}
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-title">Todavía no has realizado pedidos</p>
          <p className="empty-state-text">
            Explora comercios y servicios cerca de ti para hacer tu primer pedido.
          </p>
        </div>
      ) : (
        <ul className="orders-list">
          {orders.map((order) => {
            const isManualPayment = order.payment_method !== 'cash';

            return (
              <li
                key={order.id}
                className={`order-track-card order-track-card--${order.status}`}
              >
                <div className="order-track-header">
                  <div className="order-track-title-group">
                    <span className="order-track-code">#{order.order_code}</span>
                    <time className="order-track-date" dateTime={order.created_at}>
                      {formatDateTime(order.created_at)}
                    </time>
                  </div>

                  <span className={`order-status-pill order-status-pill--${order.status}`}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </span>
                </div>

                <OrderProgress orderId={order.id} status={order.status} />

                <dl className="order-track-meta">
                  <div className="order-track-row">
                    <dt>Comercio</dt>
                    <dd>{order.merchant?.name ?? 'Comercio'}</dd>
                  </div>
                  <div className="order-track-row">
                    <dt>Pago</dt>
                    <dd>
                      {getPaymentMethodLabel(order.payment_method)}
                      {isManualPayment && (
                        <span
                          className={
                            order.payment_verified
                              ? 'inline-payment-tag inline-payment-tag--ok'
                              : 'inline-payment-tag inline-payment-tag--pending'
                          }
                        >
                          {order.payment_verified ? 'Confirmado' : 'Por verificar'}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="order-track-row order-track-row--total">
                    <dt>Total</dt>
                    <dd>{formatCOP(order.total_amount)}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
