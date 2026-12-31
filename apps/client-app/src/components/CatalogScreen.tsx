import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCOP, type Merchant, type Product, type Zone } from '@grani/shared';
import { ArrowRight, Home, Search, ShoppingBag, Truck, UserRound } from 'lucide-react';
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
import { MAX_ITEM_QUANTITY, type CartState, type CreatedOrderSummary } from '../types/order';
import { getDataErrorMessage } from '../utils/errors';
import { normalizeSearchText } from '../utils/search';
import { CartCheckoutView, type OrderCreatedPayload } from './CartCheckoutView';
import { MyOrdersScreen } from './MyOrdersScreen';
import { OrderConfirmationScreen } from './OrderConfirmationScreen';
import { ProductListScreen } from './ProductListScreen';
import { MerchantLogo } from './MerchantLogo';
import { ProfileDialog } from './ProfileDialog';
import { ReplaceCartDialog } from './ReplaceCartDialog';

const ZONE_COLUMNS = 'id, name, slug, base_delivery_fee, is_active';
const MERCHANT_COLUMNS =
  'id, owner_id, zone_id, name, category, address, landmark, phone, is_open, is_active, logo_url, banner_url';

type ActiveView = 'catalog' | 'products' | 'checkout' | 'confirmation' | 'orders';
type ClientNavTab = 'home' | 'search' | 'orders' | 'profile';

const CLIENT_NAV_ITEMS = [
  { id: 'home', label: 'Inicio', Icon: Home },
  { id: 'search', label: 'Buscar', Icon: Search },
  { id: 'orders', label: 'Pedidos', Icon: ShoppingBag },
  { id: 'profile', label: 'Perfil', Icon: UserRound },
] as const;

interface MerchantsState {
  zoneId: string;
  items: Merchant[];
  error: string | null;
}

interface PendingReplacement {
  merchant: Merchant;
  zone: Zone;
  product: Product;
}

interface ConfirmationState {
  orderId: string;
  summary: CreatedOrderSummary | null;
  summaryError: string | null;
  merchantName: string;
}

const EMPTY_MERCHANTS_STATE: MerchantsState = {
  zoneId: '',
  items: [],
  error: null,
};

