import { enlacePortalAdmin, enlacesMenu } from './navegacion';

describe('enlacePortalAdmin', () => {
  it.each(['DOCTOR', 'ASISTENTE_ENCARGADA', 'ASISTENTE'] as const)('%s ve la entrada «Portal»', (rol) => {
    expect(enlacePortalAdmin(rol)).toEqual([{ ruta: '/portal-admin', texto: 'Portal', exacto: false }]);
  });

  it('sin rol no hay entrada y la lista original del menú no cambia', () => {
    expect(enlacePortalAdmin(undefined)).toEqual([]);
    expect(enlacesMenu('ASISTENTE').map((e) => e.ruta)).toEqual(['/', '/pacientes']);
  });
});
