interface ErrorWithMessage {
  message: string;
  code?: string;
}

function isErrorWithMessage(error: unknown): error is ErrorWithMessage {
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  );
}

export function getAuthErrorMessage(error: unknown): string {
  if (!isErrorWithMessage(error)) {
    return 'Ocurrió un error inesperado. Intenta de nuevo.';
  }

  const normalized = error.message.toLowerCase();

  if (normalized.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (normalized.includes('email not confirmed')) {
    return 'Debes confirmar tu correo electrónico antes de iniciar sesión.';
  }
  if (normalized.includes('user already registered')) {
    return 'Este correo ya está registrado. Intenta iniciar sesión.';
  }
  if (normalized.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (normalized.includes('rate limit') || normalized.includes('too many requests')) {
    return 'Demasiados intentos. Espera un momento antes de volver a intentar.';
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'Sin conexión. Verifica tu internet e intenta nuevamente.';
  }

  return error.message;
}

export function getDataErrorMessage(error: unknown, fallback: string): string {
  if (!isErrorWithMessage(error)) {
    return fallback;
  }

  const normalized = error.message.toLowerCase();

  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.';
  }
  if (error.code === '42501') {
    return 'No tienes permiso para realizar esta acción.';
  }
  if (error.code === 'PGRST116') {
    return 'No se encontró el registro solicitado.';
  }
  if (error.code === 'P0001') {
    return error.message;
  }

  return fallback;
}
