import { useEffect, useMemo, useState } from 'react';
import { formatCOP, type Merchant, type Product, type Zone } from '@grani/shared';
import { Plus, Utensils } from 'lucide-react';
import { graniSnappy, motion } from '@grani/ui';
import { supabase } from '../lib/supabase';
import { MAX_ITEM_QUANTITY } from '../types/order';
import { getDataErrorMessage } from '../utils/errors';
import { normalizeSearchText } from '../utils/search';
import { MerchantLogo } from './MerchantLogo';

const PRODUCT_COLUMNS =
  'id, merchant_id, name, category, description, price, compare_at_price, image_url, is_available';

interface ProductsState {
  merchantId: string;
  items: Product[];
  error: string | null;
}

const EMPTY_PRODUCTS_STATE: ProductsState = {
  merchantId: '',
  items: [],
  error: null,
};

function getProductCategory(product: Product): string {
  return product.category?.trim() || 'General';
}

function getCategoryKey(category: string): string {
  return normalizeSearchText(category);
}

function getDiscountPercent(product: Product): number | null {
  const compareAtPrice = product.compare_at_price;
  if (
    typeof compareAtPrice !== 'number' ||
    compareAtPrice <= product.price ||
    compareAtPrice <= 0
  ) {
    return null;
  }
  return Math.max(1, Math.round(((compareAtPrice - product.price) / compareAtPrice) * 100));
}

function ProductPrice({ product }: { product: Product }) {
  const discountPercent = getDiscountPercent(product);

  return (
    <span className="product-price-info">
      {discountPercent !== null && product.compare_at_price != null && (
        <del>{formatCOP(product.compare_at_price)}</del>
      )}
      <strong className="product-price">{formatCOP(product.price)}</strong>
    </span>
  );
}

function ProductArtwork({ product }: { product: Product }) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  if (product.image_url && failedImageUrl !== product.image_url) {
    return (
      <img
        src={product.image_url}
        alt={product.name}
        className="product-image"
        loading="lazy"
        onError={() => setFailedImageUrl(product.image_url)}
      />
    );
  }

  return (
    <div className="product-image-placeholder" aria-hidden="true">
      <Utensils size={32} strokeWidth={1.6} />
      <span className="product-placeholder-label">Imagen no disponible</span>
    </div>
  );
}

interface ProductListScreenProps {
  merchant: Merchant;
  zone: Zone;
  cartQuantities: Readonly<Record<string, number>>;
  cartMerchantId: string | null;
  onBack: () => void;
  onAddProduct: (product: Product) => void;
  onUpdateQuantity: (product: Product, nextQuantity: number) => void;
}

