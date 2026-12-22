import { leerResultado } from './google-resultado';

describe('regreso de Google (?resultado=)', () => {
  it('ok es un aviso de éxito (status); cancelado, informativo', () => {
    expect(leerResultado('ok', null)).toMatchObject({ kind: 'success', rol: 'status' });
    expect(leerResultado('ok', null)?.texto).toContain('elige de qué calendarios importar');
    expect(leerResultado('cancelado', null)).toMatchObject({ kind: 'info', rol: 'status' });
  });

  it('permisos_insuficientes y error son alertas', () => {
    expect(leerResultado('permisos_insuficientes', null)).toMatchObject({ kind: 'warning', rol: 'alert' });
    expect(leerResultado('error', null)).toMatchObject({ kind: 'error', rol: 'alert' });
  });

  it('error con un motivo de la lista cerrada muestra su texto; uno desconocido, el genérico', () => {
    const conocido = leerResultado('error', 'ESTADO_INVALIDO')!.texto;
    const generico = leerResultado('error', 'ALGO_RARO')!.texto;
    expect(conocido).toContain('caducó');
    expect(generico).toContain('No pudimos conectar con Google');
    expect(leerResultado('error', undefined)!.texto).toBe(generico);
  });

  it('ignora cualquier resultado fuera de la lista y nunca refleja el texto recibido', () => {
    expect(leerResultado('<script>', null)).toBeNull();
    expect(leerResultado(undefined, null)).toBeNull();
    expect(leerResultado('ok&token=abc', null)).toBeNull();
    expect(leerResultado('error', '<b>hola</b>')!.texto).not.toContain('<b>');
  });
});
