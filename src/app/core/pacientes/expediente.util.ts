import { Rol } from '../auth/auth.models';
import { formatoQuetzales } from '../../shared/util/moneda';

/**
 * Qué puede usar cada rol en el expediente (comodidad de interfaz: el API siempre revalida y el 403 es respaldo).
 * DOCTOR escribe historia y notas; DOCTOR y ENCARGADA ven el DPI completo; todos editan el perfil.
 */
export interface PermisosExpediente {
  verDpiCompleto: boolean;
  editarPerfil: boolean;
  editarHistoria: boolean;
  verVersiones: boolean;
  escribirNotas: boolean;
}

export function permisosExpediente(rol: Rol | undefined): PermisosExpediente {
  const personal = rol === 'DOCTOR' || rol === 'ASISTENTE_ENCARGADA' || rol === 'ASISTENTE';
  return {
    verDpiCompleto: rol === 'DOCTOR' || rol === 'ASISTENTE_ENCARGADA',
    editarPerfil: personal,
    editarHistoria: rol === 'DOCTOR',
    verVersiones: rol === 'DOCTOR',
    escribirNotas: rol === 'DOCTOR',
  };
}

// ---------- DPI ----------

/** Quita espacios y guiones (se teclea «2345 67890 0101»; el API recibe 13 dígitos sin separadores). */
export const normalizarDpi = (v: string): string => v.replace(/[\s-]/g, '');
export const dpiValido = (v: string): boolean => /^\d{13}$/.test(normalizarDpi(v));

/** Agrupa un DPI completo («2345 67890 0101»). Un DPI enmascarado (con •) se muestra exactamente como llegó. */
export function mostrarDpi(dpi: string | null): string {
  if (!dpi) return '';
  return /^\d{13}$/.test(dpi) ? `${dpi.slice(0, 4)} ${dpi.slice(4, 9)} ${dpi.slice(9)}` : dpi;
}

/** Texto para lectores de pantalla: el enmascarado se lee «terminado en 1234». */
export function dpiAccesible(dpi: string | null): string {
  if (!dpi) return '';
  return /^\d{13}$/.test(dpi) ? `DPI ${mostrarDpi(dpi)}` : `DPI terminado en ${dpi.slice(-4)}`;
}

// ---------- Teléfono ----------

/** «+50255551234» → «5555 1234». */
export function celularLegible(tel: string): string {
  const d = tel.replace(/^\+502/, '').replace(/\D/g, '');
  return d.length === 8 ? `${d.slice(0, 4)} ${d.slice(4)}` : tel;
}

/** 8 dígitos escritos (con espacios o guion) → `+502########`; `null` si no son 8 dígitos. */
export function celularParaApi(v: string): string | null {
  const d = v.replace(/[\s-]/g, '').replace(/^\+502/, '');
  return /^\d{8}$/.test(d) ? `+502${d}` : null;
}

export const celular8 = (tel: string): string => tel.replace(/^\+502/, '');

// ---------- Saldo ----------

/** Saldo del API («450.00», «-20.00», «0.00») → «Debe Q 450.00» / «A favor Q 20.00» / «Sin saldo». Sin flotantes. */
export function textoSaldo(saldo: string): string {
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(saldo.trim());
  if (!m) return 'Saldo no disponible';
  const centavos = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0') || '0');
  if (centavos === 0) return 'Sin saldo';
  return `${m[1] ? 'A favor' : 'Debe'} ${formatoQuetzales(centavos)}`;
}

// ---------- Piezas FDI ----------

const FDI = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 51, 52, 53, 54, 55, 61, 62, 63, 64,
  65, 71, 72, 73, 74, 75, 81, 82, 83, 84, 85,
]);
export const piezaFdiValida = (n: number): boolean => FDI.has(n);

/** «16, 26 48» → [16, 26, 48] sin repetidas y ordenadas; `null` si alguna no es FDI o hay más de 32. */
export function parsearPiezas(texto: string): number[] | null {
  const partes = texto.split(/[\s,;]+/).filter(Boolean);
  const nums = partes.map((p) => (/^\d{2}$/.test(p) ? Number(p) : NaN));
  const unicas = [...new Set(nums)].sort((a, b) => a - b);
  if (unicas.length > 32 || !unicas.every(piezaFdiValida)) return null;
  return unicas;
}

// ---------- Texto ----------

/** Iniciales para el avatar cuando no hay foto. */
export function iniciales(nombres: string, apellidos: string): string {
  return `${nombres.trim()[0] ?? ''}${apellidos.trim()[0] ?? ''}`.toUpperCase();
}
