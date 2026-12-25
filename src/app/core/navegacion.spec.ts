import { enlacesMenu } from './navegacion';

describe('menú por rol', () => {
  const rutas = (rol?: Parameters<typeof enlacesMenu>[0]) => enlacesMenu(rol).map((e) => e.ruta);

  it('DOCTOR ve Usuarios, Agenda, Tratamientos y Bitácora', () => {
    expect(rutas('DOCTOR')).toEqual(['/', '/pacientes', '/administracion/usuarios', '/administracion/agenda', '/administracion/tratamientos', '/administracion/bitacora']);
  });
  it('la encargada ve Usuarios, Agenda y Tratamientos, sin Bitácora', () => {
    expect(rutas('ASISTENTE_ENCARGADA')).toEqual(['/', '/pacientes', '/administracion/usuarios', '/administracion/agenda', '/administracion/tratamientos']);
  });
  it('asistente ve Pacientes pero no Agenda; sin rol solo Inicio', () => {
    expect(rutas('ASISTENTE')).toEqual(['/', '/pacientes']);
    expect(rutas(undefined)).toEqual(['/']);
  });
  it('Agenda no es exacta: sigue activa en sus pestañas', () => {
    expect(enlacesMenu('DOCTOR').find((e) => e.texto === 'Agenda')?.exacto).toBe(false);
  });
});