export function ProductListScreen({
  merchant,
  zone,
  cartQuantities,
  cartMerchantId,
  onBack,
  onAddProduct,
  onUpdateQuantity,
}: ProductListScreenProps) {
  const [productsState, setProductsState] = useState<ProductsState>(EMPTY_PRODUCTS_STATE);
  const [reloadKey, setReloadKey] = useState(0);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');

  const isCurrent = productsState.merchantId === merchant.id;
  const products = useMemo(
    () => (isCurrent ? productsState.items : []),
    [isCurrent, productsState.items],
  );
  const error = isCurrent ? productsState.error : null;
  const loading = !isCurrent;
  const isSameCartMerchant = cartMerchantId === merchant.id;
  const normalizedProductSearch = normalizeSearchText(productSearch);
  const visibleProducts = useMemo(() => {
    if (!normalizedProductSearch) return products;

    return products.filter((product) =>
      [product.name, product.description ?? '', getProductCategory(product)].some((value) =>
        normalizeSearchText(value).includes(normalizedProductSearch),
      ),
    );
  }, [products, normalizedProductSearch]);
  const productCategories = useMemo(() => {
    const categories = new Map<string, string>();
    for (const product of products) {
      const category = getProductCategory(product);
      const key = getCategoryKey(category);
      if (!categories.has(key)) categories.set(key, category);
    }

    return Array.from(categories.values()).sort((left, right) => {
      const leftIsPromotions = getCategoryKey(left) === getCategoryKey('Promociones');
      const rightIsPromotions = getCategoryKey(right) === getCategoryKey('Promociones');
      if (leftIsPromotions !== rightIsPromotions) return leftIsPromotions ? -1 : 1;
      return left.localeCompare(right, 'es', { sensitivity: 'base' });
    });
  }, [products]);
  const categoryFilteredProducts = useMemo(
    () =>
      selectedCategory
        ? visibleProducts.filter(
            (product) => getCategoryKey(getProductCategory(product)) === selectedCategory,
          )
        : visibleProducts,
    [selectedCategory, visibleProducts],
  );
  const productGroups = useMemo(() => {
    const groups = new Map<string, { category: string; products: Product[] }>();
    for (const product of categoryFilteredProducts) {
      const category = getProductCategory(product);
      const key = getCategoryKey(category);
      const group = groups.get(key);
      if (group) {
        group.products.push(product);
      } else {
        groups.set(key, { category, products: [product] });
      }
    }
    return Array.from(groups.values()).sort((left, right) => {
      const leftIsPromotions = getCategoryKey(left.category) === getCategoryKey('Promociones');
      const rightIsPromotions = getCategoryKey(right.category) === getCategoryKey('Promociones');
      if (leftIsPromotions !== rightIsPromotions) return leftIsPromotions ? -1 : 1;
      return left.category.localeCompare(right.category, 'es', { sensitivity: 'base' });
    });
  }, [categoryFilteredProducts]);
  const promoProducts = useMemo(
    () => categoryFilteredProducts.filter((product) => getDiscountPercent(product) !== null),
    [categoryFilteredProducts],
  );

  useEffect(() => {
    let isCancelled = false;

    async function loadProducts(currentMerchantId: string) {
      try {
        const { data, error: queryError } = await supabase
          .from('products')
          .select(PRODUCT_COLUMNS)
          .eq('merchant_id', currentMerchantId)
          .eq('is_available', true)
          .order('name', { ascending: true });

        if (isCancelled) return;

        if (queryError) {
          setProductsState({
            merchantId: currentMerchantId,
            items: [],
            error: getDataErrorMessage(
              queryError,
              'No pudimos cargar los productos de este comercio.',
            ),
          });
          return;
        }

        setProductsState({
          merchantId: currentMerchantId,
          items: (data ?? []) as Product[],
          error: null,
        });
      } catch (err) {
        if (isCancelled) return;
        setProductsState({
          merchantId: currentMerchantId,
          items: [],
          error: getDataErrorMessage(err, 'No pudimos cargar los productos de este comercio.'),
        });
      }
    }

    void loadProducts(merchant.id);

    return () => {
      isCancelled = true;
    };
  }, [merchant.id, reloadKey]);

  function handleRetry() {
    setProductsState(EMPTY_PRODUCTS_STATE);
    setReloadKey((key) => key + 1);
  }

  return (
    <div className="screen-stack">
      <div className="back-row">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onBack}>
          ← Volver a comercios
        </button>
      </div>

      <section className="merchant-hero" aria-labelledby="merchant-title">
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

        <div className="merchant-hero-identity">
          <MerchantLogo
            name={merchant.name}
            logoUrl={merchant.logo_url}
            className="merchant-logo--hero"
          />
          <div>
            <h1 id="merchant-title" className="catalog-title">
              {merchant.name}
            </h1>
            <p className="catalog-subtitle">
              {merchant.address}
              {merchant.landmark ? ` · ${merchant.landmark}` : ''}
            </p>
          </div>
        </div>

        <div className="merchant-hero-meta">
          <span>Zona: {zone.name}</span>
          <span>Domicilio base: {formatCOP(zone.base_delivery_fee)}</span>
          <span>Tel: {merchant.phone}</span>
        </div>
      </section>

      <section className="merchants-section" aria-labelledby="products-heading">
        <div className="section-header">
          <h2 id="products-heading" className="section-title">
            Productos disponibles
          </h2>
          {!loading && !error && (
            <span className="count-pill">
              {categoryFilteredProducts.length} de {products.length}{' '}
              {products.length === 1 ? 'producto' : 'productos'}
            </span>
          )}
        </div>

        {!loading && !error && products.length > 0 && (
          <div className="catalog-search">
            <label className="sr-only" htmlFor="product-search">
              Buscar producto por nombre, categoría o descripción
            </label>
            <input
              id="product-search"
              type="search"
              className="field-input"
              placeholder="¿Qué se te antoja?"
              value={productSearch}
              onChange={(event) => setProductSearch(event.target.value)}
            />
            {productSearch && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setProductSearch('')}
              >
                Limpiar
              </button>
            )}
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <div
            className="product-category-nav"
            role="group"
            aria-label="Filtrar productos por categoría"
          >
            <motion.button
              type="button"
              className={
                selectedCategory === ''
                  ? 'product-category-chip product-category-chip--active'
                  : 'product-category-chip'
              }
              aria-pressed={selectedCategory === ''}
              onClick={() => setSelectedCategory('')}
              whileTap={{ scale: 0.97 }}
              transition={graniSnappy}
            >
              Todas
            </motion.button>
            {productCategories.map((category) => {
              const categoryKey = getCategoryKey(category);
              const isSelected = selectedCategory === categoryKey;
              return (
                <motion.button
                  key={categoryKey}
                  type="button"
                  className={
                    isSelected
                      ? 'product-category-chip product-category-chip--active'
                      : 'product-category-chip'
                  }
                  aria-pressed={isSelected}
                  onClick={() => setSelectedCategory(categoryKey)}
                  whileTap={{ scale: 0.97 }}
                  transition={graniSnappy}
                >
                  {category}
                </motion.button>
              );
            })}
          </div>
        )}

        {!loading && !error && promoProducts.length > 0 && (
          <section className="product-promotions" aria-labelledby="product-promotions-heading">
            <div className="product-promo-heading">
              <div>
                <p className="product-promo-eyebrow">Ofertas del comercio</p>
                <h3 id="product-promotions-heading" className="section-title">
                  Promos y combos
                </h3>
              </div>
              <span className="field-hint">Desliza para ver más</span>
            </div>
            <ul className="product-promo-carousel" aria-label="Productos en promoción">
              {promoProducts.map((product) => {
                const discountPercent = getDiscountPercent(product);
                return (
                  <li key={product.id} className="product-promo-slide">
                    <article className="product-promo-card">
                      <div className="product-artwork product-promo-artwork">
                        <ProductArtwork product={product} />
                        {discountPercent !== null && (
                          <span className="product-discount-badge">-{discountPercent}%</span>
                        )}
                      </div>
                      <div className="product-promo-body">
                        <span className="product-category-label">
                          {getProductCategory(product)}
                        </span>
                        <h4 className="product-promo-name">{product.name}</h4>
                        <ProductPrice product={product} />
                        <motion.button
                          type="button"
                          className="btn btn--primary btn--sm product-promo-add"
                          onClick={() => onAddProduct(product)}
                          whileTap={{ scale: 0.94 }}
                          transition={graniSnappy}
                        >
                          <Plus size={17} strokeWidth={2.5} aria-hidden="true" />
                          Agregar
                        </motion.button>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {loading ? (
          <div className="product-grid" aria-busy="true" aria-label="Cargando productos">
            {[1, 2, 3].map((item) => (
              <div key={item} className="product-card product-card--skeleton">
                <div className="skeleton-line skeleton-line--md" />
                <div className="skeleton-line skeleton-line--full" />
                <div className="skeleton-line skeleton-line--sm" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="alert alert--error alert--with-action" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn--secondary btn--sm" onClick={handleRetry}>
              Reintentar
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">Sin productos disponibles</p>
            <p className="empty-state-text">
              Este comercio no tiene productos habilitados en este momento.
            </p>
          </div>
        ) : categoryFilteredProducts.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">
              {productSearch ? 'No encontramos ese producto' : 'No hay productos en esta categoría'}
            </p>
            <p className="empty-state-text">
              {productSearch
                ? 'Prueba con otro nombre, categoría o ingrediente.'
                : 'Elige otra categoría para ver más productos.'}
            </p>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setProductSearch('');
                setSelectedCategory('');
              }}
            >
              Ver todos los productos
            </button>
          </div>
        ) : (
          <div className="product-category-groups">
            {productGroups.map((group) => (
              <section
                key={getCategoryKey(group.category)}
                className="product-category-section"
                aria-labelledby={`product-category-${getCategoryKey(group.category)}`}
              >
                <div className="product-category-heading">
                  <h3
                    id={`product-category-${getCategoryKey(group.category)}`}
                    className="section-title"
                  >
                    {group.category}
                  </h3>
                  <span className="count-pill">{group.products.length}</span>
                </div>
                <ul className="product-grid">
                  {group.products.map((product) => {
                    const quantity = isSameCartMerchant
                      ? (cartQuantities[product.id] ?? 0)
                      : 0;
                    const discountPercent = getDiscountPercent(product);

                    return (
                      <li key={product.id} className="product-card">
                        <div className="product-artwork">
                          <ProductArtwork product={product} />
                          {discountPercent !== null && (
                            <span className="product-discount-badge">
                              -{discountPercent}%
                            </span>
                          )}
                        </div>

                        <div className="product-body">
                          <div className="product-info">
                            <h4 className="product-name">{product.name}</h4>
                            {product.description && (
                              <p className="product-description">{product.description}</p>
                            )}
                          </div>

                          <div className="product-footer">
                            <ProductPrice product={product} />

                            {quantity > 0 ? (
                              <div
                                className="stepper"
                                role="group"
                                aria-label={`Cantidad de ${product.name}`}
                              >
                                <button
                                  type="button"
                                  className="stepper-btn"
                                  aria-label={`Disminuir cantidad de ${product.name}`}
                                  onClick={() => onUpdateQuantity(product, quantity - 1)}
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
                                  disabled={quantity >= MAX_ITEM_QUANTITY}
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <motion.button
                                type="button"
                                className="btn btn--primary btn--sm"
                                onClick={() => onAddProduct(product)}
                                whileTap={{ scale: 0.94 }}
                                transition={graniSnappy}
                              >
                                Agregar
                              </motion.button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
