import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { formatCOP } from '@grani/shared';
import { supabase } from '../lib/supabase';
import { getPaymentMethodLabel, type CreatedOrderSummary } from '../types/order';
import { getDataErrorMessage } from '../utils/errors';

const ORDER_SUMMARY_COLUMNS =
  'id, order_code, status, payment_method, subtotal, delivery_fee, total_amount';

interface OrderConfirmationScreenProps {
  orderId: string;
  initialSummary: CreatedOrderSummary | null;
  initialSummaryError: string | null;
  merchantName: string;
  onViewMyOrders: () => void;
  onBackToCatalog: () => void;
}

export function OrderConfirmationScreen({
  orderId,
  initialSummary,
  initialSummaryError,
  merchantName,
  onViewMyOrders,
  onBackToCatalog,
}: OrderConfirmationScreenProps) {
  const [summary, setSummary] = useState<CreatedOrderSummary | null>(initialSummary);
  const [summaryError, setSummaryError] = useState<string | null>(initialSummaryError);
  const [retrying, setRetrying] = useState(false);

  async function handleRetryFetch() {
    if (retrying) return;
    setRetrying(true);
    setSummaryError(null);

    try {
      const { data, error } = await supabase
        .from('orders')
        .select(ORDER_SUMMARY_COLUMNS)
        .eq('id', orderId)
        .single();

      if (error || !data) {
        setSummaryError(
          getDataErrorMessage(error, 'Aún no pudimos obtener el detalle del pedido.'),
        );
        return;
      }

      setSummary(data as CreatedOrderSummary);
    } catch (err) {
      setSummaryError(
        getDataErrorMessage(err, 'Aún no pudimos obtener el detalle del pedido.'),
      );
    } finally {
      setRetrying(false);
    }
  }

  return (
    <section className="confirmation-card" aria-labelledby="order-confirm-heading">
      <div className="confirmation-icon" aria-hidden="true">
        <CircleCheck size={36} strokeWidth={1.8} aria-hidden="true" />
      </div>

      <div className="confirmation-header">
        <p className="brand-label">Pedido creado</p>
        <h1 id="order-confirm-heading" className="catalog-title">
          ¡Recibimos tu pedido!
        </h1>
        <p className="catalog-subtitle">
          Tu pedido en <strong>{merchantName}</strong> fue registrado correctamente.
        </p>
      </div>

      {summary ? (
        <>
          <div className="order-code-box">
            <span className="order-code-label">Código de pedido</span>
            <strong className="order-code-value">{summary.order_code}</strong>
          </div>

          <dl className="summary-totals confirmation-details">
            <div className="summary-row">
              <dt>ID</dt>
              <dd className="mono-id">{summary.id}</dd>
            </div>
            <div className="summary-row">
              <dt>Método de pago</dt>
              <dd>{getPaymentMethodLabel(summary.payment_method)}</dd>
            </div>
            <div className="summary-row">
              <dt>Subtotal confirmado</dt>
              <dd>{formatCOP(summary.subtotal)}</dd>
            </div>
            <div className="summary-row">
              <dt>Domicilio</dt>
              <dd>{formatCOP(summary.delivery_fee)}</dd>
            </div>
            <div className="summary-row summary-row--total">
              <dt>Total real a pagar</dt>
              <dd>{formatCOP(summary.total_amount)}</dd>
            </div>
          </dl>

          {summary.payment_method !== 'cash' && (
            <div className="alert alert--success">
              Recuerda realizar tu transferencia manual. El comercio o domiciliario confirmará el
              pago antes de finalizar la entrega.
            </div>
          )}
        </>
      ) : (
        <div className="confirmation-fallback">
          <div className="order-code-box">
            <span className="order-code-label">ID del pedido</span>
            <strong className="mono-id">{orderId}</strong>
          </div>

          {summaryError && (
            <div className="alert alert--error alert--with-action" role="alert">
              <span>{summaryError}</span>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={handleRetryFetch}
                disabled={retrying}
              >
                {retrying ? 'Consultando...' : 'Reintentar'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="confirmation-actions">
        <button type="button" className="btn btn--primary btn--full" onClick={onViewMyOrders}>
          Seguir en Mis pedidos
        </button>
        <button type="button" className="btn btn--secondary btn--full" onClick={onBackToCatalog}>
          Volver a comercios
        </button>
      </div>
    </section>
  );
}