export function CatalogScreen() {
  const { profile, signOut } = useAuth();

  const [view, setView] = useState<ActiveView>('catalog');
  const [selectedMerchant, setSelectedMerchant] = useState<{
    merchant: Merchant;
    zone: Zone;
  } | null>(null);

  const [zones, setZones] = useState<Zone[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [zonesLoading, setZonesLoading] = useState(true);
  const [zonesError, setZonesError] = useState<string | null>(null);
  const [zonesReloadKey, setZonesReloadKey] = useState(0);

  const [merchantsState, setMerchantsState] = useState<MerchantsState>(EMPTY_MERCHANTS_STATE);
  const [merchantsReloadKey, setMerchantsReloadKey] = useState(0);
  const [merchantSearch, setMerchantSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [activeNavTab, setActiveNavTab] = useState<ClientNavTab>('home');
  const [profileOpen, setProfileOpen] = useState(false);
  const merchantSearchRef = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<CartState | null>(null);
  const [pendingReplacement, setPendingReplacement] = useState<PendingReplacement | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationState | null>(null);

  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const isMerchantsCurrent = selectedZoneId !== '' && merchantsState.zoneId === selectedZoneId;
  const merchants = useMemo(
    () => (isMerchantsCurrent ? merchantsState.items : []),
    [isMerchantsCurrent, merchantsState.items],
  );
  const merchantsError = isMerchantsCurrent ? merchantsState.error : null;
  const merchantsLoading = selectedZoneId !== '' && !isMerchantsCurrent;

  const cartQuantities = useMemo<Record<string, number>>(() => {
    if (!cart) return {};
    const quantities: Record<string, number> = {};
    for (const item of cart.items) {
      quantities[item.product.id] = item.quantity;
    }
    return quantities;
  }, [cart]);

  const cartItemCount = useMemo(
    () => (cart ? cart.items.reduce((sum, item) => sum + item.quantity, 0) : 0),
    [cart],
  );

  const cartEstimatedTotal = useMemo(() => {
    if (!cart) return 0;
    const subtotal = cart.items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
    return subtotal + cart.zone.base_delivery_fee;
  }, [cart]);

  useEffect(() => {
    let isCancelled = false;

    async function loadZones() {
      try {
        const { data, error } = await supabase
          .from('zones')
          .select(ZONE_COLUMNS)
          .eq('is_active', true)
          .order('name', { ascending: true });

        if (isCancelled) return;

        if (error) {
          setZones([]);
          setSelectedZoneId('');
          setZonesError(
            getDataErrorMessage(error, 'No pudimos cargar las zonas disponibles.'),
          );
          return;
        }

        const activeZones = (data ?? []) as Zone[];
        setZones(activeZones);
        setSelectedZoneId((currentId) => {
          if (currentId && activeZones.some((zone) => zone.id === currentId)) {
            return currentId;
          }
          return activeZones[0]?.id ?? '';
        });
      } catch (error) {
        if (isCancelled) return;
        setZones([]);
        setSelectedZoneId('');
        setZonesError(
          getDataErrorMessage(error, 'No pudimos cargar las zonas disponibles.'),
        );
      } finally {
        if (!isCancelled) {
          setZonesLoading(false);
        }
      }
    }

    void loadZones();

    return () => {
      isCancelled = true;
    };
  }, [zonesReloadKey]);

  useEffect(() => {
    if (!selectedZoneId) return;

    let isCancelled = false;

    async function loadMerchants(zoneId: string) {
      try {
        const { data, error } = await supabase
          .from('merchants')
          .select(MERCHANT_COLUMNS)
          .eq('zone_id', zoneId)
          .eq('is_active', true)
          .eq('is_open', true)
          .order('name', { ascending: true });

        if (isCancelled) return;

        if (error) {
          setMerchantsState({
            zoneId,
            items: [],
            error: getDataErrorMessage(error, 'No pudimos cargar los comercios de esta zona.'),
          });
          return;
        }

        setMerchantsState({
          zoneId,
          items: (data ?? []) as Merchant[],
          error: null,
        });
      } catch (error) {
        if (isCancelled) return;
        setMerchantsState({
          zoneId,
          items: [],
          error: getDataErrorMessage(error, 'No pudimos cargar los comercios de esta zona.'),
        });
      }
    }

    void loadMerchants(selectedZoneId);

    return () => {
      isCancelled = true;
    };
  }, [selectedZoneId, merchantsReloadKey]);

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleRetryZones() {
    setZonesLoading(true);
    setZonesError(null);
    setZonesReloadKey((key) => key + 1);
  }

  function handleRetryMerchants() {
    setMerchantsState(EMPTY_MERCHANTS_STATE);
    setMerchantsReloadKey((key) => key + 1);
  }

  function handleOpenMerchant(merchant: Merchant, zone: Zone) {
    setActiveNavTab('home');
    setSelectedMerchant({ merchant, zone });
    setView('products');
    scrollToTop();
  }

  function handleBackToCatalog() {
    setActiveNavTab('home');
    setView('catalog');
    scrollToTop();
  }

  function handleAddProduct(product: Product) {
    if (!selectedMerchant) return;
    const { merchant, zone } = selectedMerchant;

    if (cart && cart.items.length > 0 && cart.merchant.id !== merchant.id) {
      setPendingReplacement({ merchant, zone, product });
      return;
    }

    setCart((current) => {
      if (!current || current.merchant.id !== merchant.id) {
        return {
          merchant,
          zone,
          items: [{ product, quantity: 1 }],
        };
      }

      const existing = current.items.find((item) => item.product.id === product.id);
      if (existing) {
        return {
          ...current,
          items: current.items.map((item) =>
            item.product.id === product.id
              ? { ...item, quantity: Math.min(MAX_ITEM_QUANTITY, item.quantity + 1) }
              : item,
          ),
        };
      }

      return {
        ...current,
        items: [...current.items, { product, quantity: 1 }],
      };
    });
    soundManager.play('cart_add');
  }

  function handleConfirmReplaceCart() {
    if (!pendingReplacement) return;
    const { merchant, zone, product } = pendingReplacement;

    setCart({
      merchant,
      zone,
      items: [{ product, quantity: 1 }],
    });
    setPendingReplacement(null);
    soundManager.play('cart_add');
  }

  function handleUpdateQuantity(product: Product, nextQuantity: number) {
    if (!cart) return;

    if (nextQuantity <= 0) {
      const remaining = cart.items.filter((item) => item.product.id !== product.id);
      if (remaining.length === 0) {
        setCart(null);
        if (view === 'checkout') {
          setView(selectedMerchant ? 'products' : 'catalog');
        }
        return;
      }
      setCart({ ...cart, items: remaining });
      return;
    }

    const clamped = Math.min(MAX_ITEM_QUANTITY, nextQuantity);
    const exists = cart.items.some((item) => item.product.id === product.id);
    if (!exists) {
      setCart({
        ...cart,
        items: [...cart.items, { product, quantity: clamped }],
      });
      return;
    }

    setCart({
      ...cart,
      items: cart.items.map((item) =>
        item.product.id === product.id ? { ...item, quantity: clamped } : item,
      ),
    });
  }

  function handleClearCart() {
    setCart(null);
    if (view === 'checkout') {
      setView(selectedMerchant ? 'products' : 'catalog');
    }
  }

  function handleOpenCheckout() {
    if (!cart || cart.items.length === 0) return;
    setSelectedMerchant({ merchant: cart.merchant, zone: cart.zone });
    setView('checkout');
    scrollToTop();
  }

  function handleOrderCreated(payload: OrderCreatedPayload) {
    const merchantName = cart?.merchant.name ?? selectedMerchant?.merchant.name ?? 'el comercio';
    setConfirmation({
      orderId: payload.orderId,
      summary: payload.summary,
      summaryError: payload.summaryError,
      merchantName,
    });
    setCart(null);
    setView('confirmation');
    scrollToTop();
  }

  function handleBackFromConfirmation() {
    setConfirmation(null);
    setSelectedMerchant(null);
    setView('catalog');
    scrollToTop();
  }

  function handleOpenMyOrders() {
    setView('orders');
    scrollToTop();
  }

  function handleOpenHome() {
    setActiveNavTab('home');
    setSelectedMerchant(null);
    setConfirmation(null);
    setView('catalog');
    scrollToTop();
  }

  function handleOpenSearch() {
    setActiveNavTab('search');
    setView('catalog');
    window.setTimeout(
      () => {
        const input = merchantSearchRef.current;
        if (!input) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input.focus({ preventScroll: true });
      },
      view === 'catalog' ? 0 : 260,
    );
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

  const selectedZone = zones.find((zone) => zone.id === selectedZoneId) ?? null;
  const normalizedMerchantSearch = normalizeSearchText(merchantSearch);
  const categoryOptions = useMemo(() => {
    const categories = new Map<string, string>();
    for (const merchant of merchants) {
      const label = merchant.category.trim();
      const key = normalizeSearchText(label);
      if (key && !categories.has(key)) categories.set(key, label);
    }
    return Array.from(categories.values()).sort((left, right) => left.localeCompare(right, 'es'));
  }, [merchants]);
  const visibleMerchants = useMemo(() => {
    return merchants.filter((merchant) => {
      const matchesCategory =
        selectedCategory === '' ||
        normalizeSearchText(merchant.category) === selectedCategory;
      const matchesSearch =
        !normalizedMerchantSearch ||
        [
          merchant.name,
          merchant.category,
          merchant.address,
          merchant.landmark ?? '',
        ].some((value) => normalizeSearchText(value).includes(normalizedMerchantSearch));
      return matchesCategory && matchesSearch;
    });
  }, [merchants, normalizedMerchantSearch, selectedCategory]);
  const showCartBar =
    cart !== null && cart.items.length > 0 && (view === 'catalog' || view === 'products');
  const showBottomNav = view === 'catalog' || view === 'orders';
  const isFocusedFlow = view === 'products' || view === 'checkout' || view === 'confirmation';
  const catalogMainClass = [
    'catalog-main',
    showCartBar ? 'catalog-main--with-cart' : '',
    showCartBar && view === 'catalog' ? 'catalog-main--with-nav' : '',
    isFocusedFlow ? 'catalog-main--focused' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const activeBottomTab: ClientNavTab = profileOpen
    ? 'profile'
    : view === 'orders'
      ? 'orders'
      : activeNavTab;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-brand">
            <BrandLogo className="brand-mark brand-mark--sm" alt="" />
            <div className="topbar-identity">
              <span className="topbar-title">Grani</span>
              <span className="topbar-user">
                {profile?.full_name}
                {profile?.phone ? ` · ${profile.phone}` : ''}
              </span>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className={`client-topbar-orders-action ${
                view === 'orders'
                  ? 'btn btn--primary btn--sm'
                  : 'btn btn--secondary btn--sm'
              }`}
              aria-current={view === 'orders' ? 'page' : undefined}
              onClick={handleOpenMyOrders}
            >
              Mis pedidos
            </button>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setProfileOpen(true)}
              aria-label="Abrir mi perfil"
            >
              Mi perfil
            </button>

            <SoundToggle className="btn btn--ghost btn--sm sound-toggle" />

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              {signingOut ? 'Saliendo...' : 'Cerrar sesión'}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {profileOpen && <ProfileDialog onClose={() => setProfileOpen(false)} />}
      </AnimatePresence>

      <main className={catalogMainClass}>
        {signOutError && (
          <div className="alert alert--error" role="alert">
            {signOutError}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view}
            className="view-transition"
            variants={fadeInUp}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            {view === 'orders' ? (
              <MyOrdersScreen onBackToCatalog={handleBackToCatalog} />
            ) : view === 'confirmation' && confirmation ? (
              <OrderConfirmationScreen
                orderId={confirmation.orderId}
                initialSummary={confirmation.summary}
                initialSummaryError={confirmation.summaryError}
                merchantName={confirmation.merchantName}
                onViewMyOrders={() => {
                  setConfirmation(null);
                  setView('orders');
                  scrollToTop();
                }}
                onBackToCatalog={handleBackFromConfirmation}
              />
            ) : view === 'checkout' && cart ? (
              <CartCheckoutView
                cart={cart}
                onBack={() => {
                  setSelectedMerchant({ merchant: cart.merchant, zone: cart.zone });
                  setView('products');
                  scrollToTop();
                }}
                onUpdateQuantity={handleUpdateQuantity}
                onClearCart={handleClearCart}
                onOrderCreated={handleOrderCreated}
              />
            ) : view === 'products' && selectedMerchant ? (
              <ProductListScreen
                merchant={selectedMerchant.merchant}
                zone={selectedMerchant.zone}
                cartQuantities={cartQuantities}
                cartMerchantId={cart?.merchant.id ?? null}
                onBack={handleBackToCatalog}
                onAddProduct={handleAddProduct}
                onUpdateQuantity={handleUpdateQuantity}
              />
            ) : (
              <>
            <section className="zone-panel" aria-labelledby="zone-heading">
              <div className="zone-panel-copy">
                <h1 id="zone-heading" className="catalog-title">
                  ¿Qué necesitas hoy?
                </h1>
                <p className="catalog-subtitle">
                  Explora comercios cerca de ti. Compra · Pide · Recibe.
                </p>
              </div>

              {zonesLoading ? (
                <div className="zone-skeleton" aria-busy="true" aria-label="Cargando zonas">
                  <div className="skeleton-line skeleton-line--lg" />
                </div>
              ) : zonesError ? (
                <div className="alert alert--error alert--with-action" role="alert">
                  <span>{zonesError}</span>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={handleRetryZones}
                  >
                    Reintentar
                  </button>
                </div>
              ) : zones.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-state-title">Sin zonas activas</p>
                  <p className="empty-state-text">
                    Por el momento no hay zonas habilitadas para domicilios.
                  </p>
                </div>
              ) : (
                <div className="zone-controls">
                  <div className="field zone-select-field">
                    <label htmlFor="zone-select" className="field-label">
                      Zona activa
                    </label>
                    <select
                      id="zone-select"
                      className="field-select"
                      value={selectedZoneId}
                      onChange={(event) => {
                        setMerchantSearch('');
                        setSelectedCategory('');
                        setSelectedZoneId(event.target.value);
                      }}
                    >
                      {zones.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.name} · Envío base {formatCOP(zone.base_delivery_fee)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedZone && (
                    <div className="zone-fee-pill">
                      <span className="zone-fee-label">Domicilio base</span>
                      <strong className="zone-fee-value">
                        {formatCOP(selectedZone.base_delivery_fee)}
                      </strong>
                    </div>
                  )}
                </div>
              )}
            </section>

            {selectedZone && (
              <section className="merchants-section" aria-labelledby="merchants-heading">
                <div className="section-header">
                  <h2 id="merchants-heading" className="section-title">
                    En {selectedZone.name}
                  </h2>
                  {!merchantsLoading && !merchantsError && (
                    <span className="count-pill">
                      {visibleMerchants.length} de {merchants.length}{' '}
                      {merchants.length === 1 ? 'comercio' : 'comercios'}
                    </span>
                  )}
                </div>

                {!merchantsLoading && !merchantsError && merchants.length > 0 && (
                  <div className="catalog-search">
                    <label className="sr-only" htmlFor="merchant-search">
                      Buscar comercio por nombre, categoría o dirección
                    </label>
                    <input
                      id="merchant-search"
                      ref={merchantSearchRef}
                      type="search"
                      className="field-input"
                      placeholder="Buscar comercio o tipo de comida"
                      value={merchantSearch}
                      onChange={(event) => setMerchantSearch(event.target.value)}
                    />
                    {merchantSearch && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setMerchantSearch('')}
                      >
                        Limpiar
                      </button>
                    )}
                  </div>
                )}

                {!merchantsLoading && !merchantsError && merchants.length > 0 && (
                  <div className="category-filter-section">
                    <p className="category-filter-heading">Explora por categoría</p>
                    <div
                      className="category-filter-list"
                      role="group"
                      aria-label="Filtrar comercios por categoría"
                    >
                      {[
                        { key: '', label: 'Todos' },
                        ...categoryOptions.map((category) => ({
                          key: normalizeSearchText(category),
                          label: category,
                        })),
                      ].map(({ key, label }) => {
                        const isSelected = selectedCategory === key;
                        return (
                          <motion.button
                            key={key}
                            type="button"
                            className={
                              isSelected
                                ? 'category-filter-chip category-filter-chip--active'
                                : 'category-filter-chip'
                            }
                            aria-pressed={isSelected}
                            onClick={() => setSelectedCategory(key)}
                            whileTap={{ scale: 0.97 }}
                            transition={graniSnappy}
                          >
                            {label}
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {merchantsLoading ? (
                  <div
                    className="merchant-grid"
                    aria-busy="true"
                    aria-label="Cargando comercios abiertos"
                  >
                    {[1, 2, 3].map((item) => (
                      <div key={item} className="merchant-card merchant-card--skeleton">
                        <div className="skeleton-line skeleton-line--sm" />
                        <div className="skeleton-line skeleton-line--md" />
                        <div className="skeleton-line skeleton-line--full" />
                        <div className="skeleton-line skeleton-line--lg" />
                      </div>
                    ))}
                  </div>
                ) : merchantsError ? (
                  <div className="alert alert--error alert--with-action" role="alert">
                    <span>{merchantsError}</span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={handleRetryMerchants}
                    >
                      Reintentar
                    </button>
                  </div>
                ) : merchants.length === 0 ? (
                  <div className="empty-state">
                    <p className="empty-state-title">No hay comercios abiertos ahora</p>
                    <p className="empty-state-text">
                      Prueba seleccionando otra zona o vuelve a intentar en unos minutos.
                    </p>
                  </div>
                ) : visibleMerchants.length === 0 ? (
                  <div className="empty-state">
                    <p className="empty-state-title">
                      {normalizedMerchantSearch
                        ? 'No encontramos ese comercio'
                        : 'No hay comercios en esta categoría'}
                    </p>
                    <p className="empty-state-text">
                      {normalizedMerchantSearch
                        ? 'Prueba con otro nombre, categoría o dirección.'
                        : 'Elige otra categoría para ver más opciones.'}
                    </p>
                  </div>
                ) : (
                  <ul className="merchant-grid">
                    {visibleMerchants.map((merchant) => (
                      <li key={merchant.id}>
                        <motion.button
                          type="button"
                          className="merchant-card merchant-card--interactive"
                          onClick={() => handleOpenMerchant(merchant, selectedZone)}
                          whileTap={{ scale: 0.97 }}
                          transition={graniSnappy}
                        >
                          <div className="merchant-card-top">
                            <motion.span
                              className="category-pill"
                              whileTap={{ scale: 0.97 }}
                              transition={graniSnappy}
                            >
                              {merchant.category}
                            </motion.span>
                            <span className="status-pill">Abierto</span>
                          </div>

                          <div className="merchant-card-identity">
                            <MerchantLogo
                              name={merchant.name}
                              logoUrl={merchant.logo_url}
                              className="merchant-logo--card"
                            />
                            <h3 className="merchant-name">{merchant.name}</h3>
                          </div>

                          <dl className="merchant-details">
                            <div className="merchant-detail-row merchant-detail-row--address">
                              <dt>Dirección</dt>
                              <dd>{merchant.address}</dd>
                            </div>
                            {merchant.landmark && (
                              <div className="merchant-detail-row">
                                <dt>Referencia</dt>
                                <dd>{merchant.landmark}</dd>
                              </div>
                            )}
                          </dl>

                          <div className="merchant-card-footer">
                            <span className="merchant-delivery-fee">
                              <Truck size={15} strokeWidth={2} aria-hidden="true" />
                              <span>Domicilio base</span>
                              <strong>{formatCOP(selectedZone.base_delivery_fee)}</strong>
                            </span>
                            <span className="merchant-card-cta">
                              Ver menú
                              <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                            </span>
                          </div>
                        </motion.button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {showCartBar && cart && (
        <div
          className={view === 'catalog' ? 'cart-bar cart-bar--above-nav' : 'cart-bar'}
          role="region"
          aria-label="Resumen del carrito"
        >
          <div className="cart-bar-inner">
            <div className="cart-bar-info">
              <span className="cart-bar-count">
                {cartItemCount} {cartItemCount === 1 ? 'producto' : 'productos'} ·{' '}
                {cart.merchant.name}
              </span>
              <strong className="cart-bar-total">
                Total est. {formatCOP(cartEstimatedTotal)}
              </strong>
            </div>

            <motion.button
              key={cartItemCount}
              type="button"
              className="btn btn--primary"
              onClick={handleOpenCheckout}
              initial={{ scale: 1 }}
              animate={{ scale: [1, 1.055, 1] }}
              transition={graniSnappy}
              whileTap={{ scale: 0.92 }}
            >
              Ver carrito
            </motion.button>
          </div>
        </div>
      )}

      {showBottomNav && (
        <nav className="client-bottom-nav" aria-label="Navegación principal">
          {CLIENT_NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeBottomTab === id;
            const onSelect =
              id === 'home'
                ? handleOpenHome
                : id === 'search'
                  ? handleOpenSearch
                  : id === 'orders'
                    ? handleOpenMyOrders
                    : () => setProfileOpen(true);

            return (
              <motion.button
                key={id}
                type="button"
                className={
                  isActive
                    ? 'client-bottom-nav-tab client-bottom-nav-tab--active'
                    : 'client-bottom-nav-tab'
                }
                aria-current={isActive ? 'page' : undefined}
                aria-label={label}
                onClick={onSelect}
                whileTap={{ scale: 0.92 }}
                transition={graniSnappy}
              >
                {isActive && (
                  <motion.span
                    layoutId="client-bottom-nav-indicator"
                    className="client-bottom-nav-indicator"
                    transition={graniSnappy}
                  />
                )}
                <Icon size={20} strokeWidth={2} aria-hidden="true" />
                <span className="client-bottom-nav-label">{label}</span>
              </motion.button>
            );
          })}
        </nav>
      )}

      <AnimatePresence>
        {pendingReplacement && cart && (
          <ReplaceCartDialog
            currentMerchantName={cart.merchant.name}
            nextMerchantName={pendingReplacement.merchant.name}
            productName={pendingReplacement.product.name}
            onConfirm={handleConfirmReplaceCart}
            onCancel={() => setPendingReplacement(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
