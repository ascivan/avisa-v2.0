/**
 * Validación local de la configuración de extracción.
 *
 * Replica las reglas de `lib/extraccion/config.ts` para que el modal muestre
 * los mismos límites que acepta el backend y no deje pasar valores que la API
 * rechazaría con 422.
 */

export const LIMITES_CONFIG = {
  baseUrl: 512,
  session: 64,
  apiKey: 512,
  clientId: 256,
  clientSecret: 512,
  refreshToken: 2048,
  userId: 320,
} as const;

/** Devuelve el mensaje de error o `null` si la URL es válida (vacío = omitir). */
export function validarBaseUrl(valor: string): string | null {
  const texto = valor.trim();
  if (!texto) return null;
  if (texto.length > LIMITES_CONFIG.baseUrl) {
    return `La URL no puede superar ${LIMITES_CONFIG.baseUrl} caracteres.`;
  }
  if (/\s/.test(texto)) return 'La URL no puede contener espacios.';
  if (texto.includes('?') || texto.includes('#')) {
    return 'La URL no puede incluir query ni fragmento.';
  }

  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return 'Escriba una URL válida (http:// o https://).';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'La URL debe empezar por http:// o https://.';
  }
  if (!url.hostname) return 'La URL debe incluir un host.';
  if (url.username || url.password) {
    return 'La URL no puede incluir usuario ni contraseña.';
  }
  if (url.search || url.hash) {
    return 'La URL no puede incluir query ni fragmento.';
  }
  return null;
}

/** Devuelve el mensaje de error o `null` si la sesión es válida (vacío = omitir). */
export function validarSession(valor: string): string | null {
  const texto = valor.trim();
  if (!texto) return null;
  if (texto.length > LIMITES_CONFIG.session) {
    return `La sesión no puede superar ${LIMITES_CONFIG.session} caracteres.`;
  }
  if (!/^[A-Za-z0-9_-]+$/.test(texto)) {
    return 'La sesión sólo admite letras, números, guion y guion bajo.';
  }
  return null;
}

/** Devuelve el mensaje de error o `null` si el userId es válido (vacío = omitir). */
export function validarUserId(valor: string): string | null {
  const texto = valor.trim();
  if (!texto) return null;
  if (texto.length > LIMITES_CONFIG.userId) {
    return `El userId no puede superar ${LIMITES_CONFIG.userId} caracteres.`;
  }
  if (texto === 'me') return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)) {
    return 'El userId debe ser «me» o un correo electrónico válido.';
  }
  return null;
}
