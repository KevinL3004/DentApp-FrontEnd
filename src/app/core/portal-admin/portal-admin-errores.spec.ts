import { errorHttp } from '../../../testing/expediente';
import { esConflictoVersionAdmin, esResueltoPorOtro, esperaAdmin429, mensajeAdmin } from './portal-admin-errores';

describe('mensajeAdmin', () => {
  const casos: [string, number, string | undefined, string][] = [
    ['403 de una pantalla', 403, 'ACCESO_DENEGADO', 'No tienes acceso a esta sección.'],
    ['404', 404, 'NO_ENCONTRADO', 'No encontramos esta información. Puede que ya no esté disponible.'],
    ['404 sin código', 404, undefined, 'No encontramos esta información. Puede que ya no esté disponible.'],
    ['422 identidad', 422, 'IDENTIDAD_NO_COINCIDE', 'El DPI o la fecha de nacimiento no coinciden con la ficha. No se puede enlazar.'],
    ['409 resuelta', 409, 'SOLICITUD_RESUELTA', 'Otra persona ya resolvió esta solicitud.'],
    ['409 ya enlazado', 409, 'PACIENTE_YA_ENLAZADO', 'Ese paciente ya tiene una cuenta enlazada.'],
    ['422 tutor', 422, 'TUTOR_NO_REGISTRADO', 'El tutor no figura en el perfil del menor. Regístralo en la ficha primero.'],
    ['422 cuenta', 422, 'CUENTA_NO_DISPONIBLE', 'No se pudo crear la cuenta con esos datos. Revisa celular y correo.'],
    ['409 referencia', 409, 'REFERENCIA_DUPLICADA', 'Ya existe un pago con esa referencia.'],
    ['409 cargo', 409, 'CARGO_NO_EDITABLE', 'El cobro de la reserva ya no admite pagos. Revisa el estado de cuenta.'],
    ['422 saldo', 422, 'MONTO_EXCEDE_SALDO', 'El monto es mayor que lo pendiente de la reserva.'],
    ['409 versión', 409, 'VERSION_DESACTUALIZADA', 'Otra persona modificó esto mientras lo veías. Recarga para ver los cambios.'],
    ['409 contraseña pendiente', 409, 'CAMBIO_PASSWORD_PENDIENTE', 'La persona aún no cambia su contraseña temporal. Espera a que lo haga.'],
    ['409 enlace en uso', 409, 'SLUG_EN_USO', 'Ese enlace ya lo usa otra clínica. Elige otro.'],
    ['409 identificador', 409, 'IDENTIFICADOR_NO_DISPONIBLE', 'Ese celular o correo no está disponible.'],
    ['503 archivo (el código manda sobre el 5xx)', 503, 'ARCHIVO_NO_DISPONIBLE', 'La imagen no está disponible por ahora.'],
    ['400 validación', 400, 'VALIDACION', 'Revisa los campos marcados.'],
    ['422 genérico', 422, 'OTRO_NO_LISTADO', 'Revisa los campos marcados.'],
    ['500', 500, undefined, 'No se pudo cargar. Inténtalo de nuevo.'],
    ['429', 429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos. Espera un momento e inténtalo otra vez.'],
  ];
  it.each(casos)('%s', (_n, status, codigo, texto) => {
    expect(mensajeAdmin(errorHttp(status, codigo))).toBe(texto);
  });

  it('las acciones tienen su propio 403 y 5xx; el 429 de acceso es el del límite por hora', () => {
    expect(mensajeAdmin(errorHttp(403, 'ACCESO_DENEGADO'), { accion: true })).toContain('Solo el doctor o la encargada');
    expect(mensajeAdmin(errorHttp(500), { accion: true })).toBe('No se pudo completar. Inténtalo de nuevo.');
    expect(mensajeAdmin(errorHttp(429), { limiteAcceso: true })).toBe('Llegaste al límite de acciones de acceso por hora. Se avisó al doctor.');
  });

  it('sin red', () => {
    expect(mensajeAdmin(errorHttp(0))).toBe('Necesitas conexión a internet para ver esto.');
  });

  it('nunca muestra el mensaje crudo del servidor', () => {
    expect(mensajeAdmin({ status: 500, error: { mensaje: 'detalle interno' } })).not.toContain('detalle interno');
  });

  it('esperaAdmin429: 30 s si el API no manda Retry-After; null si no es 429', () => {
    expect(esperaAdmin429(errorHttp(429))).toBe(30);
    expect(esperaAdmin429(errorHttp(500))).toBeNull();
  });

  it('clasifica los conflictos que obligan a recargar la bandeja', () => {
    expect(esConflictoVersionAdmin(errorHttp(409, 'VERSION_DESACTUALIZADA'))).toBe(true);
    expect(esResueltoPorOtro(errorHttp(409, 'SOLICITUD_RESUELTA'))).toBe(true);
    expect(esResueltoPorOtro(errorHttp(409, 'REFERENCIA_DUPLICADA'))).toBe(false);
  });
});
