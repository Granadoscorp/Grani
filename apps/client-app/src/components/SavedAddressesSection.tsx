import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MapPin, Pencil, Star, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ARJONA_COORDINATES, type Coordinates, type SavedAddress } from '../types/address';
import { getDataErrorMessage } from '../utils/errors';
import { LocationPickerMap } from './LocationPickerMap';

interface SavedAddressesSectionProps {
  userId: string;
}

const ADDRESS_COLUMNS = 'id, label, address, landmark, lat, lng, is_default';

async function fetchSavedAddresses(userId: string): Promise<SavedAddress[]> {
  const { data, error } = await supabase
    .from('user_addresses')
    .select(ADDRESS_COLUMNS)
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('label', { ascending: true });

  if (error) throw error;
  return (data ?? []) as SavedAddress[];
}

export function SavedAddressesSection({ userId }: SavedAddressesSectionProps) {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingDefaultId, setUpdatingDefaultId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAddresses = useCallback(async () => {
    try {
      setAddresses(await fetchSavedAddresses(userId));
      setError(null);
    } catch (loadError) {
      setError(getDataErrorMessage(loadError, 'No pudimos cargar tus direcciones.'));
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    fetchSavedAddresses(userId)
      .then((rows) => {
        if (!active) return;
        setAddresses(rows);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(getDataErrorMessage(loadError, 'No pudimos cargar tus direcciones.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  function resetAddressForm() {
    setEditingAddressId(null);
    setLabel('');
    setAddress('');
    setLandmark('');
    setCoordinates(null);
    setMapOpen(false);
  }

  function startEditingAddress(savedAddress: SavedAddress) {
    setEditingAddressId(savedAddress.id);
    setLabel(savedAddress.label);
    setAddress(savedAddress.address);
    setLandmark(savedAddress.landmark);
    setCoordinates(
      savedAddress.lat !== null && savedAddress.lng !== null
        ? { lat: savedAddress.lat, lng: savedAddress.lng }
        : null,
    );
    setMapOpen(true);
    setError(null);
  }

  async function handleSaveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    try {
      const addressFields = {
        label: label.trim(),
        address: address.trim(),
        landmark: landmark.trim(),
        lat: coordinates?.lat ?? null,
        lng: coordinates?.lng ?? null,
      };

      if (editingAddressId) {
        const { error: updateError } = await supabase
          .from('user_addresses')
          .update(addressFields)
          .eq('user_id', userId)
          .eq('id', editingAddressId)
          .select('id')
          .single();
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase.from('user_addresses').insert({
          ...addressFields,
          user_id: userId,
          is_default: addresses.length === 0,
        });
        if (insertError) throw insertError;
      }

      resetAddressForm();
      await loadAddresses();
    } catch (saveError) {
      setError(getDataErrorMessage(saveError, 'No pudimos guardar la dirección.'));
    } finally {
      setSaving(false);
    }
  }

  async function setDefault(id: string) {
    setUpdatingDefaultId(id);
    setError(null);
    try {
      const { error: clearError } = await supabase
        .from('user_addresses')
        .update({ is_default: false })
        .eq('user_id', userId)
        .neq('id', id);
      if (clearError) throw clearError;

      const { error: setError } = await supabase
        .from('user_addresses')
        .update({ is_default: true })
        .eq('user_id', userId)
        .eq('id', id);
      if (setError) throw setError;

      await loadAddresses();
    } catch (updateError) {
      setError(getDataErrorMessage(updateError, 'No pudimos cambiar la dirección principal.'));
    } finally {
      setUpdatingDefaultId(null);
    }
  }

  async function deleteAddress(id: string) {
    setDeletingId(id);
    setError(null);
    try {
      const { error: deleteError } = await supabase
        .from('user_addresses')
        .delete()
        .eq('user_id', userId)
        .eq('id', id);
      if (deleteError) throw deleteError;
      if (editingAddressId === id) resetAddressForm();
      await loadAddresses();
    } catch (deleteError) {
      setError(getDataErrorMessage(deleteError, 'No pudimos eliminar la dirección.'));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="saved-addresses" aria-labelledby="saved-addresses-heading">
      <div>
        <h3 id="saved-addresses-heading" className="section-title">
          Mis direcciones
        </h3>
        <p className="dialog-text">Guarda tus puntos frecuentes para agilizar el próximo pedido.</p>
      </div>

      {error && (
        <p className="alert alert--error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="field-hint">Cargando direcciones…</p>
      ) : addresses.length === 0 ? (
        <p className="field-hint">Todavía no tienes direcciones guardadas.</p>
      ) : (
        <ul className="saved-address-list">
          {addresses.map((savedAddress) => (
            <li key={savedAddress.id} className="saved-address-card">
              <div className="saved-address-copy">
                <strong>
                  <MapPin size={17} aria-hidden="true" />
                  {savedAddress.label}
                  {savedAddress.is_default && <span className="saved-address-default">Principal</span>}
                </strong>
                <span>{savedAddress.address}</span>
                <span>{savedAddress.landmark}</span>
              </div>
              <div className="saved-address-actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => startEditingAddress(savedAddress)}
                  disabled={saving || updatingDefaultId !== null || deletingId !== null}
                  aria-label={`Editar dirección ${savedAddress.label}`}
                >
                  <Pencil size={16} aria-hidden="true" />
                  Editar
                </button>
                {!savedAddress.is_default && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => void setDefault(savedAddress.id)}
                    disabled={saving || updatingDefaultId !== null || deletingId !== null}
                  >
                    <Star size={16} aria-hidden="true" />
                    {updatingDefaultId === savedAddress.id ? 'Actualizando…' : 'Principal'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--ghost btn--sm btn--danger-text"
                  onClick={() => void deleteAddress(savedAddress.id)}
                  disabled={saving || deletingId !== null || updatingDefaultId !== null}
                  aria-label={`Eliminar dirección ${savedAddress.label}`}
                >
                  <Trash2 size={16} aria-hidden="true" />
                  {deletingId === savedAddress.id ? 'Eliminando…' : 'Eliminar'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form className="saved-address-form" onSubmit={(event) => void handleSaveAddress(event)}>
        <h4 className="saved-address-form-title">
          {editingAddressId
            ? 'Editar dirección'
            : addresses.length === 0
              ? 'Agrega tu primera dirección'
              : 'Agregar otra dirección'}
        </h4>
        <label className="field">
          <span className="field-label">Nombre corto</span>
          <input
            className="field-input"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Casa, trabajo..."
            maxLength={40}
            required
          />
        </label>
        <label className="field">
          <span className="field-label">Dirección</span>
          <input
            className="field-input"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            autoComplete="street-address"
            maxLength={200}
            required
          />
        </label>
        <label className="field">
          <span className="field-label">Punto de referencia</span>
          <input
            className="field-input"
            value={landmark}
            onChange={(event) => setLandmark(event.target.value)}
            maxLength={200}
            required
          />
        </label>
        <details
          className="saved-address-map"
          open={mapOpen}
          onToggle={(event) => setMapOpen(event.currentTarget.open)}
        >
          <summary>{editingAddressId ? 'Ajustar ubicación en el mapa' : 'Fijar ubicación en el mapa (opcional)'}</summary>
          {mapOpen && <LocationPickerMap value={coordinates} onChange={setCoordinates} />}
          {mapOpen && !coordinates && (
            <button
              type="button"
              className="btn btn--ghost btn--sm saved-address-default-location"
              onClick={() => setCoordinates(ARJONA_COORDINATES)}
            >
              Usar el centro de Arjona
            </button>
          )}
        </details>
        {editingAddressId && (
          <button
            type="button"
            className="btn btn--secondary"
            onClick={resetAddressForm}
            disabled={saving}
          >
            Cancelar edición
          </button>
        )}
        <button type="submit" className="btn btn--primary" disabled={saving}>
          {saving ? 'Guardando…' : editingAddressId ? 'Guardar cambios' : 'Guardar dirección'}
        </button>
      </form>
    </section>
  );
}
