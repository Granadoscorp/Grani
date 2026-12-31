import { useState, type FormEvent } from 'react';
import type { Merchant } from '@grani/shared';
import { GraniSwitch, ImageDropzone } from '@grani/ui';
import type { EditableMerchantFields } from '../contexts/auth-context';
import { uploadMerchantImage } from '../lib/imageUpload';

interface MerchantSettingsProps {
  merchant: Merchant;
  onSave: (merchantId: string, updates: EditableMerchantFields) => Promise<{ error: string | null }>;
}

export function MerchantSettings({ merchant, onSave }: MerchantSettingsProps) {
  const [form, setForm] = useState({
    name: merchant.name,
    category: merchant.category,
    address: merchant.address,
    landmark: merchant.landmark ?? '',
    phone: merchant.phone,
    is_open: merchant.is_open,
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [imageResetKey, setImageResetKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setError(null);
    setSuccess(null);
    setSaving(true);

    try {
      const result = await onSave(merchant.id, {
        name: form.name.trim(),
        category: form.category.trim(),
        address: form.address.trim(),
        landmark: form.landmark.trim() || null,
        phone: form.phone.trim(),
        is_open: form.is_open,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      if (logoFile) {
        const logoUrl = await uploadMerchantImage('logo', merchant.id, logoFile);
        const logoResult = await onSave(merchant.id, { logo_url: logoUrl });
        if (logoResult.error) {
          setError(`Los datos se guardaron, pero no pudimos guardar el logo: ${logoResult.error}`);
          return;
        }
      }

      if (bannerFile) {
        const bannerUrl = await uploadMerchantImage('banner', merchant.id, bannerFile);
        const bannerResult = await onSave(merchant.id, { banner_url: bannerUrl });
        if (bannerResult.error) {
          setError(
            `Los datos se guardaron, pero no pudimos guardar el banner: ${bannerResult.error}`,
          );
          return;
        }
      }

      setLogoFile(null);
      setBannerFile(null);
      setImageResetKey((key) => key + 1);
      setSuccess('Configuración guardada.');
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'No pudimos procesar o subir la imagen.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="settings-panel" aria-labelledby="merchant-settings-title">
      <div className="section-header">
        <div>
          <h2 id="merchant-settings-title" className="section-title">
            Configuración del comercio
          </h2>
          <p className="section-description">Administra la información visible para tus clientes.</p>
        </div>
      </div>

      <form className="form settings-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="settings-grid">
          <label className="field">
            <span className="field-label">Nombre del comercio</span>
            <input
              className="field-input"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              required
              maxLength={120}
              autoComplete="organization"
            />
          </label>

          <label className="field">
            <span className="field-label">Categoría</span>
            <input
              className="field-input"
              value={form.category}
              onChange={(event) =>
                setForm((current) => ({ ...current, category: event.target.value }))
              }
              required
              maxLength={80}
            />
          </label>

          <label className="field">
            <span className="field-label">Dirección</span>
            <input
              className="field-input"
              value={form.address}
              onChange={(event) =>
                setForm((current) => ({ ...current, address: event.target.value }))
              }
              required
              maxLength={180}
              autoComplete="street-address"
            />
          </label>

          <label className="field">
            <span className="field-label">Punto de referencia</span>
            <input
              className="field-input"
              value={form.landmark}
              onChange={(event) =>
                setForm((current) => ({ ...current, landmark: event.target.value }))
              }
              maxLength={180}
            />
          </label>

          <label className="field">
            <span className="field-label">Teléfono</span>
            <input
              className="field-input"
              type="tel"
              value={form.phone}
              onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
              required
              maxLength={30}
              autoComplete="tel"
            />
          </label>
        </div>

        <div className="store-toggle">
          <span>
            <strong>{form.is_open ? 'Abierto' : 'Cerrado'}</strong>
            <span>Permite o pausa nuevos pedidos del comercio.</span>
          </span>
          <GraniSwitch
            checked={form.is_open}
            onCheckedChange={(is_open) => setForm((current) => ({ ...current, is_open }))}
            ariaLabel={form.is_open ? 'Cerrar comercio' : 'Abrir comercio'}
          />
        </div>

        <div className="image-settings-grid">
          <div className="image-upload-card">
            <span className="field-label">Logo del comercio</span>
            <ImageDropzone
              key={`logo-${imageResetKey}`}
              label="Logo del comercio"
              imageUrl={merchant.logo_url}
              alt={`Logo de ${merchant.name}`}
              aspectRatio="square"
              fallbackText={merchant.name.trim().slice(0, 1).toUpperCase()}
              hint="Máximo 512 px · JPG, PNG o WebP · hasta 5 MB"
              onFileChange={setLogoFile}
            />
          </div>

          <div className="image-upload-card image-upload-card--banner">
            <span className="field-label">Banner del comercio</span>
            <ImageDropzone
              key={`banner-${imageResetKey}`}
              label="Imagen de portada"
              imageUrl={merchant.banner_url}
              alt={`Portada de ${merchant.name}`}
              aspectRatio="wide"
              hint="Máximo 1200 px · JPG, PNG o WebP · hasta 5 MB"
              onFileChange={setBannerFile}
            />
          </div>
        </div>

        {error && (
          <p className="alert alert--error" role="alert">
            {error}
          </p>
        )}
        {success && (
          <p className="alert alert--success" role="status">
            {success}
          </p>
        )}

        <div className="settings-actions">
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar configuración'}
          </button>
        </div>
      </form>
    </section>
  );
}
