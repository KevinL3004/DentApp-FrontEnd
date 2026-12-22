import { LiveAnnouncer } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

export type PreferenciaTema = 'sistema' | 'claro' | 'oscuro';

/** Clave de dispositivo (no de cuenta): nunca se envía al servidor ni se borra al cerrar sesión. Misma que public/tema.js. */
export const CLAVE_TEMA = 'dentapp.tema';
const COLOR_BARRA: Record<'claro' | 'oscuro', string> = { claro: '#0b7480', oscuro: '#0d1b1f' };
const ANUNCIO: Record<PreferenciaTema, string> = {
  sistema: 'Tema igual que el dispositivo activado.',
  claro: 'Tema claro activado.',
  oscuro: 'Tema oscuro activado.',
};

export function esPreferenciaTema(v: unknown): v is PreferenciaTema {
  return v === 'sistema' || v === 'claro' || v === 'oscuro';
}

/** Lee la preferencia guardada; cualquier valor inválido o un almacenamiento bloqueado dan «sistema». */
export function leerPreferenciaTema(): PreferenciaTema {
  try {
    const v = localStorage.getItem(CLAVE_TEMA);
    return esPreferenciaTema(v) ? v : 'sistema';
  } catch {
    return 'sistema';
  }
}

function guardarPreferenciaTema(p: PreferenciaTema): void {
  try {
    localStorage.setItem(CLAVE_TEMA, p);
  } catch {
    // sin almacenamiento: el tema vale solo para esta página
  }
}

/** Tema claro / oscuro / sistema: fija `data-tema` en `<html>` (los tokens CSS hacen el resto con `color-scheme`). */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly doc = inject(DOCUMENT);
  private readonly anunciador = inject(LiveAnnouncer);
  private readonly consulta = this.doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)') ?? null;

  readonly preferencia = signal<PreferenciaTema>(leerPreferenciaTema());
  private readonly sistemaOscuro = signal(this.consulta?.matches ?? false);
  /** Tema que se ve ahora: la preferencia, o el del dispositivo si es «sistema». */
  readonly efectivo = computed<'claro' | 'oscuro'>(() => {
    const p = this.preferencia();
    return p === 'sistema' ? (this.sistemaOscuro() ? 'oscuro' : 'claro') : p;
  });

  constructor() {
    this.aplicar();
    this.escucharSistema();
    // Otra pestaña cambió el tema: se sigue sin recargar.
    this.doc.defaultView?.addEventListener('storage', (e) => {
      if (e.key === CLAVE_TEMA) {
        this.preferencia.set(leerPreferenciaTema());
        this.aplicar();
      }
    });
  }

  /** Cambio inmediato: guarda en el dispositivo y lo anuncia a lectores de pantalla. */
  elegir(p: PreferenciaTema): void {
    if (!esPreferenciaTema(p)) return;
    this.preferencia.set(p);
    guardarPreferenciaTema(p);
    this.aplicar();
    void this.anunciador.announce(ANUNCIO[p], 'polite');
  }

  /** `addEventListener` si existe; si no, la API antigua `addListener`; si ninguna existe, no hace nada (nunca lanza). */
  private escucharSistema(): void {
    const mq = this.consulta as (MediaQueryList & { addListener?: unknown }) | null;
    if (!mq) return;
    const alCambiar = (e: { matches: boolean }) => {
      this.sistemaOscuro.set(e.matches);
      this.aplicar();
    };
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', alCambiar);
    else if (typeof mq.addListener === 'function') (mq.addListener as (fn: typeof alCambiar) => void).call(mq, alCambiar);
  }

  private aplicar(): void {
    this.doc.documentElement.setAttribute('data-tema', this.preferencia());
    this.doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[this.efectivo()]);
  }
}
