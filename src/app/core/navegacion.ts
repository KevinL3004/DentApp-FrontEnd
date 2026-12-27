import { Rol } from './auth/auth.models';

export interface EnlaceMenu {
  ruta: string;
  texto: string;
  exacto: boolean;
}

/** Enlaces del menú por rol. Ocultar es comodidad: el API y los guards de ruta revalidan. */
export function enlacesMenu(rol: Rol | undefined): EnlaceMenu[] {
  const lista: EnlaceMenu[] = [{ ruta: '/', texto: 'Inicio', exacto: true }];
  if (rol) lista.push({ ruta: '/pacientes', texto: 'Pacientes', exacto: false });
  if (rol === 'DOCTOR' || rol === 'ASISTENTE_ENCARGADA') {
    lista.push({ ruta: '/administracion/usuarios', texto: 'Usuarios', exacto: false });
    lista.push({ ruta: '/administracion/agenda', texto: 'Agenda', exacto: false });
    lista.push({ ruta: '/administracion/tratamientos', texto: 'Tratamientos', exacto: false });
  }
  if (rol === 'DOCTOR') lista.push({ ruta: '/administracion/bitacora', texto: 'Bitácora', exacto: false });
  return lista;
}

/**
 * Entrada «Portal» del menú: administración del portal de pacientes. La ven los tres roles (la ASISTENTE solo lee solicitudes y valida
 * comprobantes; configuración y borrado quedan tras `rolGuard`). Va aparte de `enlacesMenu` para no alterar esa lista.
 */
export function enlacePortalAdmin(rol: Rol | undefined): EnlaceMenu[] {
  return rol ? [{ ruta: '/portal-admin', texto: 'Portal', exacto: false }] : [];
}
