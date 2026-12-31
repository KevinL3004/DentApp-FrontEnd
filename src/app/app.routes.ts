import { Routes } from '@angular/router';
import {
  codigosGuard,
  mfaGuard,
  rolGuard,
  sesionGuard,
  soloConPasswordTemporalGuard,
  soloVisitanteGuard,
} from './core/auth/auth.guards';
import { portalContextoGuard, portalSesionGuard, portalSoloTemporalGuard, portalVisitanteGuard } from './core/portal/portal.guards';
import { sinGuardarGuard } from './features/administracion/agenda/sin-guardar.guard';

const GESTORES = ['DOCTOR', 'ASISTENTE_ENCARGADA'] as const;

export const routes: Routes = [
  // Pantallas de acceso (sin menú).
  {
    path: 'iniciar-sesion',
    canActivate: [soloVisitanteGuard],
    title: 'Iniciar sesión · DentApp',
    loadComponent: () => import('./features/acceso/login').then((m) => m.Login),
  },
  // Recuperación de contraseña del personal: públicas y sin guardas (el enlace del correo debe abrir aunque haya otra sesión).
  {
    path: 'recuperar-password',
    title: 'Recuperar contraseña · DentApp',
    loadComponent: () => import('./features/acceso/recuperar-password').then((m) => m.RecuperarPassword),
  },
  {
    path: 'restablecer-password',
    title: 'Crear contraseña nueva · DentApp',
    loadComponent: () => import('./features/acceso/restablecer-password').then((m) => m.RestablecerPassword),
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

  // Textos legales públicos (sin sesión ni guardas): los enlaza el registro del portal, el pie del portal y el login.
  {
    path: 'legal/privacidad',
    data: { documento: 'privacidad' },
    title: 'Aviso de privacidad · DentApp',
    loadComponent: () => import('./features/legal/pagina-legal').then((m) => m.PaginaLegal),
  },
  {
    path: 'legal/terminos',
    data: { documento: 'terminos' },
    title: 'Términos de uso · DentApp',
    loadComponent: () => import('./features/legal/pagina-legal').then((m) => m.PaginaLegal),
  },

  {
    path: 'legal/eliminar-cuenta',
    title: 'Eliminar mi cuenta · DentApp',
    loadComponent: () => import('./features/legal/eliminar-cuenta').then((m) => m.EliminarCuentaLegal),
  },

  // Portal del paciente: sesión propia (no comparte nada con la del personal). Los títulos nunca llevan datos del paciente.
  {
    path: 'p',
    loadComponent: () => import('./features/portal/portal-layout').then((m) => m.PortalLayout),
    children: [
      { path: ':slug', pathMatch: 'full', title: 'Tu clínica · DentApp', loadComponent: () => import('./features/portal/portal-clinica').then((m) => m.PortalClinica) },
      { path: ':slug/registro', title: 'Crear cuenta · DentApp', loadComponent: () => import('./features/portal/portal-registro').then((m) => m.PortalRegistro) },
    ],
  },
  {
    path: 'portal',
    loadComponent: () => import('./features/portal/portal-layout').then((m) => m.PortalLayout),
    children: [
      { path: 'entrar', canActivate: [portalVisitanteGuard], title: 'Entrar · DentApp', loadComponent: () => import('./features/portal/portal-entrar').then((m) => m.PortalEntrar) },
      { path: 'solicitar-borrado', title: 'Eliminar mi cuenta · DentApp', loadComponent: () => import('./features/portal/portal-borrado').then((m) => m.PortalSolicitarBorrado) },
      { path: 'eliminar-cuenta', title: 'Eliminar mi cuenta · DentApp', loadComponent: () => import('./features/portal/portal-borrado').then((m) => m.PortalEliminarCuenta) },
      { path: 'cuenta-eliminada', title: 'Cuenta eliminada · DentApp', loadComponent: () => import('./features/portal/portal-borrado').then((m) => m.PortalCuentaEliminada) },
      { path: 'sin-conexion', title: 'Sin conexión · DentApp', loadComponent: () => import('./features/portal/portal-sin-conexion').then((m) => m.PortalSinConexion) },
      {
        path: 'cambiar-password',
        canActivate: [portalSesionGuard, portalSoloTemporalGuard],
        data: { obligatorio: true },
        title: 'Crea tu contraseña · DentApp',
        loadComponent: () => import('./features/portal/portal-cambiar-password').then((m) => m.PortalCambiarPassword),
      },
      {
        path: '',
        canActivate: [portalSesionGuard],
        children: [
          { path: '', pathMatch: 'full', title: 'Inicio · DentApp', loadComponent: () => import('./features/portal/portal-inicio').then((m) => m.PortalInicio) },
          { path: 'acceso', title: 'Pedir acceso · DentApp', loadComponent: () => import('./features/portal/portal-acceso').then((m) => m.PortalAcceso) },
          { path: 'avisos', title: 'Avisos · DentApp', loadComponent: () => import('./features/portal/portal-avisos').then((m) => m.PortalAvisos) },
          { path: 'mi-cuenta', title: 'Mi cuenta · DentApp', loadComponent: () => import('./features/portal/portal-mi-cuenta').then((m) => m.PortalMiCuenta) },
          {
            path: '',
            canActivate: [portalContextoGuard],
            children: [
              { path: 'citas', title: 'Mis citas · DentApp', loadComponent: () => import('./features/portal/portal-citas').then((m) => m.PortalCitas) },
              { path: 'apartar', title: 'Apartar cita · DentApp', loadComponent: () => import('./features/portal/portal-apartar').then((m) => m.PortalApartar) },
              { path: 'citas/:id/comprobante', title: 'Subir comprobante · DentApp', loadComponent: () => import('./features/portal/portal-comprobante').then((m) => m.PortalComprobante) },
              { path: 'mis-datos', title: 'Mis datos · DentApp', loadComponent: () => import('./features/portal/portal-mi-informacion').then((m) => m.PortalMisDatos) },
              { path: 'historia', title: 'Mi historia · DentApp', loadComponent: () => import('./features/portal/portal-mi-informacion').then((m) => m.PortalHistoria) },
              { path: 'evolucion', title: 'Mi evolución · DentApp', loadComponent: () => import('./features/portal/portal-mi-informacion').then((m) => m.PortalEvolucion) },
              { path: 'plan', title: 'Mi plan · DentApp', loadComponent: () => import('./features/portal/portal-plan').then((m) => m.PortalPlan) },
              { path: 'estado-de-cuenta', title: 'Estado de cuenta · DentApp', loadComponent: () => import('./features/portal/portal-estado-cuenta').then((m) => m.PortalEstadoCuenta) },
            ],
          },
        ],
      },
      { path: '**', redirectTo: '' },
    ],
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
          { path: 'apariencia', title: 'Apariencia · DentApp', loadComponent: () => import('./features/cuenta/apariencia').then((m) => m.Apariencia) },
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
            path: 'agenda',
            loadComponent: () => import('./features/administracion/agenda/agenda-shell').then((m) => m.AgendaShell),
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'horario' },
              { path: 'horario', title: 'Horario de la clínica · DentApp', canDeactivate: [sinGuardarGuard], loadComponent: () => import('./features/administracion/agenda/horario-clinica').then((m) => m.HorarioClinica) },
              { path: 'doctores', title: 'Horario por doctor · DentApp', loadComponent: () => import('./features/administracion/agenda/horario-doctores').then((m) => m.HorarioDoctores), canDeactivate: [sinGuardarGuard] },
              { path: 'bloqueos', title: 'Bloqueos · DentApp', loadComponent: () => import('./features/administracion/agenda/bloqueos').then((m) => m.Bloqueos) },
              { path: 'sillones', title: 'Sillones y consultorios · DentApp', canDeactivate: [sinGuardarGuard], loadComponent: () => import('./features/administracion/agenda/sillones').then((m) => m.Sillones) },
              { path: 'montos', title: 'Montos sugeridos · DentApp', canDeactivate: [sinGuardarGuard], loadComponent: () => import('./features/administracion/agenda/montos').then((m) => m.Montos) },
              { path: 'catalogos', title: 'Catálogos · DentApp', canDeactivate: [sinGuardarGuard], loadComponent: () => import('./features/administracion/agenda/catalogos').then((m) => m.Catalogos) },
              { path: 'google', title: 'Google Calendar · DentApp', loadComponent: () => import('./features/administracion/agenda/google').then((m) => m.Google) },
            ],
          },
          { path: 'tratamientos', title: 'Tratamientos · DentApp', loadComponent: () => import('./features/administracion/tratamientos/tratamientos').then((m) => m.Tratamientos) },
          {
            path: 'bitacora',
            canActivate: [rolGuard('DOCTOR')],
            title: 'Bitácora de accesos · DentApp',
            loadComponent: () => import('./features/administracion/bitacora').then((m) => m.Bitacora),
          },
        ],
      },
      {
        path: 'pacientes',
        children: [
          { path: '', pathMatch: 'full', title: 'Pacientes · DentApp', loadComponent: () => import('./features/pacientes/buscador').then((m) => m.BuscadorPacientes) },
          {
            // Los títulos no llevan el nombre del paciente (privacidad en el historial del navegador).
            path: ':id',
            loadComponent: () => import('./features/pacientes/expediente-shell').then((m) => m.ExpedienteShell),
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'datos' },
              { path: 'datos', title: 'Datos del paciente · DentApp', canDeactivate: [sinGuardarGuard], loadComponent: () => import('./features/pacientes/datos').then((m) => m.DatosPaciente) },
              { path: 'historia', title: 'Historia clínica · DentApp', canDeactivate: [sinGuardarGuard], loadComponent: () => import('./features/pacientes/historia').then((m) => m.HistoriaClinica) },
              { path: 'historia/versiones', title: 'Versiones de la historia · DentApp', canActivate: [rolGuard('DOCTOR')], loadComponent: () => import('./features/pacientes/historia-versiones').then((m) => m.HistoriaVersiones) },
              { path: 'notas', title: 'Notas de evolución · DentApp', loadComponent: () => import('./features/pacientes/notas').then((m) => m.NotasPaciente) },
              { path: 'plan', title: 'Plan de tratamiento · DentApp', loadComponent: () => import('./features/pacientes/plan').then((m) => m.PlanPaciente) },
              { path: 'cuenta', title: 'Estado de cuenta · DentApp', loadComponent: () => import('./features/pacientes/cuenta').then((m) => m.CuentaPaciente) },
              { path: 'citas', title: 'Citas del paciente · DentApp', loadComponent: () => import('./features/pacientes/citas').then((m) => m.CitasPaciente) },
            ],
          },
        ],
      },
      {
        // Administración del portal de pacientes: lectura para todo el personal; configuración y borrado de cuentas solo DOCTOR y ENCARGADA.
        path: 'portal-admin',
        loadComponent: () => import('./features/portal-admin/portal-admin-shell').then((m) => m.PortalAdminShell),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'solicitudes' },
          { path: 'solicitudes', title: 'Solicitudes de cuenta · DentApp', loadComponent: () => import('./features/portal-admin/solicitudes').then((m) => m.PortalSolicitudes) },
          { path: 'solicitudes/:id', title: 'Revisar solicitud · DentApp', loadComponent: () => import('./features/portal-admin/solicitud-revision').then((m) => m.PortalSolicitudRevision) },
          { path: 'comprobantes', title: 'Pagos por validar · DentApp', loadComponent: () => import('./features/portal-admin/comprobantes').then((m) => m.PortalComprobantes) },
          {
            path: 'solicitudes-borrado',
            canActivate: [rolGuard(...GESTORES)],
            title: 'Borrado de cuentas · DentApp',
            loadComponent: () => import('./features/portal-admin/solicitudes-borrado').then((m) => m.PortalSolicitudesBorrado),
          },
          {
            path: 'configuracion',
            canActivate: [rolGuard(...GESTORES)],
            canDeactivate: [sinGuardarGuard],
            title: 'Configuración del portal · DentApp',
            loadComponent: () => import('./features/portal-admin/configuracion').then((m) => m.PortalConfiguracion),
          },
        ],
      },
      { path: 'sin-acceso', title: 'Sin acceso · DentApp', loadComponent: () => import('./features/sistema/sin-acceso').then((m) => m.SinAcceso) },
    ],
  },
  { path: '**', redirectTo: '' },
];
