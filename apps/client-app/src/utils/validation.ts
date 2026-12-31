const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validateEmail(value: string): string | null {
  const email = normalizeEmail(value);
  if (!email) {
    return 'Ingresa tu correo electrónico.';
  }
  if (!EMAIL_REGEX.test(email)) {
    return 'Ingresa un correo electrónico válido.';
  }
  return null;
}

export function validatePassword(value: string, isRegister: boolean): string | null {
  if (!value) {
    return 'Ingresa tu contraseña.';
  }
  if (isRegister && value.length < 6) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  return null;
}

export function validateFullName(value: string): string | null {
  const name = value.trim();
  if (name.length < 2) {
    return 'Ingresa tu nombre completo.';
  }
  return null;
}

export function normalizePhone(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function validatePhone(value: string): string | null {
  const normalized = normalizePhone(value);
  if (!normalized) {
    return 'Ingresa tu número de teléfono.';
  }

  if (!/^[+\d()\-\s]+$/.test(normalized)) {
    return 'El teléfono solo puede contener números y separadores (+, -, espacios).';
  }

  const digits = normalized.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return 'Ingresa un número de teléfono válido (entre 7 y 15 dígitos).';
  }

  return null;
}
