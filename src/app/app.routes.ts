import { Routes } from '@angular/router';
import {
  codigosGuard,
  mfaGuard,
  rolGuard,
  sesionGuard,
  soloConPasswordTemporalGuard,
  soloVisitanteGuard,
} from './core/auth/auth.guards';

const GESTORES = ['DOCTOR', 'ASISTENTE_ENCARGADA'] as const;

export const routes: Routes = [
  // Pantallas de acceso (sin menú).
  {
    path: 'iniciar-sesion',
    canActivate: [soloVisitanteGuard],
    title: 'Iniciar sesión · DentApp',
    loadComponent: () => import('./features/acceso/login').then((m) => m.Login),
  },
  {
    path: 'mfa/configurar',
    canActivate: [mfaGuard('CONFIGURAR')],
    title: 'Activar verificación en dos pasos · DentApp',
    loadComponent: () => import('./features/acceso/mfa-configurar').then((m) => m.MfaConfigurar),
  },
  {
    path: 'mfa/codigos-recuperacion',
    canActivate: [codigosGuard],
    title: 'Códigos de recuperación · DentApp',
    loadComponent: () => import('./features/acceso/codigos-recuperacion').then((m) => m.CodigosRecuperacion),
  },
  {
    path: 'mfa/verificar',
    canActivate: [mfaGuard('VERIFICAR')],
    title: 'Verificar en dos pasos · DentApp',
    loadComponent: () => import('./features/acceso/mfa-verificar').then((m) => m.MfaVerificar),
  },
  {
    path: 'cambiar-password-temporal',
    canActivate: [sesionGuard, soloConPasswordTemporalGuard],
    data: { obligatorio: true },
    title: 'Crea tu contraseña · DentApp',
    loadComponent: () => import('./features/acceso/cambio-password').then((m) => m.CambioPassword),
  },
  {
    path: 'sin-conexion',
    title: 'Sin conexión · DentApp',
    loadComponent: () => import('./features/sistema/sin-conexion').then((m) => m.SinConexion),
  },

  // Área protegida: exige sesión; los pasos obligatorios (códigos, contraseña temporal) tienen prioridad.
  {
    path: '',
    canActivate: [sesionGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Inicio · DentApp',
        loadComponent: () => import('./features/inicio/inicio').then((m) => m.Inicio),
      },
      {
        path: 'cuenta',
        loadComponent: () => import('./features/cuenta/cuenta').then((m) => m.Cuenta),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'datos' },
          { path: 'datos', title: 'Mis datos · DentApp', loadComponent: () => import('./features/cuenta/mis-datos').then((m) => m.MisDatos) },
          { path: 'password', title: 'Cambiar contraseña · DentApp', loadComponent: () => import('./features/acceso/cambio-password').then((m) => m.CambioPassword) },
          { path: 'sesiones', title: 'Mis sesiones · DentApp', loadComponent: () => import('./features/cuenta/mis-sesiones').then((m) => m.MisSesiones) },
        ],
      },
      {
        path: 'administracion',
        canActivate: [rolGuard(...GESTORES)],
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'usuarios' },
          { path: 'usuarios', title: 'Usuarios · DentApp', loadComponent: () => import('./features/administracion/usuarios-lista').then((m) => m.UsuariosLista) },
          { path: 'usuarios/nuevo', title: 'Nuevo usuario · DentApp', loadComponent: () => import('./features/administracion/usuario-form').then((m) => m.UsuarioForm) },
          { path: 'usuarios/:id/editar', title: 'Editar usuario · DentApp', loadComponent: () => import('./features/administracion/usuario-form').then((m) => m.UsuarioForm) },
          {
            path: 'bitacora',
            canActivate: [rolGuard('DOCTOR')],
            title: 'Bitácora de accesos · DentApp',
            loadComponent: () => import('./features/administracion/bitacora').then((m) => m.Bitacora),
          },
        ],
      },
      { path: 'sin-acceso', title: 'Sin acceso · DentApp', loadComponent: () => import('./features/sistema/sin-acceso').then((m) => m.SinAcceso) },
    ],
  },
  { path: '**', redirectTo: '' },
];
