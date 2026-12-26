/**
 * Versiones vigentes de los términos y del aviso de privacidad que el API exige en el registro (`PORTAL_TERMINOS_VERSION` y
 * `PORTAL_PRIVACIDAD_VERSION`, ambas «1» por defecto en el backend). El contrato no ofrece un endpoint para leerlas:
 * si el servidor las sube, el registro responde 422 `TERMINOS_DESACTUALIZADOS` hasta que se actualicen aquí (hueco reportado).
 */
export const TERMINOS_VERSION = '1';
export const PRIVACIDAD_VERSION = '1';

export const SLUG_VALIDO = /^[a-z0-9-]{1,40}$/;
