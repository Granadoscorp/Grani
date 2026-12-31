import { useEffect, useState, type FormEvent } from 'react';
import { ImageDropzone, modalTransition, motion, SoundToggle } from '@grani/ui';
import { useAuth } from '../contexts/auth-context';
import { SavedAddressesSection } from './SavedAddressesSection';

interface ProfileDialogProps {
  onClose: () => void;
}

export function ProfileDialog({ onClose }: ProfileDialogProps) {
  const { profile, saveProfile, saveAvatar } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) onClose();
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose, saving]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    try {
      const result = await saveProfile(fullName, phone);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (avatarFile) {
        const avatarResult = await saveAvatar(avatarFile);
        if (avatarResult.error) {
          setError(`Tus datos se guardaron, pero ${avatarResult.error.toLowerCase()}`);
          return;
        }
      }
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'No pudimos guardar tu perfil.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.div
      className="dialog-backdrop profile-dialog-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <motion.section
        className="dialog-card dialog-card--profile"
        variants={modalTransition}
        role="dialog"
        aria-modal="true"
        aria-labelledby="client-profile-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="profile-dialog-header">
          <h2 id="client-profile-title" className="dialog-title">
            Mi perfil
          </h2>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar perfil"
          >
            Cerrar
          </button>
        </div>

        <p className="dialog-text">Actualiza tus datos de contacto y las preferencias de audio.</p>

        <form className="form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="profile-avatar-field">
            <ImageDropzone
              label="Foto de perfil"
              imageUrl={profile?.avatar_url}
              alt={`Foto de ${profile?.full_name ?? 'perfil'}`}
              aspectRatio="square"
              shape="circle"
              className="profile-avatar-dropzone"
              fallbackText={fullName
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => Array.from(part)[0]?.toUpperCase() ?? '')
                .join('')}
              hint="JPG, PNG o WebP · hasta 5 MB"
              onFileChange={setAvatarFile}
            />
          </div>

          <label className="field">
            <span className="field-label">Nombre completo</span>
            <input
              className="field-input"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              autoComplete="name"
              maxLength={120}
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Teléfono</span>
            <input
              className="field-input"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              autoComplete="tel"
              maxLength={30}
              required
            />
          </label>

          <div className="profile-sound-setting">
            <div>
              <strong>Sonidos de Grani</strong>
              <span>Activa o silencia las alertas de la aplicación.</span>
            </div>
            <SoundToggle className="btn btn--secondary btn--sm sound-toggle" />
          </div>

          {error && (
            <p className="alert alert--error" role="alert">
              {error}
            </p>
          )}

          <div className="dialog-actions">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar perfil'}
            </button>
          </div>
        </form>
        {profile?.id && <SavedAddressesSection userId={profile.id} />}
      </motion.section>
    </motion.div>
  );
}
