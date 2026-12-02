import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';

export const AVISO_MS = 28 * 60_000;
export const CUENTA_REGRESIVA_S = 120;
const LATIDO_MS = 5 * 60_000;

/**
 * Aviso de inactividad (UX-5): a los 28 min sin actividad del usuario abre una cuenta regresiva
 * de 2 min; la actividad reinicia el reloj y, como máximo cada 5 min, envía un latido al servidor
 * (que mide la inactividad por llamadas a la API).
 */
@Injectable({ providedIn: 'root' })
export class InactividadService {
  private readonly auth = inject(AuthService);
  private readonly doc = inject(DOCUMENT);

  readonly avisoVisible = signal(false);
  readonly segundosRestantes = signal(CUENTA_REGRESIVA_S);

  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private cuenta: ReturnType<typeof setInterval> | null = null;
  private activo = false;
  private readonly alActividad = () => this.registrarActividad();

  constructor() {
    effect(() => {
      const hay = this.auth.autenticado();
      if (hay && !this.activo) this.iniciar();
      if (!hay && this.activo) this.detener();
    });
  }

  /** "Seguir conectado": llamada ligera y reinicio del reloj. */
  async seguirConectado(): Promise<void> {
    try {
      await this.auth.latido();
    } catch {
      // si la sesión ya no es válida, el interceptor la cierra
    }
    this.cerrarAviso();
    this.reiniciar();
  }

  private iniciar(): void {
    this.activo = true;
    for (const ev of ['pointerdown', 'keydown']) this.doc.addEventListener(ev, this.alActividad, true);
    this.doc.addEventListener('visibilitychange', this.alActividad);
    this.reiniciar();
  }

  private detener(): void {
    this.activo = false;
    for (const ev of ['pointerdown', 'keydown']) this.doc.removeEventListener(ev, this.alActividad, true);
    this.doc.removeEventListener('visibilitychange', this.alActividad);
    this.limpiarTemporizadores();
    this.avisoVisible.set(false);
  }

  private registrarActividad(): void {
    if (this.avisoVisible()) return; // mientras el aviso está abierto solo cuenta "Seguir conectado"
    if (this.doc.visibilityState === 'hidden') return;
    if (this.auth.msDesdeUltimaLlamada() >= LATIDO_MS) {
      this.auth.registrarLlamada();
      this.auth.latido().catch(() => undefined);
    }
    this.reiniciar();
  }

  private reiniciar(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.mostrarAviso(), AVISO_MS);
  }

  private mostrarAviso(): void {
    this.segundosRestantes.set(CUENTA_REGRESIVA_S);
    this.avisoVisible.set(true);
    this.cuenta = setInterval(() => {
      const s = this.segundosRestantes() - 1;
      this.segundosRestantes.set(s);
      if (s <= 0) {
        this.cerrarAviso();
        void this.auth.cerrarSesion(false, true);
      }
    }, 1000);
  }

  private cerrarAviso(): void {
    if (this.cuenta) clearInterval(this.cuenta);
    this.cuenta = null;
    this.avisoVisible.set(false);
  }

  private limpiarTemporizadores(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    this.cerrarAviso();
  }
}
