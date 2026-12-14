import { enlacesMenu } from './navegacion';

describe('menú por rol', () => {
  const rutas = (rol?: Parameters<typeof enlacesMenu>[0]) => enlacesMenu(rol).map((e) => e.ruta);

  it('DOCTOR ve Usuarios, Agenda y Bitácora', () => {
    expect(rutas('DOCTOR')).toEqual(['/', '/administracion/usuarios', '/administracion/agenda', '/administracion/bitacora']);
  });
  it('la encargada ve Usuarios y Agenda, sin Bitácora', () => {
    expect(rutas('ASISTENTE_ENCARGADA')).toEqual(['/', '/administracion/usuarios', '/administracion/agenda']);
  });
  it('asistente y sin rol no ven Agenda', () => {
    for (const rol of ['ASISTENTE', undefined] as const) expect(rutas(rol)).toEqual(['/']);
  });
  it('Agenda no es exacta: sigue activa en sus pestañas', () => {
    expect(enlacesMenu('DOCTOR').find((e) => e.texto === 'Agenda')?.exacto).toBe(false);
  });
});
