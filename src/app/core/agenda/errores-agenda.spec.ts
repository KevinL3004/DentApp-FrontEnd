import { HttpErrorResponse } from '@angular/common/http';
import { esConflictoVersion, mensajeErrorAgenda } from './errores-agenda';

const http = (status: number, codigo?: string, mensaje = 'texto interno del servidor') =>
  new HttpErrorResponse({ status, error: codigo ? { codigo, mensaje } : { mensaje } });

describe('errores de la agenda (spec §12)', () => {
  it('traduce los códigos de configuración y nunca muestra el mensaje del servidor', () => {
    expect(mensajeErrorAgenda(http(422, 'HORARIO_INVALIDO'))).toBe('El horario no es válido. Revisa las horas de apertura, cierre y pausa.');
    expect(mensajeErrorAgenda(http(422, 'MONTO_INVALIDO'))).toBe('Revisa el monto: usa números con hasta 2 decimales, por ejemplo 200.00.');
    expect(mensajeErrorAgenda(http(422, 'OTRO_NO_DESACTIVABLE'))).toBe('«Otro» no se puede desactivar. Siempre debe estar disponible.');
    expect(mensajeErrorAgenda(http(422, 'DOCTOR_NO_VALIDO'))).toBe('Ese doctor ya no está disponible. Elige otro.');
    expect(mensajeErrorAgenda(http(422, 'BLOQUEO_PASADO'))).toBe('No se puede bloquear un horario que ya pasó.');
    expect(mensajeErrorAgenda(http(403, 'ACCION_NO_PERMITIDA'))).toBe('Solo el doctor o la encargada pueden hacer esto.');
    expect(mensajeErrorAgenda(http(409, 'VERSION_DESACTUALIZADA'))).toContain('Otra persona cambió esto mientras lo editabas');
    for (const c of ['HORARIO_INVALIDO', 'NOMBRE_DUPLICADO', 'VERSION_DESACTUALIZADA']) {
      expect(mensajeErrorAgenda(http(409, c))).not.toContain('servidor');
    }
  });

  it('NOMBRE_DUPLICADO y 404 usan el texto de cada pantalla', () => {
    expect(mensajeErrorAgenda(http(409, 'NOMBRE_DUPLICADO'), { duplicado: 'Ya existe un sillón con ese nombre. Usa otro nombre.' })).toBe(
      'Ya existe un sillón con ese nombre. Usa otro nombre.',
    );
    expect(mensajeErrorAgenda(http(409, 'NOMBRE_DUPLICADO'))).toBe('Ya existe una opción con ese nombre.');
    expect(mensajeErrorAgenda(http(404, 'NO_ENCONTRADO'), { noEncontrado: 'Ese bloqueo ya no existe.' })).toBe('Ese bloqueo ya no existe.');
    expect(mensajeErrorAgenda(http(404, 'NO_ENCONTRADO'))).toBe('No encontramos lo que buscabas.');
  });

  it('red, 5xx, 429 y acceso denegado caen en el catálogo general', () => {
    expect(mensajeErrorAgenda(http(0))).toContain('No hay conexión con el servidor');
    expect(mensajeErrorAgenda(http(500))).toContain('de nuestro lado');
    expect(mensajeErrorAgenda(http(403, 'ACCESO_DENEGADO'))).toBe('No tienes permiso para esta acción.');
  });

  it('detecta solo el conflicto de versión', () => {
    expect(esConflictoVersion(http(409, 'VERSION_DESACTUALIZADA'))).toBe(true);
    expect(esConflictoVersion(http(409, 'BLOQUEO_CON_CITAS'))).toBe(false);
    expect(esConflictoVersion(http(422, 'VERSION_DESACTUALIZADA'))).toBe(false);
  });

  it('FECHA_FUERA_DE_RANGO y RANGO_INVALIDO tienen texto propio', () => {
    expect(mensajeErrorAgenda(http(422, 'FECHA_FUERA_DE_RANGO'))).toContain('más de 2 años');
    expect(mensajeErrorAgenda(http(422, 'RANGO_INVALIDO'))).toBe('Revisa las fechas: el rango no es válido.');
  });

  it('ERROR_INTERNO (500) muestra el texto genérico y nunca el mensaje del servidor', () => {
    const t = mensajeErrorAgenda(new HttpErrorResponse({ status: 500, error: { statusCode: 500, codigo: 'ERROR_INTERNO', mensaje: 'Error interno' } }));
    expect(t).toBe('Algo salió mal de nuestro lado. Inténtalo de nuevo en unos minutos.');
    expect(t).not.toContain('Error interno');
  });

  it('GOOGLE_IMPORTACION_EN_CURSO tiene texto propio', () => {
    expect(mensajeErrorAgenda(http(409, 'GOOGLE_IMPORTACION_EN_CURSO'))).toBe('La importación está en curso; espera a que termine o desconecta.');
  });
});
