import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { mensajeErrorExpediente } from '../../core/pacientes/errores-expediente';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { HistoriaService } from '../../core/pacientes/historia.service';
import { SECCIONES, textoCampo } from '../../core/pacientes/historia-esquema';
import { VersionHistoria, VersionHistoriaResumen } from '../../core/pacientes/pacientes.models';
import { Aviso } from '../../shared/aviso/aviso';
import { State } from '../../shared/state/state';
import { fechaHora } from '../../shared/util/fechas';

/** Historial de versiones de la historia (solo DOCTOR; solo lectura, sin restaurar). */
@Component({
  selector: 'dentapp-historia-versiones',
  imports: [MatButtonModule, RouterLink, Aviso, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    ul { list-style: none; margin: 0 0 var(--dentapp-space-4); padding: 0; display: grid; gap: var(--dentapp-space-2); }
    li { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: center; }
    dl { display: grid; grid-template-columns: minmax(140px, 260px) 1fr; gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0 0 var(--dentapp-space-3); }
    dt { color: var(--dentapp-ink-muted); } dd { margin: 0; overflow-wrap: anywhere; }
  `,
  template: `
    <h2 class="subtitulo" tabindex="-1">Historial de versiones</h2>
    <a mat-button routerLink="../historia">‹ Volver a la historia</a>
    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') { <dentapp-state kind="error" [message]="mensaje()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state> }
      @default {
        @if (lista().length === 0) { <dentapp-state kind="empty" message="Aún no hay versiones anteriores." /> }
        <ul>
          @for (v of lista(); track v.version) {
            <li>
              <span>Versión {{ v.version }} · {{ fecha(v.creadoEn) }}{{ v.autor.nombre ? ' · ' + v.autor.nombre : '' }}</span>
              <button mat-stroked-button type="button" [attr.aria-label]="'Ver versión ' + v.version" (click)="ver(v.version)">Ver</button>
            </li>
          }
        </ul>
        @if (errorVer()) { <dentapp-aviso kind="error" rol="alert">{{ errorVer() }}</dentapp-aviso> }
        @if (actual(); as a) {
          <dentapp-aviso kind="info" rol="status">Versión anterior (solo lectura): versión {{ a.version }}.</dentapp-aviso>
          @for (s of secciones; track s.id) {
            <h3>{{ s.titulo }}</h3>
            <dl>
              @for (c of s.campos; track c.ruta) {
                @if (texto(a, c); as t) { <dt>{{ c.etiqueta }}</dt><dd>{{ t }}</dd> }
              }
            </dl>
          }
        }
      }
    }
  `,
})
export class HistoriaVersiones {
  private readonly store = inject(ExpedienteStore);
  private readonly servicio = inject(HistoriaService);
  protected readonly secciones = SECCIONES;
  protected readonly fecha = fechaHora;
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly mensaje = signal('');
  protected readonly errorVer = signal('');
  protected readonly lista = signal<VersionHistoriaResumen[]>([]);
  protected readonly actual = signal<VersionHistoria | null>(null);
  protected readonly texto = (v: VersionHistoria, c: (typeof SECCIONES)[number]['campos'][number]) => textoCampo(v.datos, c);

  constructor() {
    effect(() => {
      if (this.store.id()) untracked(() => void this.cargar());
    });
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      this.lista.set(await this.servicio.versiones(this.store.id()));
      this.estado.set('listo');
    } catch (e) {
      this.mensaje.set(mensajeErrorExpediente(e, { acceso: 'Solo el doctor puede ver el historial.' }));
      this.estado.set('error');
    }
  }

  protected async ver(n: number): Promise<void> {
    this.errorVer.set('');
    try {
      this.actual.set(await this.servicio.version(this.store.id(), n));
    } catch (e) {
      this.errorVer.set(mensajeErrorExpediente(e, { acceso: 'Solo el doctor puede ver el historial.' }));
    }
  }
}
