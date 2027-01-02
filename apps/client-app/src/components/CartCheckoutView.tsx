import { useEffect, useState, type FormEvent } from 'react';
import {
  createOrderInputSchema,
  formatCOP,
  type PaymentMethod,
  type Product,
} from '@grani/shared';
import { soundManager } from '@grani/ui';
import { useAuth } from '../contexts/auth-context';
import { supabase } from '../lib/supabase';
import type { Coordinates, SavedAddress } from '../types/address';
import {
  MAX_ITEM_QUANTITY,
  PAYMENT_METHOD_OPTIONS,
  type CartState,
  type CreatedOrderSummary,
} from '../types/order';
import { getDataErrorMessage } from '../utils/errors';
import { LocationPickerMap } from './LocationPickerMap';

type SavedAddressOption = Pick<
  SavedAddress,
  'id' | 'label' | 'address' | 'landmark' | 'lat' | 'lng' | 'is_default'
>;

interface FieldErrors {
  payment_method?: string;
  delivery_address?: string;
  delivery_landmark?: string;
  customer_notes?: string;
  items?: string;
}

export interface OrderCreatedPayload {
  orderId: string;
  summary: CreatedOrderSummary | null;
  summaryError: string | null;
}

interface CartCheckoutViewProps {
  cart: CartState;
  onBack: () => void;
  onUpdateQuantity: (product: Product, nextQuantity: number) => void;
  onClearCart: () => void;
  onOrderCreated: (payload: OrderCreatedPayload) => void;
}

const ORDER_SUMMARY_COLUMNS =
  'id, order_code, status, payment_method, subtotal, delivery_fee, total_amount';

