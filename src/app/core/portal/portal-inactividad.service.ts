import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { PortalSesionService } from './portal-sesion.service';

/** Aviso a los 28 min y cierre a los 30 (el servidor corta a los 30 min sin llamadas). */
export const AVISO_PORTAL_MS = 28 * 60_000;
export const CUENTA_REGRESIVA_PORTAL_S = 120;
const LATIDO_MS = 5 * 60_000;

/**
 * Inactividad del portal (misma mecánica que la del personal, con su propio estado): a los 28 min sin actividad abre una cuenta
 * regresiva de 2 min; la actividad reinicia el reloj y, como máximo cada 5 min, envía un latido (el servidor mide la
 * inactividad por llamadas). La actividad se comparte entre pestañas. La cuenta regresiva usa tiempo real.
 */
@Injectable({ providedIn: 'root' })
export class PortalInactividadService {
  private readonly sesion = inject(PortalSesionService);
  private readonly doc = inject(DOCUMENT);

  readonly avisoVisible = signal(false);
  readonly segundosRestantes = signal(CUENTA_REGRESIVA_PORTAL_S);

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
      const hay = this.sesion.autenticado();
      untracked(() => {
        if (hay && !this.activo) this.iniciar();
        if (!hay && this.activo) this.detener();
      });
    });
    effect(() => {
      this.sesion.actividadRemota();
      untracked(() => {
        if (!this.activo) return;
        this.cerrarAviso();
        this.reiniciar();
      });
    });
  }

  async seguirConectado(): Promise<void> {
    try {
      await this.sesion.latido();
    } catch {
      // si la sesión ya no es válida, el interceptor la cierra
    }
    this.cerrarAviso();
    this.reiniciar();
    this.sesion.difundirActividad();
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
    if (this.avisoVisible()) return;
    if (this.doc.visibilityState === 'hidden') return;
    if (this.sesion.msDesdeUltimaLlamada() >= LATIDO_MS) {
      this.sesion.registrarLlamada();
      this.sesion.latido().catch(() => undefined);
    }
    this.sesion.difundirActividad();
    this.reiniciar();
  }

  private reiniciar(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.mostrarAviso(), AVISO_PORTAL_MS);
  }

  private mostrarAviso(): void {
    this.limiteMs = Date.now() + CUENTA_REGRESIVA_PORTAL_S * 1000;
    this.segundosRestantes.set(CUENTA_REGRESIVA_PORTAL_S);
    this.avisoVisible.set(true);
    this.cuenta = setInterval(() => this.actualizarCuenta(), 1000);
  }

  private actualizarCuenta(): void {
    const s = Math.ceil((this.limiteMs - Date.now()) / 1000);
    this.segundosRestantes.set(Math.max(s, 0));
    if (s <= 0) {
      this.cerrarAviso();
      void this.sesion.cerrarSesion(false, true);
    }
  }

  private cerrarAviso(): void {
    if (this.cuenta) clearInterval(this.cuenta);
    this.cuenta = null;
    this.avisoVisible.set(false);
  }
}
