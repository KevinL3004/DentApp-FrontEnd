import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';
import { leerError, mensajeError } from '../http/api-error';
import {
  ConfiguracionMfa,
  DispositivoConfianza,
  EstadoMfa,
  PasoLogin,
  RespuestaLogin,
  RespuestaSesion,
  SesionDispositivo,
  UsuarioSesion,
} from './auth.models';
import { obtenerDispositivoId } from './dispositivo';
import { rutaInternaSegura } from './ruta-segura';
import { UsuarioDto } from '../usuarios/usuarios.models';

export type EstadoInicio = 'ok' | 'sin-sesion' | 'error';
export type ResultadoRenovacion = 'ok' | 'invalida' | 'error';

export const AVISO_EXPIRADA = 'Tu sesión terminó por inactividad o por tiempo. Inicia sesión de nuevo.';
const AVISO_OTRA_PESTANA = 'Cerraste sesión en otra pestaña.';
const AVISO_SALIDA_FALLIDA = 'No se pudo cerrar la sesión en el servidor; vuelve a intentarlo o cierra el navegador.';

type Mensaje =
  | { tipo: 'sesion'; accessToken: string; usuario: UsuarioSesion }
  | { tipo: 'salida'; motivo: 'logout' | 'expirada' }
  | { tipo: 'actividad' };

