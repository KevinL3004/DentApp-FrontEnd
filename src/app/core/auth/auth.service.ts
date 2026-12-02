import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';
import { leerError } from '../http/api-error';
import {
  ConfiguracionMfa,
  EstadoMfa,
  PasoMfa,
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

type Mensaje =
  | { tipo: 'sesion'; accessToken: string; usuario: UsuarioSesion }
  | { tipo: 'salida'; motivo: 'logout' | 'expirada' };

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

  readonly usuario = this._usuario.asReadonly();
  readonly autenticado = computed(() => this._usuario() !== null && this._token() !== null);
  readonly mfa = this._mfa.asReadonly();
  readonly codigosPendientes = this._codigos.asReadonly();
  readonly aviso = this._aviso.asReadonly();
  /** true mientras se intenta restaurar la sesión al arrancar. */
  readonly cargando = this._cargando.asReadonly();

  /** Correo escrito en el login (solo memoria) para conservarlo si hay que volver a empezar. */
  correoRecordado = '';
  private volverA: string | null = null;

  private inicio: Promise<EstadoInicio> | null = null;
  private intentoCompleto = false;
  private renovacion: Promise<ResultadoRenovacion> | null = null;
  private ultimaLlamadaMs = Date.now();
  private readonly canal =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dentapp-auth') : null;

  constructor() {
    if (this.canal) this.canal.onmessage = (ev: MessageEvent<unknown>) => this.alRecibir(ev.data);
  }

  accessToken(): string | null {
    return this._token();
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
      const r = await firstValueFrom(this.api.post<RespuestaSesion>('/auth/refresh', {}, true));
      this.aplicarSesion(r);
      this.difundir({ tipo: 'sesion', accessToken: r.accessToken, usuario: r.usuario });
      return 'ok';
    } catch (e) {
      const err = leerError(e);
      return err.status === 401 ? 'invalida' : 'error';
    }
  }

  // ---------- Login y MFA ----------

  async login(correo: string, password: string): Promise<PasoMfa> {
    const r = await firstValueFrom(
      this.api.post<{ mfaToken: string; siguientePaso: PasoMfa }>('/auth/login', {
        correo,
        password,
        cliente: 'WEB',
        dispositivoId: obtenerDispositivoId(),
      }),
    );
    this.correoRecordado = correo;
    this._mfa.set({ token: r.mfaToken, paso: r.siguientePaso, correo });
    return r.siguientePaso;
  }

  configurarMfa(): Promise<ConfiguracionMfa> {
    return firstValueFrom(this.api.post<ConfiguracionMfa>('/auth/mfa/configuracion', { mfaToken: this.tokenMfa() }));
  }

  async activarMfa(codigo: string): Promise<void> {
    const correo = this._mfa()?.correo ?? '';
    const r = await firstValueFrom(
      this.api.post<RespuestaSesion>('/auth/mfa/activacion', { mfaToken: this.tokenMfa(), codigo }, true),
    );
    this.aplicarSesion(r);
    this._codigos.set({ codigos: r.codigosRecuperacion ?? [], correo });
  }

  async verificarMfa(dato: { codigo: string } | { codigoRecuperacion: string }): Promise<void> {
    const r = await firstValueFrom(
      this.api.post<RespuestaSesion>('/auth/mfa/verificacion', { mfaToken: this.tokenMfa(), ...dato }, true),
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

  /** Vuelve al login conservando el correo (MFA vencido, bloqueo, etc.). */
  reiniciarLogin(aviso: string): void {
    this._mfa.set(null);
    this._aviso.set(aviso);
    void this.router.navigate(['/iniciar-sesion']);
  }

  // ---------- Usuario ----------

  async recargarUsuario(): Promise<void> {
    const u = await firstValueFrom(this.api.get<UsuarioDto>('/usuarios/me'));
    const actual = this._usuario();
    if (actual) this._usuario.set({ ...actual, nombre: u.nombre, correo: u.correo, rol: u.rol, debeCambiarPassword: u.debeCambiarPassword });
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

  cambiarPassword(actual: string, nueva: string): Promise<void> {
    return firstValueFrom(this.api.post<void>('/auth/password', { actual, nueva }));
  }

  // ---------- Salida ----------

  /** Revoca la sesión en el servidor (si se puede) y limpia lo local; `expirada` = cierre por inactividad. */
  async cerrarSesion(todas = false, expirada = false): Promise<void> {
    try {
      await firstValueFrom(this.api.post<void>('/auth/logout', todas ? { todas: true } : {}, true));
    } catch {
      // sin red o sesión ya inválida: igual se limpia lo local
    }
    if (expirada) this.salir(AVISO_EXPIRADA, 'expirada');
    else this.salir('Cerraste sesión.', 'logout');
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
    } else if (m.tipo === 'salida' && (this._usuario() || this._mfa())) {
      this.limpiar();
      this._aviso.set(m.motivo === 'expirada' ? AVISO_EXPIRADA : AVISO_OTRA_PESTANA);
      void this.router.navigate(['/iniciar-sesion']);
    }
  }
}
