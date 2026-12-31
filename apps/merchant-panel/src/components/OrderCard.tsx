import { formatCOP, type OrderStatus } from '@grani/shared';
import { Clock3 } from 'lucide-react';
import { motion } from '@grani/ui';
import {
  formatDateTime,
  isClosedStatus,
  isManualTransfer,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type MerchantOrder,
} from '../types/orders';

export type BusyActionKind = 'accepted' | 'preparing' | 'ready' | 'cancelled' | 'verify_payment';

interface OrderCardProps {
  order: MerchantOrder;
  busyAction: BusyActionKind | null;
  actionError: string | null;
  merchantIsActive: boolean;
  onUpdateStatus: (orderId: string, nextStatus: OrderStatus) => void;
  onVerifyPayment: (orderId: string) => void;
}

export function OrderCard({
  order,
  busyAction,
  actionError,
  merchantIsActive,
  onUpdateStatus,
  onVerifyPayment,
}: OrderCardProps) {
  const isBusy = busyAction !== null;
  const actionsDisabled = isBusy || !merchantIsActive;
  const manualTransfer = isManualTransfer(order.payment_method);
  const canVerifyPayment =
    manualTransfer && !order.payment_verified && !isClosedStatus(order.status);

  const showPendingActions = order.status === 'pending';
  const showAcceptedActions = order.status === 'accepted';
  const showPreparingActions = order.status === 'preparing';
  const hasAnyAction =
    showPendingActions || showAcceptedActions || showPreparingActions || canVerifyPayment;

  return (
    <article className={`order-card order-card--${order.status}`}>
      <header className="order-card-header">
        <div className="order-card-title-group">
          <span className="order-code">#{order.order_code}</span>
          <time className="order-date" dateTime={order.created_at}>
            {formatDateTime(order.created_at)}
          </time>
        </div>

        <div className="order-badges">
          <span className={`status-badge status-badge--${order.status}`}>
            {ORDER_STATUS_LABELS[order.status]}
          </span>

          {manualTransfer ? (
            <span
              className={
                order.payment_verified
                  ? 'payment-badge payment-badge--verified'
                  : 'payment-badge payment-badge--pending'
              }
            >
              {PAYMENT_METHOD_LABELS[order.payment_method]} ·{' '}
              {order.payment_verified ? 'Pago confirmado' : 'Por confirmar'}
            </span>
          ) : (
            <span className="payment-badge payment-badge--cash">
              {PAYMENT_METHOD_LABELS[order.payment_method]}
            </span>
          )}
        </div>
      </header>

      {showPendingActions && (
        <p className="order-attention">
          <Clock3 size={17} strokeWidth={2} aria-hidden="true" />
          Requiere una respuesta del comercio
        </p>
      )}

      <div className="order-grid">
        <section className="order-section" aria-label="Datos de entrega">
          <h3 className="order-section-title">Entrega</h3>
          <dl className="order-meta-list">
            <div>
              <dt>Dirección</dt>
              <dd>{order.delivery_address}</dd>
            </div>
            <div>
              <dt>Referencia</dt>
              <dd>{order.delivery_landmark}</dd>
            </div>
            {order.customer_notes && (
              <div>
                <dt>Notas</dt>
                <dd className="order-notes">{order.customer_notes}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className="order-section" aria-label="Productos del pedido">
          <h3 className="order-section-title">
            Productos ({order.order_items.reduce((sum, item) => sum + item.quantity, 0)})
          </h3>

          {order.order_items.length === 0 ? (
            <p className="muted-text">Sin ítems registrados.</p>
          ) : (
            <ul className="items-list">
              {order.order_items.map((item) => (
                <li key={item.id} className="item-row">
                  <span className="item-qty">{item.quantity}×</span>
                  <span className="item-name">{item.product_name}</span>
                  <span className="item-unit">{formatCOP(item.unit_price)} c/u</span>
                  <span className="item-subtotal">{formatCOP(item.subtotal)}</span>
                </li>
              ))}
            </ul>
          )}

          <dl className="order-totals">
            <div>
              <dt>Subtotal</dt>
              <dd>{formatCOP(order.subtotal)}</dd>
            </div>
            <div>
              <dt>Domicilio</dt>
              <dd>{formatCOP(order.delivery_fee)}</dd>
            </div>
            <div className="order-totals-row--commission">
              <dt>Comisión plataforma</dt>
              <dd>{formatCOP(order.merchant_commission)}</dd>
            </div>
            <div className="order-totals-row--total">
              <dt>Total pedido</dt>
              <dd>{formatCOP(order.total_amount)}</dd>
            </div>
          </dl>
        </section>
      </div>

      {actionError && (
        <div className="alert alert--error" role="alert">
          {actionError}
        </div>
      )}

      {hasAnyAction && (
        <footer className="order-actions">
          {canVerifyPayment && (
            <motion.button
              type="button"
              className="btn btn--payment"
              whileTap={{ scale: 0.96 }}
              disabled={actionsDisabled}
              onClick={() => onVerifyPayment(order.id)}
            >
              {busyAction === 'verify_payment' ? 'Confirmando pago...' : 'Confirmar pago'}
            </motion.button>
          )}

          {showPendingActions && (
            <>
              <motion.button
                type="button"
                className="btn btn--primary"
                whileTap={{ scale: 0.96 }}
                disabled={actionsDisabled}
                onClick={() => onUpdateStatus(order.id, 'accepted')}
              >
                {busyAction === 'accepted' ? 'Aceptando...' : 'Aceptar'}
              </motion.button>
              <motion.button
                type="button"
                className="btn btn--danger"
                whileTap={{ scale: 0.96 }}
                disabled={actionsDisabled}
                onClick={() => onUpdateStatus(order.id, 'cancelled')}
              >
                {busyAction === 'cancelled' ? 'Cancelando...' : 'Cancelar'}
              </motion.button>
            </>
          )}

          {showAcceptedActions && (
            <>
              <motion.button
                type="button"
                className="btn btn--primary"
                whileTap={{ scale: 0.96 }}
                disabled={actionsDisabled}
                onClick={() => onUpdateStatus(order.id, 'preparing')}
              >
                {busyAction === 'preparing' ? 'Actualizando...' : 'Preparando'}
              </motion.button>
              <motion.button
                type="button"
                className="btn btn--danger"
                whileTap={{ scale: 0.96 }}
                disabled={actionsDisabled}
                onClick={() => onUpdateStatus(order.id, 'cancelled')}
              >
                {busyAction === 'cancelled' ? 'Cancelando...' : 'Cancelar'}
              </motion.button>
            </>
          )}

          {showPreparingActions && (
            <motion.button
              type="button"
              className="btn btn--ready"
              whileTap={{ scale: 0.96 }}
              disabled={actionsDisabled}
              onClick={() => onUpdateStatus(order.id, 'ready')}
            >
              {busyAction === 'ready' ? 'Marcando listo...' : 'Listo para recoger'}
            </motion.button>
          )}
        </footer>
      )}
    </article>
  );
}
