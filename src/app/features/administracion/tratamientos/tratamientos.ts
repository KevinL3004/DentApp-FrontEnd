import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { mensajeErrorPlan } from '../../../core/pacientes/errores-plan';
import { Tratamiento } from '../../../core/pacientes/plan.models';
import { dineroApi } from '../../../core/pacientes/plan.util';
import { TratamientosService } from '../../../core/pacientes/tratamientos.service';
import { Confirmar } from '../../../shared/dialogos/confirmar';
import { Icon } from '../../../shared/state/icon';
import { State } from '../../../shared/state/state';
import { DatosTratamientoDialogo, ResultadoTratamientoDialogo, TratamientoDialogo } from './tratamiento-dialogo';

const NO_ENCONTRADO = 'Ese tratamiento ya no está disponible.';
const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Catálogo de tratamientos (solo DOCTOR y ENCARGADA). Nunca se borra: se desactiva. */
@Component({
  selector: 'dentapp-tratamientos',
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatMenuModule, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .cabecera { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); justify-content: space-between; align-items: center; margin-block-end: var(--dentapp-space-3); }
    .cabecera h1 { margin: 0; }
    .num { text-align: end; font-variant-numeric: tabular-nums; }
    table.tabla th.num { text-align: end; }
    .acciones { display: flex; gap: var(--dentapp-space-2); align-items: center; justify-content: flex-end; }
    .apagado { color: var(--dentapp-ink-muted); }
    @media (max-width: 767px) { .num, table.tabla th.num { text-align: start; } .acciones { justify-content: flex-start; } }
  `,
  template: `
    <div class="pagina">
      <div class="cabecera">
        <h1 class="titulo" tabindex="-1">Tratamientos</h1>
        <button mat-stroked-button type="button" (click)="nuevo()"><dentapp-icon name="add" /> Nuevo tratamiento</button>
      </div>
      <p class="texto-suave">Nombres y precios sugeridos que se usan al armar planes de tratamiento. Los tratamientos no se borran: se desactivan.</p>
      <p class="sr-only" role="status">{{ anuncio() }}</p>

      @switch (estado()) {
        @case ('cargando') { <dentapp-state kind="loading" message="Cargando tratamientos…" /> }
        @case ('error') {
          <dentapp-state kind="error" [message]="error()">
            <button mat-stroked-button type="button" (click)="cargar()">Reintentar</button>
          </dentapp-state>
        }
        @default {
          @if (items().length === 0) {
            <dentapp-state kind="empty" message="Todavía no hay tratamientos. Agrega el primero.">
              <button mat-stroked-button type="button" (click)="nuevo()">Nuevo tratamiento</button>
            </dentapp-state>
          } @else {
            <mat-form-field appearance="outline" class="buscar">
              <mat-label>Buscar tratamiento</mat-label>
              <input matInput type="search" autocomplete="off" [ngModel]="texto()" (ngModelChange)="texto.set($event)" />
            </mat-form-field>
            @if (visibles().length === 0) {
              <dentapp-state kind="empty" message="Ningún tratamiento coincide con la búsqueda.">
                <button mat-stroked-button type="button" (click)="texto.set('')">Quitar búsqueda</button>
              </dentapp-state>
            } @else {
              <table class="tabla">
                <caption class="sr-only">Tratamientos</caption>
                <thead>
                  <tr><th scope="col">Nombre</th><th scope="col" class="num">Precio sugerido (Q)</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr>
                </thead>
                <tbody>
                  @for (t of visibles(); track t.id) {
                    <tr [class.apagado]="!t.activo">
                      <td class="nombre">{{ t.nombre }}</td>
                      <td class="num" data-etiqueta="Precio sugerido">{{ precio(t) }}</td>
                      <td data-etiqueta="Estado">{{ t.activo ? 'Activo' : 'Inactivo' }}</td>
                      <td>
                        <div class="acciones">
                          <button mat-stroked-button type="button" class="btn-neutro" [id]="'editar-' + t.id" [attr.aria-label]="'Editar ' + t.nombre" (click)="editar(t)">Editar</button>
                          <button mat-icon-button type="button" [matMenuTriggerFor]="menu" [matMenuTriggerData]="{ t: t }" [attr.aria-label]="'Más acciones de ' + t.nombre"><dentapp-icon name="more_vert" /></button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          }
        }
      }
    </div>
    <mat-menu #menu="matMenu">
      <ng-template matMenuContent let-t="t">
        @if (t.activo) {
          <button mat-menu-item type="button" (click)="desactivar(t)">Desactivar</button>
        } @else {
          <button mat-menu-item type="button" (click)="activar(t)">Activar</button>
        }
      </ng-template>
    </mat-menu>
  `,
})
export class Tratamientos {
  private readonly servicio = inject(TratamientosService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly error = signal('');
  protected readonly items = signal<Tratamiento[]>([]);
  protected readonly texto = signal('');
  protected readonly anuncio = signal('');
  protected readonly precio = (t: Tratamiento) => dineroApi(t.precioSugerido);
  protected readonly visibles = computed(() => {
    const q = sinTildes(this.texto().trim());
    return q ? this.items().filter((t) => sinTildes(t.nombre).includes(q)) : this.items();
  });

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      this.items.set(await this.servicio.listar());
      this.estado.set('listo');
    } catch (e) {
      this.error.set(mensajeErrorPlan(e, { acceso: 'Solo doctor o encargada administran el catálogo.' }));
      this.estado.set('error');
    }
  }

  protected nuevo(): void {
    this.abrir({});
  }

  protected editar(t: Tratamiento): void {
    this.abrir({ tratamiento: t });
  }

  private abrir(datos: DatosTratamientoDialogo): void {
    this.dialogo
      .open<TratamientoDialogo, DatosTratamientoDialogo, ResultadoTratamientoDialogo>(TratamientoDialogo, { maxWidth: '560px', data: datos })
      .afterClosed()
      .subscribe((r) => void this.alCerrar(r, datos.tratamiento?.id));
  }

  private async alCerrar(r: ResultadoTratamientoDialogo | undefined, id: string | undefined): Promise<void> {
    if (!r) return;
    if (r === 'conflicto') {
      await this.cargar();
      this.snack.open('Otra persona modificó este tratamiento. Cargamos los datos nuevos; revisa y guarda de nuevo.', undefined, { duration: 8000 });
      return;
    }
    await this.refrescar();
    this.anuncio.set('Tratamiento guardado.');
    this.snack.open('Tratamiento guardado.', undefined, { duration: 5000 });
    // El foco vuelve a la fila editada (o al alta, que ya está en la lista).
    const destino = id ?? r.id;
    setTimeout(() => document.getElementById('editar-' + destino)?.focus());
  }

  /** Recarga la lista sin pasar por «cargando» (conserva el scroll y el filtro). */
  private async refrescar(): Promise<void> {
    try {
      this.items.set(await this.servicio.listar());
    } catch {
      // La lista anterior sigue visible; «Reintentar» queda disponible si el error persiste al recargar.
    }
  }

  protected desactivar(t: Tratamiento): void {
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        data: {
          titulo: `Desactivar ${t.nombre}`,
          cuerpo: 'Ya no aparecerá al armar planes nuevos. Los planes existentes no cambian.',
          accion: 'Desactivar',
          // Siempre con la versión más reciente conocida: tras un 409 la lista se refresca y el reintento usa la nueva.
          ejecutar: () => {
            const actual = this.items().find((x) => x.id === t.id) ?? t;
            return this.servicio.editar(actual.id, actual.version, { activo: false });
          },
          mensajeError: (e: unknown) => {
            void this.refrescar();
            return mensajeErrorPlan(e, { noEncontrado: NO_ENCONTRADO });
          },
        },
      })
      .afterClosed()
      .subscribe((r) => {
        if (r) void this.alCerrar(r as Tratamiento, t.id);
      });
  }

  protected async activar(t: Tratamiento): Promise<void> {
    try {
      const r = await this.servicio.editar(t.id, t.version, { activo: true });
      await this.alCerrar(r, t.id);
    } catch (e) {
      await this.refrescar();
      this.snack.open(mensajeErrorPlan(e, { noEncontrado: NO_ENCONTRADO }), undefined, { duration: 8000 });
    }
  }
}
