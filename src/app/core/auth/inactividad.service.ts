import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from './auth.service';

export const AVISO_MS = 28 * 60_000;
export const CUENTA_REGRESIVA_S = 120;
const LATIDO_MS = 5 * 60_000;

/**
 * Aviso de inactividad (UX-5): a los 28 min sin actividad del usuario abre una cuenta regresiva
 * de 2 min; la actividad reinicia el reloj y, como máximo cada 5 min, envía un latido al servidor
 * (que mide la inactividad por llamadas a la API). La actividad se comparte entre pestañas: una
 * pestaña ociosa no cierra la sesión mientras otra se usa. La cuenta regresiva usa tiempo real
 * (los temporizadores de pestañas ocultas se frenan).
 */
@Injectable({ providedIn: 'root' })
export class InactividadService {
  private readonly auth = inject(AuthService);
  private readonly doc = inject(DOCUMENT);

  readonly avisoVisible = signal(false);
  readonly segundosRestantes = signal(CUENTA_REGRESIVA_S);

  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private cuenta: ReturnType<typeof setInterval> | null = null;
  private limiteMs = 0;
  private activo = false;
  private readonly alActividad = () => this.registrarActividad();
  private readonly alVisibilidad = () => {
    if (this.avisoVisible()) this.actualizarCuenta();
    else this.registrarActividad();
  };

  constructor() {
    effect(() => {
      const hay = this.auth.autenticado();
      untracked(() => {
        if (hay && !this.activo) this.iniciar();
        if (!hay && this.activo) this.detener();
      });
    });
    // Actividad en otra pestaña: reinicia el reloj y cierra el aviso propio.
    effect(() => {
      this.auth.actividadRemota();
      untracked(() => {
        if (!this.activo) return;
        this.cerrarAviso();
        this.reiniciar();
      });
    });
  }

  /** "Seguir conectado": llamada ligera y reinicio del reloj (en todas las pestañas). */
  async seguirConectado(): Promise<void> {
    try {
      await this.auth.latido();
    } catch {
      // si la sesión ya no es válida, el interceptor la cierra
    }
    this.cerrarAviso();
    this.reiniciar();
    this.auth.difundirActividad();
  }

  private iniciar(): void {
    this.activo = true;
    for (const ev of ['pointerdown', 'keydown']) this.doc.addEventListener(ev, this.alActividad, true);
    this.doc.addEventListener('visibilitychange', this.alVisibilidad);
    this.reiniciar();
  }

  private detener(): void {
    this.activo = false;
    for (const ev of ['pointerdown', 'keydown']) this.doc.removeEventListener(ev, this.alActividad, true);
    this.doc.removeEventListener('visibilitychange', this.alVisibilidad);
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    this.cerrarAviso();
  }

  private registrarActividad(): void {
    if (this.avisoVisible()) return; // mientras el aviso está abierto solo cuenta "Seguir conectado"
    if (this.doc.visibilityState === 'hidden') return;
    if (this.auth.msDesdeUltimaLlamada() >= LATIDO_MS) {
      this.auth.registrarLlamada();
      this.auth.latido().catch(() => undefined);
    }
    this.auth.difundirActividad();
    this.reiniciar();
  }

  private reiniciar(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.mostrarAviso(), AVISO_MS);
  }

  private mostrarAviso(): void {
    this.limiteMs = Date.now() + CUENTA_REGRESIVA_S * 1000;
    this.segundosRestantes.set(CUENTA_REGRESIVA_S);
    this.avisoVisible.set(true);
    this.cuenta = setInterval(() => this.actualizarCuenta(), 1000);
  }

  private actualizarCuenta(): void {
    const s = Math.ceil((this.limiteMs - Date.now()) / 1000);
    this.segundosRestantes.set(Math.max(s, 0));
    if (s <= 0) {
      this.cerrarAviso();
      void this.auth.cerrarSesion(false, true);
    }
  }

  private cerrarAviso(): void {
    if (this.cuenta) clearInterval(this.cuenta);
    this.cuenta = null;
    this.avisoVisible.set(false);
  }
}
