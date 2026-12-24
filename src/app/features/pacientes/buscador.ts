import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { mensajeErrorExpediente } from '../../core/pacientes/errores-expediente';
import { ResultadoBusqueda } from '../../core/pacientes/pacientes.models';
import { PacientesService } from '../../core/pacientes/pacientes.service';
import { Campo } from '../../shared/campo/campo';
import { State } from '../../shared/state/state';
import { fechaHora } from '../../shared/util/fechas';

/** El API exige al menos 3 caracteres (`BuscarPacientesDto`: 3–50). */
export const MIN_BUSQUEDA = 3;
const MAX_BUSQUEDA = 50;

type Vista = 'inicial' | 'cargando' | 'vacio' | 'error' | 'resultados';

/** Buscador de pacientes: nombre o celular; el texto buscado nunca va a la URL ni a ningún almacenamiento. */
@Component({
  selector: 'dentapp-buscador-pacientes',
  imports: [RouterLink, MatButtonModule, Campo, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 720px; }
    .lista { list-style: none; margin: var(--dentapp-space-3) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-2); }
    .fila { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-1) var(--dentapp-space-4); align-items: baseline; min-block-size: 56px; box-sizing: border-box;
      padding: var(--dentapp-space-3) var(--dentapp-space-4); background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider);
      border-radius: var(--dentapp-radius-md); color: var(--dentapp-ink); text-decoration: none; }
    .fila:hover { border-color: var(--dentapp-primary); }
    .fila:focus-visible { outline: 3px solid var(--dentapp-focus); outline-offset: 2px; }
    .nombre { font-weight: 500; flex: 1 1 200px; overflow-wrap: anywhere; }
    .meta { color: var(--dentapp-ink-muted); font-variant-numeric: tabular-nums; }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Pacientes</h1>
    <div role="search">
      <dentapp-campo etiqueta="Buscar paciente" [control]="termino" [maxlength]="50" inputmode="search" ayuda="Nombre o celular, al menos 3 caracteres." />
    </div>
    <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>
    @switch (vista()) {
      @case ('inicial') { <p class="texto-suave">Escribe al menos {{ minimo }} letras o un celular para buscar.</p> }
      @case ('cargando') { <dentapp-state kind="loading" message="Buscando…" /> }
      @case ('vacio') { <dentapp-state kind="empty" message="No encontramos pacientes con ese dato." /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="error()"><button mat-stroked-button type="button" (click)="buscar()">Reintentar</button></dentapp-state>
      }
      @case ('resultados') {
        <ul class="lista">
          @for (r of resultados(); track r.id) {
            <li>
              <a class="fila" [routerLink]="['/pacientes', r.id]">
                <span class="nombre">{{ r.nombres }} {{ r.apellidos }}</span>
                <span class="meta">{{ r.telefonoParcial }}</span>
                @if (r.proximaCita) { <span class="meta">Próxima cita: {{ fecha(r.proximaCita.inicio) }}</span> }
              </a>
            </li>
          }
        </ul>
      }
    }
  `,
})
export class BuscadorPacientes {
  private readonly servicio = inject(PacientesService);
  protected readonly minimo = MIN_BUSQUEDA;
  protected readonly termino = new FormControl('', { nonNullable: true });
  protected readonly vista = signal<Vista>('inicial');
  protected readonly resultados = signal<ResultadoBusqueda[]>([]);
  protected readonly error = signal('');
  protected readonly anuncio = signal('');
  protected readonly fecha = fechaHora;
  private pedido = 0;

  constructor() {
    this.termino.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => void this.buscar());
  }

  protected async buscar(): Promise<void> {
    const q = this.termino.value.trim().slice(0, MAX_BUSQUEDA);
    const n = ++this.pedido;
    if (q.length < MIN_BUSQUEDA) {
      this.resultados.set([]);
      this.anuncio.set('');
      this.vista.set('inicial');
      return;
    }
    this.vista.set('cargando');
    try {
      const r = await this.servicio.buscar(q);
      if (n !== this.pedido) return;
      this.resultados.set(r);
      this.anuncio.set(r.length === 1 ? '1 resultado' : `${r.length} resultados`);
      this.vista.set(r.length ? 'resultados' : 'vacio');
    } catch (e) {
      if (n !== this.pedido) return;
      this.error.set(mensajeErrorExpediente(e));
      this.anuncio.set('');
      this.vista.set('error');
    }
  }
}
