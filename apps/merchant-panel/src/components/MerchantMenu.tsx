import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { formatCOP, type Product } from '@grani/shared';
import { AnimatePresence, fadeInUp, GraniSwitch, ImageDropzone, motion } from '@grani/ui';
import { supabase } from '../lib/supabase';
import { uploadMerchantImage } from '../lib/imageUpload';
import { getDataErrorMessage } from '../utils/errors';

const PRODUCT_COLUMNS =
  'id, merchant_id, name, category, description, price, compare_at_price, image_url, is_available';

const PRODUCT_CATEGORY_SUGGESTIONS = [
  'Promociones',
  'Parrilla',
  'Hamburguesas',
  'Para picar',
  'Bebidas',
  'Adicionales',
  'Postres',
  'Medicamentos',
  'Cuidado personal',
  'Canasta',
  'Lácteos',
  'General',
];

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

interface MerchantMenuProps {
  merchantId: string;
}

interface ProductForm {
  name: string;
  category: string;
  description: string;
  price: string;
  compare_at_price: string;
  is_available: boolean;
}

const EMPTY_FORM: ProductForm = {
  name: '',
  category: 'General',
  description: '',
  price: '',
  compare_at_price: '',
  is_available: true,
};

function getDiscountPercent(product: Product): number | null {
  const compareAtPrice = product.compare_at_price;
  if (typeof compareAtPrice !== 'number' || compareAtPrice <= product.price || compareAtPrice <= 0) {
    return null;
  }
  return Math.max(1, Math.round(((compareAtPrice - product.price) / compareAtPrice) * 100));
}

