import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { Api } from '../http/api';
import { leerError } from '../http/api-error';
import { PortalNotificacionesService } from './portal-notificaciones.service';
import { CuentaPortal, EnlacePortal, RespuestaSesionPortal } from './portal.models';

export type EstadoInicioPortal = 'ok' | 'sin-sesion' | 'error';
export type ResultadoRenovacionPortal = 'ok' | 'invalida' | 'error';

export const AVISO_PORTAL_EXPIRADA = 'Tu sesión terminó por inactividad o por tiempo. Entra de nuevo.';
const AVISO_OTRA_PESTANA = 'Cerraste sesión en otra pestaña.';
const AVISO_SALIDA_FALLIDA = 'No se pudo cerrar la sesión en el servidor. Vuelve a intentarlo o cierra el navegador.';

/** `sub` del access token (id de la cuenta): sirve para detectar que otra pestaña entró con otra cuenta. No es un secreto. */
export function cuentaDeToken(token: string | null): string | null {
  try {
    const carga = token?.split('.')[1];
    if (!carga) return null;
    const json = atob(carga.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(carga.length / 4) * 4, '='));
    const sub = (JSON.parse(json) as { sub?: unknown }).sub;
    return typeof sub === 'string' && sub ? sub : null;
  } catch {
    return null;
  }
}

const AVISO_OTRA_CUENTA = 'En otra pestaña se entró con otra cuenta. Entra de nuevo.';

type Mensaje = { tipo: 'sesion'; accessToken: string; sub: string | null } | { tipo: 'salida'; motivo: 'logout' | 'expirada' } | { tipo: 'actividad' };

/**
 * Sesión del paciente. Es independiente de la del personal: otro `AuthService`, otra cookie (`dentapp_prt`, HttpOnly) y otro
 * canal entre pestañas. El access token vive solo en memoria; el `enlaceId` activo y la cuenta también (nada de datos de
 * salud ni identificadores en storage). `localStorage` solo conserva el tema y el id de dispositivo, que no son secretos.
 */
@Injectable({ providedIn: 'root' })
export class PortalSesionService {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly avisos = inject(PortalNotificacionesService);

  private readonly _token = signal<string | null>(null);
  private readonly _cuenta = signal<CuentaPortal | null>(null);
  private readonly _debeCambiar = signal(false);
  private readonly _enlaceElegido = signal<string | null>(null);
  private readonly _aviso = signal<string | null>(null);
  private readonly _salidaPendiente = signal(false);
  private readonly _actividadRemota = signal(0);

  readonly cuenta = this._cuenta.asReadonly();
  readonly debeCambiarPassword = this._debeCambiar.asReadonly();
  readonly autenticado = computed(() => this._token() !== null);
  readonly aviso = this._aviso.asReadonly();
  readonly salidaPendiente = this._salidaPendiente.asReadonly();
  readonly actividadRemota = this._actividadRemota.asReadonly();

  /** Enlaces vivos de la cuenta. Un enlace suspendido se muestra, pero no se puede elegir. */
  readonly enlaces = computed<EnlacePortal[]>(() => this._cuenta()?.enlaces ?? []);
  private readonly elegibles = computed(() => this.enlaces().filter((e) => !e.suspendido));
  /** Enlace con el que se consulta: el elegido o, si solo hay uno elegible, ese. `null` = hay que elegir (o no hay acceso). */
  readonly enlaceActivo = computed<EnlacePortal | null>(() => {
    const lista = this.elegibles();
    return lista.find((e) => e.enlaceId === this._enlaceElegido()) ?? (lista.length === 1 ? lista[0] : null);
  });
  readonly enlaceId = computed(() => this.enlaceActivo()?.enlaceId ?? null);

  private inicio: Promise<EstadoInicioPortal> | null = null;
  private intentoCompleto = false;
  private renovacion: Promise<ResultadoRenovacionPortal> | null = null;
  private cerrando = false;
  private tokenSalida: string | null = null;
  private salidaTodas = false;
  private ultimaDifusionMs = 0;
  private ultimaLlamadaMs = Date.now();
  private readonly canal = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dentapp-portal') : null;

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
  consumirAviso(): string | null {
    const a = this._aviso();
    this._aviso.set(null);
    return a;
  }

  // ---------- Arranque / refresh ----------