/**
 * Estado de autenticación de la web. El access token vive solo en memoria (signal);
 * el refresh token va en cookie HttpOnly gestionada por el servidor. Nunca se escribe nada
 * sensible en consola ni en almacenamiento.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(null);
  private readonly _usuario = signal<UsuarioSesion | null>(null);
  private readonly _mfa = signal<EstadoMfa | null>(null);
  private readonly _codigos = signal<{ codigos: string[]; correo: string } | null>(null);
  private readonly _aviso = signal<string | null>(null);
  private readonly _cargando = signal(true);
  private readonly _salidaPendiente = signal(false);
  private readonly _errorInicio = signal<string | null>(null);
  private readonly _actividadRemota = signal(0);

  readonly usuario = this._usuario.asReadonly();
  readonly autenticado = computed(() => this._usuario() !== null && this._token() !== null);
  readonly mfa = this._mfa.asReadonly();
  readonly codigosPendientes = this._codigos.asReadonly();
  readonly aviso = this._aviso.asReadonly();
  /** true mientras se intenta restaurar la sesión al arrancar. */
  readonly cargando = this._cargando.asReadonly();
  /** true si el cierre de sesión no llegó al servidor (red o 5xx): la pantalla de login ofrece reintentar. */
  readonly salidaPendiente = this._salidaPendiente.asReadonly();
  /** Texto del último fallo al restaurar la sesión (red, 429, 5xx). */
  readonly errorInicio = this._errorInicio.asReadonly();
  /** Sube cada vez que otra pestaña registra actividad del usuario. */
  readonly actividadRemota = this._actividadRemota.asReadonly();

  /** Correo escrito en el login (solo memoria) para conservarlo si hay que volver a empezar. */
  correoRecordado = '';
  private volverA: string | null = null;

  private inicio: Promise<EstadoInicio> | null = null;
  private intentoCompleto = false;
  private renovacion: Promise<ResultadoRenovacion> | null = null;
  /** Mientras se revoca la sesión en el servidor la pantalla ya está limpia; el token se guarda solo para ese POST. */
  private cerrando = false;
  private tokenSalida: string | null = null;
  private salidaTodas = false;
  private ultimaDifusionMs = 0;
  private ultimaLlamadaMs = Date.now();
  private readonly canal =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dentapp-auth') : null;

  constructor() {
    if (this.canal) this.canal.onmessage = (ev: MessageEvent<unknown>) => this.alRecibir(ev.data);
  }

  accessToken(): string | null {
    return this._token() ?? this.tokenSalida;
  }

  registrarLlamada(): void {
    this.ultimaLlamadaMs = Date.now();
  }
  msDesdeUltimaLlamada(): number {
    return Date.now() - this.ultimaLlamadaMs;
  }

  // ---------- Avisos y destino ----------

  consumirAviso(): string | null {
    const a = this._aviso();
    this._aviso.set(null);
    return a;
  }

  fijarVolver(ruta: unknown): void {
    this.volverA = rutaInternaSegura(ruta);
  }

  /** Dónde ir tras completar el ingreso (cambio de contraseña obligatorio tiene prioridad). */
  destinoPostLogin(): string {
    if (this._usuario()?.debeCambiarPassword) return '/cambiar-password-temporal';
    const destino = this.volverA ?? '/';
    this.volverA = null;
    return destino;
  }

  // ---------- Arranque / refresh ----------

  /** Restaura la sesión (una sola vez en vuelo). `error` = sin red o 5xx: no es lo mismo que "sin sesión". */
  iniciar(): Promise<EstadoInicio> {
    if (this.autenticado()) return Promise.resolve('ok');
    if (this.intentoCompleto) return Promise.resolve('sin-sesion');
    this.inicio ??= this.renovar(null)
      .then((r): EstadoInicio => {
        if (r === 'error') return 'error';
        this.intentoCompleto = true;
        return r === 'ok' ? 'ok' : 'sin-sesion';
      })
      .finally(() => {
        this.inicio = null;
        this._cargando.set(false);
      });
    return this.inicio;
  }

  /**
   * Renueva el access token con la cookie. Un solo vuelo por pestaña y serializado entre
   * pestañas con navigator.locks; si otra pestaña ya renovó mientras esperábamos, se reutiliza su token.
   */
  renovar(tokenFallido: string | null): Promise<ResultadoRenovacion> {
    this.renovacion ??= this.conLock(() => this.ejecutarRenovacion(tokenFallido)).finally(
      () => (this.renovacion = null),
    );
    return this.renovacion;
  }

  private conLock<T>(tarea: () => Promise<T>): Promise<T> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return locks ? locks.request('dentapp-refresh', tarea) : tarea();
  }

  private async ejecutarRenovacion(tokenFallido: string | null): Promise<ResultadoRenovacion> {
    const actual = this._token();
    if (actual && actual !== tokenFallido) return 'ok';
    try {
      const r = await this.pedirRefresh();
      if (r === 'concurrente') {
        // Otra pestaña ganó la carrera de la rotación: no es sesión perdida. Se reintenta la petición
        // original con el token que esa pestaña haya difundido. Sin token nuevo no hay nada que reintentar.
        const nuevo = this._token();
        return nuevo && nuevo !== tokenFallido ? 'ok' : 'error';
      }
      if (this.cerrando) {
        this.tokenSalida = r.accessToken; // solo para completar el logout; no reabre la sesión en pantalla
        return 'ok';
      }
      const yo = this._usuario();
      if (yo && yo.id !== r.usuario.id) return 'invalida'; // la cookie ya es de otra persona
      this._errorInicio.set(null);
      this.aplicarSesion(r);
      this.difundir({ tipo: 'sesion', accessToken: r.accessToken, usuario: r.usuario });
      return 'ok';
    } catch (e) {
      if (leerError(e).status === 401) return 'invalida';
      this._errorInicio.set(mensajeError(e));
      return 'error';
    }
  }

  /** POST /auth/refresh; ante REFRESH_CONCURRENTE (401) reintenta una vez con la cookie actual y, si persiste, devuelve 'concurrente'. */
  private async pedirRefresh(): Promise<RespuestaSesion | 'concurrente'> {
    for (let intento = 0; intento < 2; intento++) {
      try {
        return await firstValueFrom(this.api.post<RespuestaSesion>('/auth/refresh', {}, true));
      } catch (e) {
        if (leerError(e).codigo !== 'REFRESH_CONCURRENTE') throw e;
      }
    }
    return 'concurrente';
  }

  // ---------- Login y MFA ----------

  /**
   * `POST /auth/login`. Va con credenciales para que el navegador envíe la cookie HttpOnly del dispositivo de confianza
   * (`dentapp_dc`, que la web nunca lee ni toca). `COMPLETADO` = el servidor ya entregó la sesión, sin segundo factor.
   */
  async login(correo: string, password: string): Promise<PasoLogin> {
    const r = await firstValueFrom(
      this.api.post<RespuestaLogin>(
        '/auth/login',
        { correo, password, cliente: 'WEB', dispositivoId: obtenerDispositivoId() },
        true,
      ),
    );
    this.correoRecordado = correo;
    if (r.siguientePaso === 'COMPLETADO') {
      this.aplicarSesion(r);
      return 'COMPLETADO';
    }
    this._mfa.set({ token: r.mfaToken, paso: r.siguientePaso, correo });
    return r.siguientePaso;
  }

  configurarMfa(): Promise<ConfiguracionMfa> {
    return firstValueFrom(this.api.post<ConfiguracionMfa>('/auth/mfa/configuracion', { mfaToken: this.tokenMfa() }));
  }

  /** `recordarDispositivo` = «Confiar en este dispositivo 90 días»: el servidor entrega la cookie `dentapp_dc`. */
  async activarMfa(codigo: string, recordarDispositivo: boolean): Promise<void> {
    const correo = this._mfa()?.correo ?? '';
    const r = await firstValueFrom(
      this.api.post<RespuestaSesion>('/auth/mfa/activacion', { mfaToken: this.tokenMfa(), codigo, recordarDispositivo }, true),
    );
    this.aplicarSesion(r);
    this._codigos.set({ codigos: r.codigosRecuperacion ?? [], correo });
  }

  async verificarMfa(dato: { codigo: string } | { codigoRecuperacion: string }, recordarDispositivo: boolean): Promise<void> {
    const r = await firstValueFrom(
      this.api.post<RespuestaSesion>('/auth/mfa/verificacion', { mfaToken: this.tokenMfa(), ...dato, recordarDispositivo }, true),
    );
    this.aplicarSesion(r);
  }

  private tokenMfa(): string {
    const t = this._mfa()?.token;
    if (!t) throw new Error('Sin paso de MFA en curso');
    return t;
  }

  /** El usuario confirmó que guardó sus códigos: se descartan de la memoria. */
  descartarCodigos(): void {
    this._codigos.set(null);
  }

  /** Abandona el paso MFA y vuelve al login sin aviso. */
  volverAlLogin(): void {
    this._mfa.set(null);
    void this.router.navigate(['/iniciar-sesion']);
  }

  /** Vuelve al login conservando el correo (MFA vencido, bloqueo, etc.). */
  reiniciarLogin(aviso: string): void {
    this._mfa.set(null);
    this._aviso.set(aviso);
    void this.router.navigate(['/iniciar-sesion']);
  }

  /**
   * El servidor ya revocó todas las sesiones (cambio de contraseña por enlace): se limpia lo local y se va al login con el aviso,
   * sin llamar a `/auth/logout` (no hay nada que revocar y un fallo mostraría «reintentar» sin sentido).
   */
  sesionRevocadaPorServidor(aviso: string): void {
    if (this._usuario() || this._mfa()) this.salir(aviso, 'logout');
    else this.reiniciarLogin(aviso);
  }

  // ---------- Usuario ----------

  async recargarUsuario(): Promise<void> {
    const u = await firstValueFrom(this.api.get<UsuarioDto>('/usuarios/me'));
    const actual = this._usuario();
    if (actual) this._usuario.set({ ...actual, nombre: u.nombre, correo: u.correo, rol: u.rol, debeCambiarPassword: u.debeCambiarPassword });
  }

  /** Tras cambiar la contraseña con éxito: el aviso de cambio obligatorio ya no aplica (se confirma luego con el servidor). */
  marcarPasswordCambiada(): void {
    const u = this._usuario();
    if (u) this._usuario.set({ ...u, debeCambiarPassword: false });
  }

  /** Latido ligero: renueva la actividad de la sesión en el servidor. */
  async latido(): Promise<void> {
    await firstValueFrom(this.api.get('/usuarios/me'));
  }

  exigirCambioPassword(): void {
    const u = this._usuario();
    if (!u || u.debeCambiarPassword) return;
    this._usuario.set({ ...u, debeCambiarPassword: true });
    void this.router.navigate(['/cambiar-password-temporal']);
  }

  listarSesiones(): Promise<SesionDispositivo[]> {
    return firstValueFrom(this.api.get<SesionDispositivo[]>('/auth/sesiones'));
  }

  cerrarOtraSesion(id: string): Promise<void> {
    return firstValueFrom(this.api.delete<void>(`/auth/sesiones/${id}`));
  }

  listarDispositivos(): Promise<DispositivoConfianza[]> {
    return firstValueFrom(this.api.get<DispositivoConfianza[]>('/auth/dispositivos'));
  }

  /** `DELETE /auth/dispositivos/:id` (204; 404 si ya no existe). */
  quitarDispositivo(id: string): Promise<void> {
    return firstValueFrom(this.api.delete<void>(`/auth/dispositivos/${id}`));
  }

  cambiarPassword(actual: string, nueva: string): Promise<void> {
    return firstValueFrom(this.api.post<void>('/auth/password', { actual, nueva }));
  }

  // ---------- Salida ----------

  /**
   * Cierra la sesión: primero limpia lo local (nada de datos en pantalla esperando al servidor) y después
   * revoca en el servidor. Si eso falla por red o 5xx no se dice "Cerraste sesión": se ofrece reintentar.
   * `expirada` = cierre por inactividad.
   */
  async cerrarSesion(todas = false, expirada = false): Promise<void> {
    if (!this._usuario()) return; // un `cerrando` anterior no bloquea un cierre nuevo con sesión
    this.cerrando = true;
    this.tokenSalida = this._token();
    this.salidaTodas = todas;
    this.limpiar();
    this.correoRecordado = '';
    this._aviso.set(expirada ? AVISO_EXPIRADA : null);
    this.difundir({ tipo: 'salida', motivo: expirada ? 'expirada' : 'logout' });
    void this.router.navigate(['/iniciar-sesion']);
    await this.revocarEnServidor(expirada);
  }

  /** Reintenta la revocación (la cookie permite obtener un token nuevo solo para esa llamada). */
  async reintentarCierre(): Promise<void> {
    if (this.cerrando) return;
    this.cerrando = true;
    this._salidaPendiente.set(false);
    this._aviso.set(null);
    try {
      const r = await firstValueFrom(this.api.post<RespuestaSesion>('/auth/refresh', {}, true));
      this.tokenSalida = r.accessToken;
    } catch (e) {
      const err = leerError(e);
      if (err.status !== 401) {
        this.terminarRevocacion(false, false);
        return;
      }
      // 401: la cookie ya no sirve, no hay nada que revocar
      this.terminarRevocacion(true, false);
      return;
    }
    await this.revocarEnServidor(false);
  }

  private async revocarEnServidor(expirada: boolean): Promise<void> {
    let ok = true;
    try {
      await firstValueFrom(this.api.post<void>('/auth/logout', this.salidaTodas ? { todas: true } : {}, true));
    } catch (e) {
      const err = leerError(e);
      ok = err.status === 401; // solo un 401 prueba que la sesión ya no existe; lo demás se reintenta
    }
    this.terminarRevocacion(ok, expirada);
  }

  private terminarRevocacion(ok: boolean, expirada: boolean): void {
    this.cerrando = false;
    this.tokenSalida = null;
    this._salidaPendiente.set(!ok);
    if (!ok) this._aviso.set(AVISO_SALIDA_FALLIDA);
    else if (!expirada && !this._usuario()) this._aviso.set('Cerraste sesión.'); // si ya hay otra sesión, no se pisa
  }

  /** Sesión terminada por el servidor o por inactividad. */
  expirar(): void {
    if (!this._usuario() && !this._mfa()) return;
    this.salir(AVISO_EXPIRADA, 'expirada');
  }

  private salir(aviso: string, motivo: 'logout' | 'expirada'): void {
    this.limpiar();
    this._aviso.set(aviso);
    this.difundir({ tipo: 'salida', motivo });
    void this.router.navigate(['/iniciar-sesion']);
  }

  /** Avisa a las demás pestañas de que hubo actividad del usuario (el reloj de inactividad es compartido). */
  difundirActividad(): void {
    const ahora = Date.now();
    if (ahora - this.ultimaDifusionMs < 5000) return; // como máximo una vez cada 5 s
    this.ultimaDifusionMs = ahora;
    this.difundir({ tipo: 'actividad' });
  }

  private limpiar(): void {
    this._token.set(null);
    this._usuario.set(null);
    this._mfa.set(null);
    this._codigos.set(null);
    this.volverA = null;
  }

  private aplicarSesion(r: RespuestaSesion): void {
    this._token.set(r.accessToken);
    this._usuario.set(r.usuario);
    this._mfa.set(null);
    this.intentoCompleto = true;
    this.ultimaLlamadaMs = Date.now();
  }

  // ---------- Pestañas ----------

  private difundir(m: Mensaje): void {
    try {
      this.canal?.postMessage(m);
    } catch {
      // canal cerrado
    }
  }

  private alRecibir(dato: unknown): void {
    const m = dato as Partial<Mensaje> | null;
    if (!m || typeof m !== 'object') return;
    if (m.tipo === 'sesion' && typeof m.accessToken === 'string' && m.usuario) {
      const actual = this._usuario();
      if (actual && actual.id === m.usuario.id) {
        this._token.set(m.accessToken);
        this._usuario.set(m.usuario);
      }
    } else if (m.tipo === 'actividad') {
      if (this._usuario()) this._actividadRemota.update((n) => n + 1);
    } else if (m.tipo === 'salida' && (this._usuario() || this._mfa())) {
      this.limpiar();
      if (m.motivo === 'logout') this.correoRecordado = '';
      this._aviso.set(m.motivo === 'expirada' ? AVISO_EXPIRADA : AVISO_OTRA_PESTANA);
      void this.router.navigate(['/iniciar-sesion']);
    }
  }
}
