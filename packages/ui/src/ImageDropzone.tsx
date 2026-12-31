import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Camera } from 'lucide-react';

export type ImageAspectRatio = 'square' | 'landscape' | 'wide';

interface ImageDropzoneProps {
  label: string;
  imageUrl?: string | null;
  alt: string;
  onFileChange: (file: File) => void;
  aspectRatio?: ImageAspectRatio;
  shape?: 'rounded' | 'circle';
  fallbackText?: string;
  hint?: string;
  className?: string;
  disabled?: boolean;
}

const ASPECT_RATIOS: Record<ImageAspectRatio, string> = {
  square: '1 / 1',
  landscape: '16 / 9',
  wide: '3 / 1',
};

export function ImageDropzone({
  label,
  imageUrl,
  alt,
  onFileChange,
  aspectRatio = 'landscape',
  shape = 'rounded',
  fallbackText,
  hint,
  className = '',
  disabled = false,
}: ImageDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const previewUrl = localPreview ?? imageUrl ?? null;

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  function selectFile(file: File | undefined) {
    if (!file || disabled) return;
    setLocalPreview(URL.createObjectURL(file));
    onFileChange(file);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    selectFile(event.currentTarget.files?.[0]);
    event.currentTarget.value = '';
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files[0]);
  }

  return (
    <div
      className={[
        'grani-image-dropzone',
        `grani-image-dropzone--${shape}`,
        className,
        isDragging ? 'grani-image-dropzone--dragging' : '',
        disabled ? 'grani-image-dropzone--disabled' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ aspectRatio: ASPECT_RATIOS[aspectRatio] }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      aria-label={label}
    >
      <input
        id={inputId}
        ref={inputRef}
        className="grani-image-dropzone-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleChange}
        disabled={disabled}
        aria-label={label}
        tabIndex={-1}
      />

      {previewUrl ? (
        <img className="grani-image-dropzone-preview" src={previewUrl} alt={alt} />
      ) : (
        <div className="grani-image-dropzone-placeholder">
          {fallbackText ? (
            <span className="grani-image-dropzone-initials" aria-hidden="true">
              {fallbackText}
            </span>
          ) : (
            <Camera size={24} strokeWidth={1.8} aria-hidden="true" />
          )}
          <span>{label}</span>
        </div>
      )}

      <button
        type="button"
        className="grani-image-dropzone-action"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        aria-describedby={hint ? `${inputId}-hint` : undefined}
      >
        <Camera size={16} strokeWidth={2} aria-hidden="true" />
        <span>{previewUrl ? 'Cambiar foto' : 'Subir imagen'}</span>
      </button>

      {hint && (
        <span id={`${inputId}-hint`} className="grani-image-dropzone-hint">
          {hint}
        </span>
      )}
    </div>
  );
}