export function CartCheckoutView({
  cart,
  onBack,
  onUpdateQuantity,
  onClearCart,
  onOrderCreated,
}: CartCheckoutViewProps) {
  const { profile } = useAuth();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryLandmark, setDeliveryLandmark] = useState('');
  const [deliveryCoordinates, setDeliveryCoordinates] = useState<Coordinates | null>(null);
  const [deliveryMapOpen, setDeliveryMapOpen] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressOption[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [addressesError, setAddressesError] = useState<string | null>(null);
  const [customerNotes, setCustomerNotes] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSavedAddresses() {
      if (!profile?.id) {
        setAddressesLoading(false);
        return;
      }

      setAddressesLoading(true);
      setAddressesError(null);
      try {
        const { data, error } = await supabase
          .from('user_addresses')
          .select('id, label, address, landmark, lat, lng, is_default')
          .eq('user_id', profile.id)
          .order('is_default', { ascending: false })
          .order('label', { ascending: true });

        if (error) throw error;
        if (active) setSavedAddresses((data ?? []) as SavedAddressOption[]);
      } catch (loadError) {
        if (active) {
          setAddressesError(
            getDataErrorMessage(loadError, 'No pudimos cargar tus direcciones guardadas.'),
          );
        }
      } finally {
        if (active) setAddressesLoading(false);
      }
    }

    void loadSavedAddresses();
    return () => {
      active = false;
    };
  }, [profile?.id]);

  function selectSavedAddress(addressId: string) {
    setSelectedAddressId(addressId);
    const savedAddress = savedAddresses.find((item) => item.id === addressId);
    if (!savedAddress) {
      setDeliveryCoordinates(null);
      return;
    }
    setDeliveryAddress(savedAddress.address);
    setDeliveryLandmark(savedAddress.landmark);
    setDeliveryCoordinates(
      savedAddress.lat !== null && savedAddress.lng !== null
        ? { lat: savedAddress.lat, lng: savedAddress.lng }
        : null,
    );
  }

  const estimatedSubtotal = cart.items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );
  const baseDeliveryFee = cart.zone.base_delivery_fee;
  const estimatedTotal = estimatedSubtotal + baseDeliveryFee;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFieldErrors({});
    setSubmitError(null);

    const trimmedNotes = customerNotes.trim();
    const validation = createOrderInputSchema.safeParse({
      merchant_id: cart.merchant.id,
      payment_method: paymentMethod,
      delivery_address: deliveryAddress,
      delivery_landmark: deliveryLandmark,
      customer_notes: trimmedNotes === '' ? undefined : trimmedNotes,
      items: cart.items.map((item) => ({
        product_id: item.product.id,
        quantity: item.quantity,
      })),
    });

    if (!validation.success) {
      const flattened = validation.error.flatten().fieldErrors;
      setFieldErrors({
        payment_method: flattened.payment_method?.[0],
        delivery_address: flattened.delivery_address?.[0],
        delivery_landmark: flattened.delivery_landmark?.[0],
        customer_notes: flattened.customer_notes?.[0],
        items: flattened.items?.[0],
      });
      return;
    }

    const validInput = validation.data;
    setSubmitting(true);

    try {
      const { data: orderIdData, error: rpcError } = await supabase.rpc('create_order_secure', {
        p_merchant_id: validInput.merchant_id,
        p_payment_method: validInput.payment_method,
        p_delivery_address: validInput.delivery_address,
        p_delivery_landmark: validInput.delivery_landmark,
        p_customer_notes: validInput.customer_notes ?? null,
        p_items: validInput.items,
      });

      if (rpcError) {
        setSubmitError(
          getDataErrorMessage(
            rpcError,
            'No pudimos crear tu pedido. Revisa tus datos e intenta nuevamente.',
          ),
        );
        return;
      }

      const orderId = typeof orderIdData === 'string' ? orderIdData : '';
      if (!orderId) {
        setSubmitError('El servidor no devolvió el identificador del pedido.');
        return;
      }

      let summary: CreatedOrderSummary | null = null;
      let summaryError: string | null = null;

      try {
        const { data: orderRow, error: orderFetchError } = await supabase
          .from('orders')
          .select(ORDER_SUMMARY_COLUMNS)
          .eq('id', orderId)
          .single();

        if (orderFetchError || !orderRow) {
          summaryError = getDataErrorMessage(
            orderFetchError,
            'El pedido fue registrado, pero no pudimos consultar el total confirmado.',
          );
        } else {
          summary = orderRow as CreatedOrderSummary;
        }
      } catch (fetchErr) {
        summaryError = getDataErrorMessage(
          fetchErr,
          'El pedido fue registrado, pero no pudimos consultar el total confirmado.',
        );
      }

      soundManager.play('order_sent');
      onOrderCreated({ orderId, summary, summaryError });
    } catch (err) {
      setSubmitError(
        getDataErrorMessage(
          err,
          'No pudimos crear tu pedido. Verifica tu conexión e intenta nuevamente.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="screen-stack">
      <div className="back-row">
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={onBack}
          disabled={submitting}
        >
          ← Seguir viendo productos
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm btn--danger-text"
          onClick={onClearCart}
          disabled={submitting}
        >
          Vaciar carrito
        </button>
      </div>

      <section className="panel" aria-labelledby="cart-heading">
        <div className="section-header">
          <div>
            <h1 id="cart-heading" className="catalog-title">
              1. Revisa tu pedido
            </h1>
            <p className="catalog-subtitle">
              {cart.merchant.name} · {cart.zone.name}
            </p>
          </div>
        </div>

        {fieldErrors.items && (
          <div className="alert alert--error" role="alert">
            {fieldErrors.items}
          </div>
        )}

        <ul className="cart-list">
          {cart.items.map(({ product, quantity }) => (
            <li key={product.id} className="cart-item">
              <div className="cart-item-info">
                {product.image_url ? (
                  <img
                    src={product.image_url}
                    alt=""
                    className="cart-item-thumbnail"
                    loading="lazy"
                  />
                ) : (
                  <span className="cart-item-thumbnail cart-item-thumbnail--empty" aria-hidden="true" />
                )}
                <div className="cart-item-copy">
                  <span className="cart-item-name">{product.name}</span>
                  <span className="cart-item-unit">{formatCOP(product.price)} c/u</span>
                </div>
              </div>

              <div className="cart-item-controls">
                <div className="stepper" role="group" aria-label={`Cantidad de ${product.name}`}>
                  <button
                    type="button"
                    className="stepper-btn"
                    aria-label={`Disminuir cantidad de ${product.name}`}
                    onClick={() => onUpdateQuantity(product, quantity - 1)}
                    disabled={submitting}
                  >
                    −
                  </button>
                  <span className="stepper-value" aria-live="polite">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    className="stepper-btn"
                    aria-label={`Aumentar cantidad de ${product.name}`}
                    onClick={() => onUpdateQuantity(product, quantity + 1)}
                    disabled={submitting || quantity >= MAX_ITEM_QUANTITY}
                  >
                    +
                  </button>
                </div>

                <span className="cart-item-subtotal">
                  {formatCOP(product.price * quantity)}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <dl className="summary-totals">
          <div className="summary-row">
            <dt>Subtotal estimado (referencia)</dt>
            <dd>{formatCOP(estimatedSubtotal)}</dd>
          </div>
          <div className="summary-row">
            <dt>Domicilio base ({cart.zone.name})</dt>
            <dd>{formatCOP(baseDeliveryFee)}</dd>
          </div>
          <div className="summary-row summary-row--total">
            <dt>Total estimado</dt>
            <dd>{formatCOP(estimatedTotal)}</dd>
          </div>
        </dl>
        <p className="field-hint">
          Los valores anteriores son solo referencia visual. El total definitivo se calcula y
          valida en el servidor al confirmar tu pedido.
        </p>
      </section>

      <section className="panel" aria-labelledby="checkout-heading">
        <div>
          <h2 id="checkout-heading" className="section-title">
            2. Entrega y pago
          </h2>
          <p className="catalog-subtitle">
            Completa tu dirección exacta y un punto de referencia para el domiciliario.
          </p>
        </div>

        {submitError && (
          <div className="alert alert--error" role="alert">
            {submitError}
          </div>
        )}

        <form className="form" onSubmit={handleSubmit} noValidate>
          <fieldset className="payment-fieldset" disabled={submitting}>
            <legend className="field-label">Método de pago</legend>
            <div className="payment-options">
              {PAYMENT_METHOD_OPTIONS.map((option) => {
                const isSelected = paymentMethod === option.value;
                return (
                  <label
                    key={option.value}
                    className={
                      isSelected ? 'payment-option payment-option--selected' : 'payment-option'
                    }
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value={option.value}
                      checked={isSelected}
                      onChange={() => setPaymentMethod(option.value)}
                    />
                    <span className="payment-option-copy">
                      <span className="payment-option-label">{option.label}</span>
                      <span className="payment-option-desc">{option.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.payment_method && (
              <span className="field-error" role="alert">
                {fieldErrors.payment_method}
              </span>
            )}
          </fieldset>

          <div className="field">
            {addressesLoading && <span className="field-hint">Cargando direcciones guardadas…</span>}
            {!addressesLoading && savedAddresses.length > 0 && (
              <>
                <label htmlFor="saved-address-select" className="field-label">
                  Usar una dirección guardada
                </label>
                <select
                  id="saved-address-select"
                  className="field-select"
                  value={selectedAddressId}
                  onChange={(event) => selectSavedAddress(event.target.value)}
                  disabled={submitting}
                >
                  <option value="">Escribir una dirección nueva</option>
                  {savedAddresses.map((savedAddress) => (
                    <option key={savedAddress.id} value={savedAddress.id}>
                      {savedAddress.label}{savedAddress.is_default ? ' · Principal' : ''} — {savedAddress.address}
                    </option>
                  ))}
                </select>
                <span className="field-hint">
                  Al elegir una dirección se completan estos campos; puedes editarlos antes de confirmar.
                </span>
              </>
            )}
            {addressesError && (
              <span className="field-error" role="status">
                {addressesError}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="delivery-address" className="field-label">
              Dirección de entrega *
            </label>
            <input
              id="delivery-address"
              name="delivery_address"
              type="text"
              className="field-input"
              placeholder="Ej. Calle 25 #14-30, Barrio San José"
              autoComplete="street-address"
              value={deliveryAddress}
              onChange={(event) => {
                setDeliveryAddress(event.target.value);
                setSelectedAddressId('');
              }}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.delivery_address)}
              required
            />
            {fieldErrors.delivery_address && (
              <span className="field-error" role="alert">
                {fieldErrors.delivery_address}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="delivery-landmark" className="field-label">
              Punto de referencia *
            </label>
            <input
              id="delivery-landmark"
              name="delivery_landmark"
              type="text"
              className="field-input"
              placeholder="Ej. Frente a la tienda La Esquina, casa de rejas verdes"
              value={deliveryLandmark}
              onChange={(event) => {
                setDeliveryLandmark(event.target.value);
                setSelectedAddressId('');
              }}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.delivery_landmark)}
              required
            />
            {fieldErrors.delivery_landmark && (
              <span className="field-error" role="alert">
                {fieldErrors.delivery_landmark}
              </span>
            )}
          </div>

          <details
            className="checkout-map-details"
            open={deliveryMapOpen}
            onToggle={(event) => setDeliveryMapOpen(event.currentTarget.open)}
          >
            <summary>
              {deliveryCoordinates
                ? 'Ajustar punto de entrega en el mapa'
                : 'Fijar punto de entrega en el mapa (opcional)'}
            </summary>
            {deliveryMapOpen && (
              <>
                <LocationPickerMap
                  value={deliveryCoordinates}
                  onChange={setDeliveryCoordinates}
                />
                <p className="field-hint">
                  El pedido actual envía la dirección y la referencia; el pin del mapa todavía no
                  se guarda en el pedido.
                </p>
              </>
            )}
          </details>

          <div className="field">
            <label htmlFor="customer-notes" className="field-label">
              Notas para el comercio o repartidor (opcional)
            </label>
            <textarea
              id="customer-notes"
              name="customer_notes"
              className="field-textarea"
              placeholder="Ej. Sin cebolla, llevar vueltas de $50.000"
              rows={3}
              maxLength={300}
              value={customerNotes}
              onChange={(event) => setCustomerNotes(event.target.value)}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.customer_notes)}
            />
            <span className="field-hint">{customerNotes.trim().length}/300 caracteres</span>
            {fieldErrors.customer_notes && (
              <span className="field-error" role="alert">
                {fieldErrors.customer_notes}
              </span>
            )}
          </div>

          <button type="submit" className="btn btn--primary btn--full" disabled={submitting}>
            {submitting ? 'Confirmando pedido...' : 'Confirmar pedido'}
          </button>
        </form>
      </section>
    </div>
  );
}
