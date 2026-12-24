import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { leerError } from '../../core/http/api-error';
import { mensajeErrorExpediente } from '../../core/pacientes/errores-expediente';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { permisosExpediente, piezaFdiValida } from '../../core/pacientes/expediente.util';
import { Adenda, Nota, NotaConAdendas, Visibilidad } from '../../core/pacientes/pacientes.models';
import { NotasService } from '../../core/pacientes/notas.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { fechaDeIsoLocal, fechaHora } from '../../shared/util/fechas';
import { AdendaDialogo, NotaDialogo } from './nota-dialogos';

const VISIBILIDAD: Record<Visibilidad, { texto: string; icono: 'account_circle' | 'lock' | 'visibility' }> = {
  EQUIPO: { texto: 'Equipo', icono: 'account_circle' },
  SOLO_DOCTORES: { texto: 'Solo doctores', icono: 'lock' },
  COMPARTIDA: { texto: 'Compartida con el paciente', icono: 'visibility' },
};

/** Pestaña «Notas»: línea de tiempo clínica. D escribe (edición 24 h, adendas); E y A solo leen. */
@Component({
  selector: 'dentapp-notas-paciente',
  imports: [FormsModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatMenuModule, MatSelectModule, Aviso, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .barra { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: flex-start; margin-block-end: var(--dentapp-space-3); }
    .filtros { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: flex-start; flex: 1 1 320px; }
    .filtros mat-form-field { inline-size: 160px; }
    .lista { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--dentapp-space-3); }
    article { background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-4); }
    article h3 { margin: 0 0 var(--dentapp-space-2); font-size: 1rem; font-weight: 500; }
    .meta { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2) var(--dentapp-space-3); align-items: center; color: var(--dentapp-ink-muted); margin-block-end: var(--dentapp-space-2); }
    .comentario { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 var(--dentapp-space-3); color: var(--dentapp-ink); }
    .adendas { list-style: none; margin: 0 0 var(--dentapp-space-3); padding: 0 0 0 var(--dentapp-space-3); border-inline-start: 3px solid var(--dentapp-divider); display: grid; gap: var(--dentapp-space-2); }
    .acciones { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); align-items: center; }
    .ayuda { color: var(--dentapp-ink-muted); font-size: 0.875rem; margin: 0; }
  `,
  template: `
    <h2 class="subtitulo" tabindex="-1">Notas de evolución</h2>
    <div class="barra">
      <form class="filtros" role="search" aria-label="Filtrar notas" (ngSubmit)="aplicar()">
        <mat-form-field appearance="outline">
          <mat-label>Pieza FDI</mat-label>
          <input matInput inputmode="numeric" maxlength="2" [formControl]="fPieza" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Doctor</mat-label>
          <mat-select [formControl]="fDoctor" (selectionChange)="aplicar()">
            <mat-option value="">Todos</mat-option>
            @for (d of doctores(); track d.id) { <mat-option [value]="d.id">{{ d.nombre }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <button mat-stroked-button type="submit">Filtrar</button>
        @if (hayFiltros()) { <button mat-button type="button" (click)="quitarFiltros()">Quitar filtros</button> }
      </form>
      @if (permisos().escribirNotas) { <button mat-stroked-button type="button" (click)="nueva()">Nueva nota</button> }
    </div>
    @if (errorFiltro()) { <dentapp-aviso kind="error" rol="alert">{{ errorFiltro() }}</dentapp-aviso> }
    @if (!permisos().escribirNotas) { <p class="texto-suave">Solo el doctor escribe notas.</p> }
    <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>

    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') { <dentapp-state kind="error" [message]="mensaje()"><button mat-stroked-button type="button" (click)="cargar(true)">Reintentar</button></dentapp-state> }
      @default {
        @if (items().length === 0) {
          <dentapp-state kind="empty" [message]="hayFiltros() ? 'Ninguna nota coincide con los filtros.' : 'Todavía no hay notas.'" />
        }
        @if (aviso()) { <dentapp-aviso kind="info" rol="status">{{ aviso() }}</dentapp-aviso> }
        <ul class="lista">
          @for (it of items(); track it.nota.id) {
            <li>
              <article>
                <h3>Nota del {{ fechaLocal(it.nota.fechaAtencion) }}{{ it.nota.autor.nombre ? ', ' + it.nota.autor.nombre : '' }}</h3>
                <div class="meta">
                  <span class="chip"><dentapp-icon [name]="vis(it.nota.visibilidad).icono" /> {{ vis(it.nota.visibilidad).texto }}</span>
                  @if (it.nota.piezas.length) { <span>Piezas: {{ it.nota.piezas.join(', ') }}</span> }
                  @if (it.nota.presion) { <span>Presión {{ it.nota.presion.sistolica }}/{{ it.nota.presion.diastolica }}</span> }
                  @if (it.nota.pulso) { <span>Pulso {{ it.nota.pulso }}</span> }
                </div>
                <p class="comentario">{{ it.nota.comentario }}</p>
                @if (it.adendas.length) {
                  <ul class="adendas" [attr.aria-label]="'Adendas de la nota del ' + fechaLocal(it.nota.fechaAtencion)">
                    @for (a of it.adendas; track a.id) {
                      <li>
                        <div class="meta">
                          <span>Adenda · {{ fecha(a.creadoEn) }}{{ a.autor.nombre ? ' · ' + a.autor.nombre : '' }}</span>
                          <span class="chip"><dentapp-icon [name]="vis(a.visibilidad).icono" /> {{ vis(a.visibilidad).texto }}</span>
                        </div>
                        <p class="comentario">{{ a.texto }}</p>
                        @if (esAutor(it.nota)) {
                          @if (a.visibilidad === 'COMPARTIDA') {
                            <button mat-button type="button" (click)="dejarAdenda(a)">Dejar de compartir adenda</button>
                          } @else {
                            <button mat-button type="button" (click)="compartirAdenda(a)">Compartir adenda</button>
                          }
                        }
                      </li>
                    }
                  </ul>
                }
                @if (esAutor(it.nota)) {
                  <div class="acciones">
                    @if (it.nota.editable && it.nota.visibilidad !== 'COMPARTIDA') {
                      <button mat-stroked-button type="button" (click)="editar(it.nota)">Editar</button>
                    }
                    <button mat-stroked-button type="button" (click)="adenda(it.nota)">Agregar adenda</button>
                    <button mat-icon-button type="button" [matMenuTriggerFor]="menu" [matMenuTriggerData]="{ nota: it.nota }" [attr.aria-label]="'Más acciones de la nota del ' + fechaLocal(it.nota.fechaAtencion)"><dentapp-icon name="more_vert" /></button>
                  </div>
                  @if (it.nota.editable && it.nota.visibilidad !== 'COMPARTIDA') { <p class="ayuda">Editable hasta {{ fecha(it.nota.editableHasta) }}</p> }
                  @if (it.nota.visibilidad === 'COMPARTIDA') { <p class="ayuda">Para editarla o cambiar su visibilidad, primero deja de compartirla.</p> }
                }
              </article>
            </li>
          }
        </ul>
        @if (siguiente()) {
          <div class="fila-acciones" style="margin-block-start: 16px"><button mat-stroked-button type="button" [attr.aria-disabled]="cargandoMas()" (click)="cargar(false)">{{ cargandoMas() ? 'Cargando…' : 'Cargar más' }}</button></div>
        }
        @if (errorMas()) { <dentapp-aviso kind="error" rol="alert">{{ errorMas() }}</dentapp-aviso> }
      }
    }

    <mat-menu #menu="matMenu">
      <ng-template matMenuContent let-nota="nota">
        @if (nota.visibilidad !== 'COMPARTIDA') {
          <button mat-menu-item type="button" (click)="cambiarVisibilidad(nota)">Cambiar a {{ nota.visibilidad === 'EQUIPO' ? 'Solo doctores' : 'Equipo' }}</button>
          <button mat-menu-item type="button" (click)="compartir(nota)">Compartir con el paciente</button>
        } @else {
          <button mat-menu-item type="button" (click)="dejarDeCompartir(nota)">Dejar de compartir</button>
        }
      </ng-template>
    </mat-menu>
  `,
})
export class NotasPaciente {
  private readonly store = inject(ExpedienteStore);
  private readonly servicio = inject(NotasService);
  private readonly auth = inject(AuthService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly permisos = computed(() => permisosExpediente(this.auth.usuario()?.rol));
  protected readonly fechaLocal = fechaDeIsoLocal;
  protected readonly fecha = fechaHora;
  protected readonly vis = (v: Visibilidad) => VISIBILIDAD[v];

  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly mensaje = signal('');
  protected readonly items = signal<NotaConAdendas[]>([]);
  protected readonly siguiente = signal<string | null>(null);
  protected readonly cargandoMas = signal(false);
  protected readonly errorMas = signal('');
  protected readonly errorFiltro = signal('');
  protected readonly anuncio = signal('');
  protected readonly aviso = signal('');
  protected readonly fPieza = new FormControl('', { nonNullable: true });
  protected readonly fDoctor = new FormControl('', { nonNullable: true });
  private readonly filtroActivo = signal<{ pieza?: number; doctorId?: string }>({});
  private readonly conocidos = signal(new Map<string, string>());
  protected readonly doctores = computed(() => [...this.conocidos()].map(([id, nombre]) => ({ id, nombre })));
  protected readonly hayFiltros = computed(() => this.filtroActivo().pieza !== undefined || !!this.filtroActivo().doctorId);
  private pedido = 0;

  constructor() {
    effect(() => {
      if (this.store.id()) untracked(() => void this.cargar(true));
    });
  }

  protected esAutor(n: Nota): boolean {
    return this.permisos().escribirNotas && n.autor.id === this.auth.usuario()?.id;
  }

  protected aplicar(): void {
    this.errorFiltro.set('');
    const texto = this.fPieza.value.trim();
    const pieza = texto === '' ? undefined : Number(texto);
    if (pieza !== undefined && (!/^\d{2}$/.test(texto) || !piezaFdiValida(pieza))) {
      this.errorFiltro.set('Pieza no válida. Usa numeración FDI (11–48, 51–85).');
      return;
    }
    this.filtroActivo.set({ pieza, doctorId: this.fDoctor.value || undefined });
    void this.cargar(true);
  }

  protected quitarFiltros(): void {
    this.fPieza.setValue('');
    this.fDoctor.setValue('');
    this.errorFiltro.set('');
    this.filtroActivo.set({});
    void this.cargar(true);
  }

  /** `reiniciar`: primera página (o tras cambiar algo); si no, la siguiente con el cursor. */
  protected async cargar(reiniciar: boolean): Promise<void> {
    if (!reiniciar && this.cargandoMas()) return;
    const n = ++this.pedido;
    if (reiniciar && this.items().length === 0) this.estado.set('cargando');
    else this.cargandoMas.set(true);
    this.errorMas.set('');
    try {
      const f = this.filtroActivo();
      const r = await this.servicio.listar(this.store.id(), { ...f, cursor: reiniciar ? null : this.siguiente() });
      if (n !== this.pedido) return;
      this.items.update((l) => (reiniciar ? r.items : [...l, ...r.items]));
      this.siguiente.set(r.siguienteCursor);
      this.conocidos.update((m) => {
        const c = new Map(m);
        for (const it of r.items) if (it.nota.autor.nombre) c.set(it.nota.autor.id, it.nota.autor.nombre);
        return c;
      });
      this.estado.set('listo');
      if (!reiniciar) this.anuncio.set(`Se cargaron ${r.items.length} notas`);
    } catch (e) {
      if (n !== this.pedido) return;
      if (!reiniciar && leerError(e).codigo === 'CURSOR_INVALIDO') return void this.cargar(true);
      if (reiniciar) {
        this.mensaje.set(mensajeErrorExpediente(e));
        this.estado.set('error');
      } else this.errorMas.set(mensajeErrorExpediente(e));
    } finally {
      if (n === this.pedido) this.cargandoMas.set(false);
    }
  }

  // ---------- Acciones ----------

  private async tras(r: unknown, mensaje?: string): Promise<void> {
    if (r === undefined) return;
    if (mensaje) this.snack.open(mensaje, undefined, { duration: 5000 });
    await this.cargar(true);
  }

  protected nueva(): void {
    this.aviso.set('');
    this.dialogo
      .open(NotaDialogo, { maxWidth: '640px', data: { pacienteId: this.store.id() } })
      .afterClosed()
      .subscribe((r) => void this.tras(r, 'Nota guardada.'));
  }

  protected editar(nota: Nota): void {
    this.aviso.set('');
    this.dialogo
      .open(NotaDialogo, { maxWidth: '640px', data: { pacienteId: this.store.id(), nota, recargarNota: (id: string) => this.recargarNota(id) } })
      .afterClosed()
      .subscribe((r) => void this.tras(r, 'Nota guardada.'));
  }

  private async recargarNota(id: string): Promise<Nota | null> {
    await this.cargar(true);
    return this.items().find((i) => i.nota.id === id)?.nota ?? null;
  }

  protected adenda(nota: Nota): void {
    this.aviso.set('');
    this.dialogo
      .open(AdendaDialogo, { maxWidth: '560px', data: { notaId: nota.id } })
      .afterClosed()
      .subscribe((r) => void this.tras(r, 'Adenda guardada.'));
  }

  private confirmar(titulo: string, cuerpo: string, accion: string, ejecutar: () => Promise<unknown>, ok: string): void {
    this.aviso.set('');
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        data: { titulo, cuerpo, accion, ejecutar, mensajeError: (e: unknown) => mensajeErrorExpediente(e, { acceso: 'Solo el autor puede compartir esta nota.' }) },
      })
      .afterClosed()
      .subscribe(async (r) => {
        // Aun cancelado tras un error (p. ej. «ya estaba compartida»), la lista se actualiza.
        await this.cargar(true);
        if (r !== undefined) this.snack.open(ok, undefined, { duration: 5000 });
      });
  }

  /** Compartir exige el diálogo explícito; `confirmado: true` solo se envía desde aquí. */
  protected compartir(n: Nota): void {
    this.confirmar('¿Compartir con el paciente?', 'Esta nota será visible para el paciente en su portal. ¿Compartirla?', 'Compartir', () => this.servicio.compartir(n.id, n.version), 'Nota compartida.');
  }

  protected dejarDeCompartir(n: Nota): void {
    this.confirmar('¿Dejar de compartir?', 'La nota volverá a ser solo para doctores.', 'Dejar de compartir', () => this.servicio.dejarDeCompartir(n.id, n.version), 'La nota ya no está compartida.');
  }

  protected compartirAdenda(a: Adenda): void {
    this.confirmar('¿Compartir adenda?', 'Esta adenda será visible para el paciente en su portal si la nota también está compartida. ¿Compartirla?', 'Compartir', () => this.servicio.compartirAdenda(a.id), 'Adenda compartida.');
  }

  protected dejarAdenda(a: Adenda): void {
    this.confirmar('¿Dejar de compartir la adenda?', 'El paciente dejará de ver esta adenda.', 'Dejar de compartir', () => this.servicio.dejarDeCompartirAdenda(a.id), 'La adenda ya no está compartida.');
  }

  protected async cambiarVisibilidad(n: Nota): Promise<void> {
    this.aviso.set('');
    try {
      await this.servicio.editar(n.id, n.version, { visibilidad: n.visibilidad === 'EQUIPO' ? 'SOLO_DOCTORES' : 'EQUIPO' });
      this.snack.open('Visibilidad actualizada.', undefined, { duration: 5000 });
    } catch (e) {
      this.aviso.set(mensajeErrorExpediente(e));
    }
    await this.cargar(true);
  }
}
