import { formatCOP } from '@grani/shared';
import { motion } from '@grani/ui';
import {
  formatDateTime,
  isManualTransfer,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type DriverOrder,
} from '../types/driver';

export type DriverBusyAction = 'picked_up' | 'on_the_way' | 'delivered' | 'verify_payment';

interface DriverOrderCardProps {
  order: DriverOrder;
  mode: 'available' | 'mine';
  busyAction: DriverBusyAction | null;
  actionError: string | null;
  onClaimOrder: (orderId: string) => void;
  onMarkOnTheWay: (orderId: string) => void;
  onVerifyPayment: (orderId: string) => void;
  onMarkDelivered: (orderId: string) => void;
}

export function DriverOrderCard({
  order,
  mode,
  busyAction,
  actionError,
  onClaimOrder,
  onMarkOnTheWay,
  onVerifyPayment,
  onMarkDelivered,
}: DriverOrderCardProps) {
  const isBusy = busyAction !== null;
  const manualTransfer = isManualTransfer(order.payment_method);
  const needsPaymentConfirmation =
    mode === 'mine' &&
    order.status === 'on_the_way' &&
    manualTransfer &&
    !order.payment_verified;

  const totalLabel =
    order.payment_method === 'cash'
      ? 'Cobrar en efectivo'
      : order.payment_verified
        ? 'Total (pago confirmado)'
        : 'Total a verificar';
  const merchantPhone = order.merchant?.phone.replace(/[^\d+]/g, '') ?? '';

  return (
    <article className={`order-card order-card--${order.status}`}>
      <header className="order-header">
        <div className="order-title-group">
          <span className="order-code">#{order.order_code}</span>
          <time className="order-time" dateTime={order.created_at}>
            {formatDateTime(order.created_at)}
          </time>
        </div>

        <span className={`status-badge status-badge--${order.status}`}>
          {ORDER_STATUS_LABELS[order.status]}
        </span>
      </header>

      <div className="payment-strip">
        <div className="payment-strip-info">
          <span className="payment-strip-label">{totalLabel}</span>
          <strong className="payment-strip-total">{formatCOP(order.total_amount)}</strong>
        </div>

        <span
          className={
            manualTransfer
              ? order.payment_verified
                ? 'payment-pill payment-pill--verified'
                : 'payment-pill payment-pill--pending'
              : 'payment-pill payment-pill--cash'
          }
        >
          {PAYMENT_METHOD_LABELS[order.payment_method]}
          {manualTransfer ? (order.payment_verified ? ' · Confirmado' : ' · Sin confirmar') : ''}
        </span>
      </div>

      {order.merchant && (
        <section className="info-block" aria-label="Punto de recogida">
          <span className="info-block-title">Recoger en</span>
          <p className="info-primary">{order.merchant.name}</p>
          <p className="info-secondary">{order.merchant.address}</p>
          {order.merchant.landmark && (
            <p className="info-secondary">Ref: {order.merchant.landmark}</p>
          )}
          <p className="info-secondary">Tel comercio: {order.merchant.phone}</p>
          {merchantPhone && (
            <a
              className="btn btn--secondary btn--lg btn--full driver-contact-action"
              href={`tel:${merchantPhone}`}
            >
              Llamar al comercio
            </a>
          )}
        </section>
      )}

      <section className="info-block" aria-label="Destino de entrega">
        <span className="info-block-title">Entregar en</span>
        <p className="info-primary">{order.delivery_address}</p>
        <p className="info-secondary">Ref: {order.delivery_landmark}</p>
        {order.customer_notes && (
          <p className="customer-notes">Nota: {order.customer_notes}</p>
        )}
      </section>

      {actionError && (
        <div className="alert alert--error" role="alert">
          {actionError}
        </div>
      )}

      {mode === 'available' && order.status === 'ready' && (
        <div className="card-actions">
          <motion.button
            type="button"
            className="btn btn--primary btn--lg btn--full"
            whileTap={{ scale: 0.96 }}
            onClick={() => onClaimOrder(order.id)}
            disabled={isBusy}
          >
            {busyAction === 'picked_up' ? 'Tomando pedido...' : 'Tomar pedido'}
          </motion.button>
        </div>
      )}

      {mode === 'mine' && order.status === 'picked_up' && (
        <div className="card-actions">
          <motion.button
            type="button"
            className="btn btn--blue btn--lg btn--full"
            whileTap={{ scale: 0.96 }}
            onClick={() => onMarkOnTheWay(order.id)}
            disabled={isBusy}
          >
            {busyAction === 'on_the_way' ? 'Actualizando...' : 'En camino'}
          </motion.button>
        </div>
      )}

      {mode === 'mine' && order.status === 'on_the_way' && (
        <div className="card-actions">
          {needsPaymentConfirmation && (
            <>
              <p className="payment-hint">
                Confirma que recibiste la transferencia antes de marcar como entregado.
              </p>
              <motion.button
                type="button"
                className="btn btn--payment btn--lg btn--full"
                whileTap={{ scale: 0.96 }}
                onClick={() => onVerifyPayment(order.id)}
                disabled={isBusy}
              >
                {busyAction === 'verify_payment' ? 'Confirmando pago...' : 'Confirmar pago'}
              </motion.button>
            </>
          )}

          <motion.button
            type="button"
            className="btn btn--primary btn--lg btn--full"
            whileTap={{ scale: 0.96 }}
            onClick={() => onMarkDelivered(order.id)}
            disabled={isBusy || needsPaymentConfirmation}
          >
            {busyAction === 'delivered' ? 'Finalizando entrega...' : 'Marcar entregado'}
          </motion.button>
        </div>
      )}
    </article>
  );
}