  /** Restaura la sesión con la cookie (una sola vez en vuelo). `error` = sin red o 5xx: no es lo mismo que «sin sesión». */
  iniciar(): Promise<EstadoInicioPortal> {
    if (this.autenticado()) return Promise.resolve('ok');
    if (this.intentoCompleto) return Promise.resolve('sin-sesion');
    this.inicio ??= this.renovar(null)
      .then(async (r): Promise<EstadoInicioPortal> => {
        if (r === 'error') return 'error';
        this.intentoCompleto = true;
        if (r !== 'ok') return 'sin-sesion';
        if (!this._debeCambiar() && !this._cuenta()) {
          try {
            await this.cargarCuenta();
          } catch {
            this.limpiar();
            this.intentoCompleto = false;
            return 'error';
          }
        }
        return 'ok';
      })
      .finally(() => (this.inicio = null));
    return this.inicio;
  }

  /** Renueva el access token con la cookie: un vuelo por pestaña y serializado entre pestañas con `navigator.locks`. */
  renovar(tokenFallido: string | null): Promise<ResultadoRenovacionPortal> {
    this.renovacion ??= this.conLock(() => this.ejecutarRenovacion(tokenFallido)).finally(() => (this.renovacion = null));
    return this.renovacion;
  }

  private conLock<T>(tarea: () => Promise<T>): Promise<T> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return locks ? locks.request('dentapp-portal-refresh', tarea) : tarea();
  }

  private async ejecutarRenovacion(tokenFallido: string | null): Promise<ResultadoRenovacionPortal> {
    const actual = this._token();
    if (actual && actual !== tokenFallido) return 'ok'; // otra pestaña ya renovó mientras esperábamos
    try {
      const r = await this.pedirRefresh();
      if (r === 'concurrente') {
        const nuevo = this._token();
        return nuevo && nuevo !== tokenFallido ? 'ok' : 'error';
      }
      if (this.cerrando) {
        this.tokenSalida = r.accessToken; // solo para completar el logout; no reabre la sesión en pantalla
        return 'ok';
      }
      this._token.set(r.accessToken);
      this._debeCambiar.set(r.debeCambiarPassword);
      this.intentoCompleto = true;
      this.ultimaLlamadaMs = Date.now();
      this.difundir({ tipo: 'sesion', accessToken: r.accessToken, sub: cuentaDeToken(r.accessToken) });
      return 'ok';
    } catch (e) {
      return leerError(e).status === 401 ? 'invalida' : 'error';
    }
  }

  /** POST /portal/auth/refresh con la cookie; ante `REFRESH_CONCURRENTE` (401) reintenta una vez. */
  private async pedirRefresh(): Promise<RespuestaSesionPortal | 'concurrente'> {
    for (let intento = 0; intento < 2; intento++) {
      try {
        return await firstValueFrom(this.api.post<RespuestaSesionPortal>('/portal/auth/refresh', {}, true));
      } catch (e) {
        if (leerError(e).codigo !== 'REFRESH_CONCURRENTE') throw e;
      }
    }
    return 'concurrente';
  }

  // ---------- Ingreso ----------

  /** Login del paciente. Un fallo de credenciales sube tal cual (401 `CREDENCIALES_INVALIDAS`) para que la pantalla lo traduzca. */
  async login(identificador: string, password: string): Promise<void> {
    const r = await firstValueFrom(
      this.api.post<RespuestaSesionPortal>('/portal/auth/login', { identificador, password, cliente: 'WEB', dispositivoId: obtenerDispositivoId() }, true),
    );
    this._cuenta.set(null);
    this._enlaceElegido.set(null);
    this._token.set(r.accessToken);
    this._debeCambiar.set(r.debeCambiarPassword);
    this.intentoCompleto = true;
    this._aviso.set(null);
    this.ultimaLlamadaMs = Date.now();
    this.difundir({ tipo: 'sesion', accessToken: r.accessToken, sub: cuentaDeToken(r.accessToken) });
    if (!r.debeCambiarPassword) await this.cargarCuenta();
  }

  async cargarCuenta(): Promise<CuentaPortal> {
    const c = await firstValueFrom(this.api.get<CuentaPortal>('/portal/cuenta'));
    this._cuenta.set(c);
    return c;
  }

  elegirEnlace(enlaceId: string): void {
    if (this.elegibles().some((e) => e.enlaceId === enlaceId)) this._enlaceElegido.set(enlaceId);
  }

  /** `POST /portal/auth/password`: revoca las demás sesiones; la actual sigue. */
  async cambiarPassword(passwordActual: string, passwordNueva: string): Promise<void> {
    await firstValueFrom(this.api.post<void>('/portal/auth/password', { passwordActual, passwordNueva }));
    const eraTemporal = this._debeCambiar();
    this._debeCambiar.set(false);
    if (eraTemporal) await this.cargarCuenta();
  }

  /** Latido ligero: el servidor mide la inactividad por llamadas a la API. */
  async latido(): Promise<void> {
    await firstValueFrom(this.api.get('/portal/cuenta'));
  }

  /** 403 `CAMBIO_PASSWORD_REQUERIDO` en cualquier llamada: la única pantalla permitida es el cambio obligatorio. */
  exigirCambioPassword(): void {
    if (!this.autenticado() || this._debeCambiar()) return;
    this._debeCambiar.set(true);
    void this.router.navigate(['/portal/cambiar-password']);
  }

  // ---------- Salida ----------

  /** Limpia lo local primero (nada en pantalla esperando al servidor) y después revoca. `expirada` = cierre por inactividad. */
  async cerrarSesion(todas = false, expirada = false): Promise<void> {
    if (!this.autenticado()) return;
    this.cerrando = true;
    this.tokenSalida = this._token();
    this.salidaTodas = todas;
    this.limpiar();
    this._aviso.set(expirada ? AVISO_PORTAL_EXPIRADA : null);
    this.difundir({ tipo: 'salida', motivo: expirada ? 'expirada' : 'logout' });
    void this.router.navigate(['/portal/entrar']);
    await this.revocarEnServidor(expirada);
  }

  /** Reintenta la revocación (la cookie permite obtener un token nuevo solo para esa llamada). */
  async reintentarCierre(): Promise<void> {
    if (this.cerrando) return;
    this.cerrando = true;
    this._salidaPendiente.set(false);
    this._aviso.set(null);
    try {
      const r = await firstValueFrom(this.api.post<RespuestaSesionPortal>('/portal/auth/refresh', {}, true));
      this.tokenSalida = r.accessToken;
    } catch (e) {
      this.terminarRevocacion(leerError(e).status === 401, false); // 401: la cookie ya no sirve, no hay nada que revocar
      return;
    }
    await this.revocarEnServidor(false);
  }

  private async revocarEnServidor(expirada: boolean): Promise<void> {
    let ok = true;
    try {
      await firstValueFrom(this.api.post<void>('/portal/auth/logout', this.salidaTodas ? { todas: true } : {}, true));
    } catch (e) {
      ok = leerError(e).status === 401; // solo un 401 prueba que la sesión ya no existe; lo demás se reintenta
    }
    this.terminarRevocacion(ok, expirada);
  }

  private terminarRevocacion(ok: boolean, expirada: boolean): void {
    this.cerrando = false;
    this.tokenSalida = null;
    this._salidaPendiente.set(!ok);
    if (!ok) this._aviso.set(AVISO_SALIDA_FALLIDA);
    else if (!expirada && !this.autenticado()) this._aviso.set('Cerraste sesión.');
  }

  /** La cuenta se eliminó (DELETE /portal/cuenta): el servidor ya revocó todo; solo se limpia lo local. */
  cuentaEliminada(): void {
    this.limpiar();
    this.intentoCompleto = true;
    this.difundir({ tipo: 'salida', motivo: 'logout' });
  }

  /** Sesión terminada por el servidor (401 `SESION_INVALIDA` sin remedio) o por inactividad. */
  expirar(): void {
    if (!this.autenticado()) return;
    this.limpiar();
    this._aviso.set(AVISO_PORTAL_EXPIRADA);
    this.difundir({ tipo: 'salida', motivo: 'expirada' });
    void this.router.navigate(['/portal/entrar']);
  }

  /** Avisa a las demás pestañas de que hubo actividad (el reloj de inactividad es compartido). */
  difundirActividad(): void {
    const ahora = Date.now();
    if (ahora - this.ultimaDifusionMs < 5000) return;
    this.ultimaDifusionMs = ahora;
    this.difundir({ tipo: 'actividad' });
  }

  private limpiar(): void {
    this._token.set(null);
    this._cuenta.set(null);
    this._debeCambiar.set(false);
    this._enlaceElegido.set(null);
    this.avisos.limpiar(); // nada de la sesión anterior (ni una respuesta tardía) queda en memoria
  }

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
    if (m.tipo === 'sesion' && typeof m.accessToken === 'string') {
      const actual = this._token();
      if (!actual) return;
      // Solo se adopta el token de la misma cuenta; si no coincide (o no se puede comprobar) se cierra lo local.
      const sub = typeof m.sub === 'string' ? m.sub : null;
      if (sub && sub === cuentaDeToken(actual)) this._token.set(m.accessToken);
      else {
        this.limpiar();
        this._aviso.set(AVISO_OTRA_CUENTA);
        void this.router.navigate(['/portal/entrar']);
      }
    } else if (m.tipo === 'actividad') {
      if (this._token()) this._actividadRemota.update((n) => n + 1);
    } else if (m.tipo === 'salida' && this._token()) {
      this.limpiar();
      this._aviso.set(m.motivo === 'expirada' ? AVISO_PORTAL_EXPIRADA : AVISO_OTRA_PESTANA);
      void this.router.navigate(['/portal/entrar']);
    }
  }
}
