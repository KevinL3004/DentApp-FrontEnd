import { leerError } from '../http/api-error';
import { ESPERA_429_S, TEXTO_429, TEXTO_SIN_RED } from '../portal/portal-errores';

/**
 * Mapa único código del API → texto de la administración del portal (`docs/design/portal.md` §0). Siempre por código: el
 * `mensaje` crudo del servidor nunca se muestra.
 */
const POR_CODIGO: Record<string, string> = {
  NO_ENCONTRADO: 'No encontramos esta información. Puede que ya no esté disponible.',
  IDENTIDAD_NO_COINCIDE: 'El DPI o la fecha de nacimiento no coinciden con la ficha. No se puede enlazar.',
  SOLICITUD_RESUELTA: 'Otra persona ya resolvió esta solicitud.',
  PACIENTE_YA_ENLAZADO: 'Ese paciente ya tiene una cuenta enlazada.',
  TUTOR_NO_REGISTRADO: 'El tutor no figura en el perfil del menor. Regístralo en la ficha primero.',
  CUENTA_NO_DISPONIBLE: 'No se pudo crear la cuenta con esos datos. Revisa celular y correo.',
  REFERENCIA_DUPLICADA: 'Ya existe un pago con esa referencia.',
  CARGO_NO_EDITABLE: 'El cobro de la reserva ya no admite pagos. Revisa el estado de cuenta.',
  MONTO_EXCEDE_SALDO: 'El monto es mayor que lo pendiente de la reserva.',
  VERSION_DESACTUALIZADA: 'Otra persona modificó esto mientras lo veías. Recarga para ver los cambios.',
  CAMBIO_PASSWORD_PENDIENTE: 'La persona aún no cambia su contraseña temporal. Espera a que lo haga.',
  SLUG_EN_USO: 'Ese enlace ya lo usa otra clínica. Elige otro.',
  IDENTIFICADOR_NO_DISPONIBLE: 'Ese celular o correo no está disponible.',
  ARCHIVO_NO_DISPONIBLE: 'La imagen no está disponible por ahora.',
  // Códigos que el servicio devuelve y la especificación no lista: texto propio, sin revelar datos.
  DPI_DUPLICADO: 'Ya existe un paciente con ese DPI. Enlaza la solicitud con esa ficha.',
  MENOR_DE_EDAD: 'Quien pide acceso para sí mismo debe ser mayor de edad.',
  ORIGEN_INVALIDO: 'Elige un origen válido para la ficha nueva.',
  TELEFONO_INVALIDO: 'Escribe un celular de 8 dígitos para la ficha nueva.',
  TRANSICION_INVALIDA: 'El comprobante ya fue revisado o la cita ya no lo admite.',
  COMPROBANTE_PENDIENTE: 'Primero valida o rechaza el comprobante pendiente.',
  ENLACE_NO_REACTIVABLE: 'Ese acceso no está suspendido, no hay nada que reactivar.',
  MONTO_INVALIDO: 'El monto no es válido. Revísalo: no puede ser negativo ni pasar de Q 20,000.00.',
  VALIDACION: 'Revisa los campos marcados.',
};

export const TEXTO_VALIDACION_ADMIN = POR_CODIGO['VALIDACION'];
export const TEXTO_5XX_CARGA = 'No se pudo cargar. Inténtalo de nuevo.';
export const TEXTO_5XX_ACCION = 'No se pudo completar. Inténtalo de nuevo.';
export const TEXTO_403_CARGA = 'No tienes acceso a esta sección.';
export const TEXTO_403_ACCION = 'Tu rol no permite esta acción. Solo el doctor o la encargada pueden hacerla.';
/** Límite de 5 acciones de acceso por hora y persona (aprobar, reactivar, contraseña temporal). */
export const TEXTO_429_ACCESOS = 'Llegaste al límite de acciones de acceso por hora. Se avisó al doctor.';

export interface OpcionesMensaje {
  /** `true` en las acciones (aprobar, validar, guardar…); `false` al cargar una pantalla. */
  accion?: boolean;
  /** 429 de las acciones de acceso (5/h): usa el texto del límite por hora. */
  limiteAcceso?: boolean;
  /** Sobrescribe códigos concretos para una pantalla. */
  extra?: Record<string, string>;
}

/** Texto de interfaz para un error de la administración del portal. */
export function mensajeAdmin(e: unknown, op: OpcionesMensaje = {}): string {
  const err = leerError(e);
  if (err.red) return TEXTO_SIN_RED;
  if (err.status === 429) return op.limiteAcceso ? TEXTO_429_ACCESOS : TEXTO_429;
  if (err.codigo && op.extra?.[err.codigo]) return op.extra[err.codigo];
  if (err.codigo && POR_CODIGO[err.codigo]) return POR_CODIGO[err.codigo];
  if (err.status === 403) return op.accion ? TEXTO_403_ACCION : TEXTO_403_CARGA;
  if (err.status === 404) return POR_CODIGO['NO_ENCONTRADO'];
  if (err.status === 400 || err.status === 422) return TEXTO_VALIDACION_ADMIN;
  if (err.status >= 500) return op.accion ? TEXTO_5XX_ACCION : TEXTO_5XX_CARGA;
  return 'Algo salió mal. Inténtalo de nuevo.';
}

/** Segundos de espera del botón tras un 429: `Retry-After` o 30 s. `null` si el error no es un 429. */
export function esperaAdmin429(e: unknown): number | null {
  const err = leerError(e);
  return err.status === 429 ? (err.reintentarEnS ?? ESPERA_429_S) : null;
}

export const esConflictoVersionAdmin = (e: unknown): boolean => {
  const r = leerError(e);
  return r.status === 409 && r.codigo === 'VERSION_DESACTUALIZADA';
};
export const esNoEncontradoAdmin = (e: unknown): boolean => leerError(e).status === 404;
/** Otra persona ya resolvió la solicitud o el comprobante: la bandeja ya no coincide con el servidor. */
export const esResueltoPorOtro = (e: unknown): boolean => {
  const r = leerError(e);
  return r.status === 409 && (r.codigo === 'SOLICITUD_RESUELTA' || r.codigo === 'VERSION_DESACTUALIZADA' || r.codigo === 'TRANSICION_INVALIDA');
};