export function MerchantMenu({ merchantId }: MerchantMenuProps) {
  const [productsState, setProductsState] = useState<ProductsState>(EMPTY_PRODUCTS_STATE);
  const [reloadKey, setReloadKey] = useState(0);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageResetKey, setImageResetKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isCurrent = productsState.merchantId === merchantId;
  const products = useMemo(
    () => (isCurrent ? productsState.items : []),
    [isCurrent, productsState.items],
  );
  const loading = !isCurrent;
  const loadError = isCurrent ? productsState.error : null;

  const reloadProducts = useCallback(() => {
    setProductsState(EMPTY_PRODUCTS_STATE);
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function loadProducts() {
      try {
        const { data, error } = await supabase
          .from('products')
          .select(PRODUCT_COLUMNS)
          .eq('merchant_id', merchantId)
          .order('name', { ascending: true });

        if (isCancelled) return;
        if (error) {
          setProductsState({
            merchantId,
            items: [],
            error: getDataErrorMessage(error, 'No pudimos cargar los productos del menú.'),
          });
          return;
        }

        setProductsState({
          merchantId,
          items: (data ?? []) as Product[],
          error: null,
        });
      } catch (error) {
        if (isCancelled) return;
        setProductsState({
          merchantId,
          items: [],
          error: getDataErrorMessage(error, 'No pudimos cargar los productos del menú.'),
        });
      }
    }

    void loadProducts();
    return () => {
      isCancelled = true;
    };
  }, [merchantId, reloadKey]);

  function startNewProduct() {
    setEditingProductId(null);
    setForm(EMPTY_FORM);
    setImageFile(null);
    setImageResetKey((key) => key + 1);
    setFormError(null);
  }

  function startEditProduct(product: Product) {
    setEditingProductId(product.id);
    setForm({
      name: product.name,
      category: product.category?.trim() || 'General',
      description: product.description ?? '',
      price: String(product.price),
      compare_at_price:
        product.compare_at_price == null ? '' : String(product.compare_at_price),
      is_available: product.is_available,
    });
    setImageFile(null);
    setImageResetKey((key) => key + 1);
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const price = Number(form.price);
    if (!Number.isSafeInteger(price) || price < 0) {
      setFormError('Ingresa un precio entero igual o mayor a cero.');
      return;
    }

    const compareAtPriceInput = form.compare_at_price.trim();
    const compareAtPrice = compareAtPriceInput === '' ? null : Number(compareAtPriceInput);
    if (
      compareAtPrice !== null &&
      (!Number.isSafeInteger(compareAtPrice) || compareAtPrice < 0)
    ) {
      setFormError('El precio anterior debe ser un entero igual o mayor a cero.');
      return;
    }

    setSaving(true);
    setFormError(null);
    let imageSaveError = false;

    try {
      const fields = {
        name: form.name.trim(),
        category: form.category.trim() || 'General',
        description: form.description.trim() || null,
        price,
        compare_at_price: compareAtPrice,
        is_available: form.is_available,
      };

      const result = editingProductId
        ? await supabase
            .from('products')
            .update(fields)
            .eq('id', editingProductId)
            .eq('merchant_id', merchantId)
            .select(PRODUCT_COLUMNS)
            .single()
        : await supabase
            .from('products')
            .insert({ ...fields, merchant_id: merchantId })
            .select(PRODUCT_COLUMNS)
            .single();

      if (result.error) {
        setFormError(getDataErrorMessage(result.error, 'No pudimos guardar el producto.'));
        return;
      }

      let savedProduct = result.data as Product;
      setEditingProductId(savedProduct.id);
      if (imageFile) {
        try {
          const imageUrl = await uploadMerchantImage(
            'product',
            merchantId,
            imageFile,
            savedProduct.id,
          );
          const imageResult = await supabase
            .from('products')
            .update({ image_url: imageUrl })
            .eq('id', savedProduct.id)
            .eq('merchant_id', merchantId)
            .select(PRODUCT_COLUMNS)
            .single();

          if (imageResult.error) {
            imageSaveError = true;
            setFormError(
              `El producto se guardó, pero no pudimos asociar su imagen: ${getDataErrorMessage(
                imageResult.error,
                'Intenta subirla nuevamente.',
              )}`,
            );
          } else {
            savedProduct = imageResult.data as Product;
          }
        } catch (error) {
          imageSaveError = true;
          setFormError(
            error instanceof Error
              ? `El producto se guardó, pero ${error.message.toLowerCase()}`
              : 'El producto se guardó, pero no pudimos procesar o subir la imagen.',
          );
        }
      }

      setProductsState((current) => {
        const currentItems = current.merchantId === merchantId ? current.items : [];
        const exists = currentItems.some((product) => product.id === savedProduct.id);
        return {
          merchantId,
          items: exists
            ? currentItems.map((product) => (product.id === savedProduct.id ? savedProduct : product))
            : [...currentItems, savedProduct].sort((left, right) =>
                left.name.localeCompare(right.name, 'es'),
              ),
          error: null,
        };
      });

      if (!imageSaveError) {
        setEditingProductId(null);
        setForm(EMPTY_FORM);
        setImageFile(null);
        setImageResetKey((key) => key + 1);
      }
    } catch (error) {
      setFormError(getDataErrorMessage(error, 'No pudimos guardar el producto.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="menu-panel" aria-labelledby="menu-title">
      <div className="section-header">
        <div>
          <h2 id="menu-title" className="section-title">
            Menú y productos
          </h2>
          <p className="section-description">
            Administra lo que tus clientes pueden encontrar y pedir.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={startNewProduct}>
          Agregar producto
        </button>
      </div>

      <form className="form product-editor" onSubmit={(event) => void handleSubmit(event)}>
        <h3 className="product-editor-title">
          {editingProductId ? 'Editar producto' : 'Nuevo producto'}
        </h3>
        <div className="settings-grid">
          <label className="field">
            <span className="field-label">Nombre</span>
            <input
              className="field-input"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              required
              maxLength={120}
            />
          </label>
          <label className="field">
            <span className="field-label">Precio (COP)</span>
            <input
              className="field-input"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={form.price}
              onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Categoría</span>
            <input
              className="field-input"
              list="product-category-suggestions"
              value={form.category}
              onChange={(event) =>
                setForm((current) => ({ ...current, category: event.target.value }))
              }
              maxLength={80}
              required
            />
            <datalist id="product-category-suggestions">
              {PRODUCT_CATEGORY_SUGGESTIONS.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span className="field-label">Precio antes / tachado (opcional)</span>
            <input
              className="field-input"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={form.compare_at_price}
              onChange={(event) =>
                setForm((current) => ({ ...current, compare_at_price: event.target.value }))
              }
            />
            <span className="field-hint">
              Si supera el precio actual, se mostrará como descuento en la app de clientes.
            </span>
          </label>
          <label className="field settings-grid-span">
            <span className="field-label">Descripción</span>
            <textarea
              className="field-input field-textarea"
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({ ...current, description: event.target.value }))
              }
              maxLength={500}
              rows={3}
            />
          </label>
        </div>

        <div className="product-editor-bottom">
          <div className="store-toggle">
            <span>
              <strong>{form.is_available ? 'Disponible' : 'No disponible'}</strong>
              <span>Visible para clientes cuando está disponible.</span>
            </span>
            <GraniSwitch
              checked={form.is_available}
              onCheckedChange={(is_available) =>
                setForm((current) => ({ ...current, is_available }))
              }
              ariaLabel={form.is_available ? 'Pausar producto' : 'Marcar producto disponible'}
            />
          </div>

          <div className="product-image-picker">
            <ImageDropzone
              key={`product-image-${imageResetKey}`}
              label="Foto del producto"
              imageUrl={
                products.find((product) => product.id === editingProductId)?.image_url
              }
              alt={`Foto de ${form.name || 'producto'}`}
              aspectRatio="landscape"
              fallbackText={form.name.trim().slice(0, 1).toUpperCase()}
              hint="Máximo 800 px · JPG, PNG o WebP · hasta 5 MB"
              onFileChange={setImageFile}
            />
          </div>
        </div>

        {formError && (
          <p className="alert alert--error" role="alert">
            {formError}
          </p>
        )}

        <div className="settings-actions">
          {editingProductId && (
            <button type="button" className="btn btn--secondary" onClick={startNewProduct}>
              Cancelar edición
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar producto'}
          </button>
        </div>
      </form>

      {loading ? (
        <div className="empty-state" aria-busy="true">
          Cargando productos...
        </div>
      ) : loadError ? (
        <div className="alert alert--error alert--with-action" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={reloadProducts}>
            Reintentar
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-title">Aún no hay productos</p>
          <p className="empty-state-text">Agrega el primer producto para completar tu menú.</p>
        </div>
      ) : (
        <div className="menu-product-list">
          <AnimatePresence initial={false}>
            {products.map((product) => {
              const discountPercent = getDiscountPercent(product);
              return (
                <motion.article
                  key={product.id}
                  className="menu-product-card"
                  variants={fadeInUp}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  layout
                >
                <div className="menu-product-image">
                  {product.image_url ? (
                    <img src={product.image_url} alt="" loading="lazy" />
                  ) : (
                    <span aria-hidden="true">{product.name.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <div className="menu-product-info">
                  <div className="menu-product-title-row">
                    <h3>{product.name}</h3>
                    <span className={product.is_available ? 'store-pill store-pill--open' : 'store-pill store-pill--closed'}>
                      {product.is_available ? 'Disponible' : 'Pausado'}
                    </span>
                  </div>
                  <div className="menu-product-tags">
                    <span className="menu-product-category">
                      {product.category?.trim() || 'General'}
                    </span>
                    {discountPercent !== null && (
                      <span className="menu-product-promo">-{discountPercent}%</span>
                    )}
                  </div>
                  <p>{product.description || 'Sin descripción'}</p>
                  <div className="menu-product-price">
                    {discountPercent !== null && product.compare_at_price != null && (
                      <del>{formatCOP(product.compare_at_price)}</del>
                    )}
                    <strong>{formatCOP(product.price)}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => startEditProduct(product)}
                  aria-label={`Editar ${product.name}`}
                >
                  Editar
                </button>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
