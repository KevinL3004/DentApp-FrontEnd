import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { CitaEnChoque } from '../../../core/agenda/agenda.models';
import { fechaConDia, partesLocales } from '../../../shared/util/fechas';
import { formatoHora } from '../../../shared/util/horas';

const MAXIMO = 20;

/** Tabla de citas señaladas por un cambio de configuración: Fecha, Hora, Doctor (y Paciente en choques de bloqueo). */
@Component({
  selector: 'dentapp-citas-afectadas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; margin-block-start: var(--dentapp-space-3); }
    .mas { margin: var(--dentapp-space-2) 0 0; color: var(--dentapp-ink-muted); }
    time { white-space: nowrap; }
  `,
  template: `
    <table class="tabla">
      <caption class="sr-only">{{ titulo() }}</caption>
      <thead>
        <tr>
          <th scope="col">Fecha</th><th scope="col">Hora</th><th scope="col">Doctor</th>
          @if (conPaciente()) { <th scope="col">Paciente</th> }
        </tr>
      </thead>
      <tbody>
        @for (f of filas(); track f.id) {
          <tr>
            <td data-etiqueta="Fecha"><time [attr.datetime]="f.fecha">{{ f.dia }}</time></td>
            <td data-etiqueta="Hora">{{ f.hora }}</td>
            <td data-etiqueta="Doctor">{{ f.doctor }}</td>
            @if (conPaciente()) { <td data-etiqueta="Paciente">{{ f.paciente }}</td> }
          </tr>
        }
      </tbody>
    </table>
    @if (restantes() > 0) { <p class="mas">y {{ restantes() }} más.</p> }
  `,
})
export class CitasAfectadas {
  readonly citas = input.required<CitaEnChoque[]>();
  readonly titulo = input('Citas afectadas');
  readonly conPaciente = input(false);

  private readonly config = inject(AgendaConfigStore).config;
  protected readonly restantes = computed(() => Math.max(0, this.citas().length - MAXIMO));
  protected readonly filas = computed(() => {
    const doctores = new Map((this.config()?.doctores ?? []).map((d) => [d.id, d.nombre]));
    return this.citas().slice(0, MAXIMO).map((c) => {
      const ini = partesLocales(c.inicio);
      const fin = partesLocales(c.fin);
      return {
        id: c.id,
        fecha: ini.fecha,
        dia: fechaConDia(ini.fecha),
        hora: `${formatoHora(ini.minutos)} a ${formatoHora(fin.minutos)}`,
        doctor: doctores.get(c.doctorId) ?? 'Doctor',
        paciente: c.pacienteNombre ?? '',
      };
    });
  });
}
