import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { mensajeErrorExpediente } from '../../core/pacientes/errores-expediente';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { CitaPaciente } from '../../core/pacientes/pacientes.models';
import { PacientesService } from '../../core/pacientes/pacientes.service';
import { State } from '../../shared/state/state';
import { fechaHora } from '../../shared/util/fechas';

const ESTADO: Record<CitaPaciente['estado'], string> = {
  SOLICITADA: 'Solicitada',
  AGENDADA: 'Agendada',
  CONFIRMADA: 'Confirmada',
  ATENDIDA: 'Atendida',
  NO_ASISTIO: 'No asistió',
  CANCELADA: 'Cancelada',
};

/** Pestaña «Citas»: lista de solo lectura (la agenda se gestiona en la app móvil). */
@Component({
  selector: 'dentapp-citas-paciente',
  imports: [MatButtonModule, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--dentapp-space-2); }
    li { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2) var(--dentapp-space-4); background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider);
      border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-3) var(--dentapp-space-4); min-block-size: 56px; align-items: center; }
    .fecha { font-variant-numeric: tabular-nums; font-weight: 500; }
  `,
  template: `
    <h2 class="subtitulo" tabindex="-1">Citas</h2>
    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') { <dentapp-state kind="error" [message]="mensaje()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state> }
      @default {
        @if (citas().length === 0) { <dentapp-state kind="empty" message="Este paciente todavía no tiene citas." /> }
        <ul>
          @for (c of citas(); track c.id) {
            <li><span class="fecha">{{ fecha(c.inicio) }}</span><span>{{ texto(c.estado) }}</span>@if (c.motivo) { <span>{{ c.motivo }}</span> }</li>
          }
        </ul>
      }
    }
  `,
})
export class CitasPaciente {
  private readonly store = inject(ExpedienteStore);
  private readonly servicio = inject(PacientesService);
  protected readonly fecha = fechaHora;
  protected readonly texto = (e: CitaPaciente['estado']) => ESTADO[e] ?? e;
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly mensaje = signal('');
  protected readonly citas = signal<CitaPaciente[]>([]);

  constructor() {
    effect(() => {
      if (this.store.id()) untracked(() => void this.cargar());
    });
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      this.citas.set(await this.servicio.citas(this.store.id()));
      this.estado.set('listo');
    } catch (e) {
      this.mensaje.set(mensajeErrorExpediente(e));
      this.estado.set('error');
    }
  }
}
