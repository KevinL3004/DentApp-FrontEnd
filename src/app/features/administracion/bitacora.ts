import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { AuditoriaService, FiltroAuditoria, RegistroAuditoria } from '../../core/auditoria/auditoria.service';
import { leerError, mensajeError } from '../../core/http/api-error';
import { UsuarioDto } from '../../core/usuarios/usuarios.models';
import { UsuariosService } from '../../core/usuarios/usuarios.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { fechaHora } from '../../shared/util/fechas';

interface Evento { texto: string; alerta?: boolean }
export const EVENTOS: Record<string, Evento> = {
  LOGIN_EXITOSO: { texto: 'Inicio de sesión' },
  LOGIN_FALLIDO: { texto: 'Intento de inicio de sesión fallido' },
  CUENTA_BLOQUEADA: { texto: 'Cuenta bloqueada por intentos fallidos', alerta: true },
  MFA_CONFIGURADO: { texto: 'Verificación en dos pasos activada' },
  MFA_CODIGO_RECUPERACION_USADO: { texto: 'Usó un código de recuperación', alerta: true },
  MFA_RESTABLECIDO: { texto: 'Verificación en dos pasos restablecida' },
  LOGOUT: { texto: 'Cierre de sesión' },
  LOGOUT_TODAS: { texto: 'Cierre de sesión en todos los dispositivos' },
  SESION_CERRADA: { texto: 'Sesión cerrada desde «Mis sesiones»' },
  REFRESH_REUTILIZADO: { texto: 'Posible uso indebido de una sesión', alerta: true },
  PASSWORD_CAMBIADO: { texto: 'Cambio de contraseña' },
  PASSWORD_CAMBIO_FALLIDO: { texto: 'Intento fallido de cambio de contraseña' },
  PASSWORD_TEMPORAL_ASIGNADA: { texto: 'Contraseña temporal asignada' },
  USUARIO_CREADO: { texto: 'Usuario creado' },
  USUARIO_EDITADO: { texto: 'Usuario editado' },
  USUARIO_ROL_CAMBIADO: { texto: 'Rol de usuario cambiado' },
  USUARIO_DESACTIVADO: { texto: 'Usuario desactivado' },
  USUARIO_REACTIVADO: { texto: 'Usuario reactivado' },
  USUARIO_DESBLOQUEADO: { texto: 'Usuario desbloqueado' },
  ACCESO_DENEGADO: { texto: 'Acción no permitida', alerta: true },
};

const MOTIVOS: Record<string, string> = {
  PASSWORD_INCORRECTA: 'Contraseña incorrecta',
  MFA_INVALIDO: 'Código incorrecto',
  CODIGO_RECUPERACION_INVALIDO: 'Código incorrecto',
  PASSWORD_TEMPORAL_VENCIDA: 'Contraseña temporal vencida',
  USUARIO_DESACTIVADO: 'Usuario desactivado',
  CUENTA_BLOQUEADA: 'Cuenta bloqueada',
};

/** Detalle legible: solo se traducen motivos conocidos; nunca se vuelca el JSON ni datos tecleados. */
export function detalleDe(cambio: unknown): string {
  const motivo = (cambio as { motivo?: unknown } | null)?.motivo;
  return typeof motivo === 'string' ? (MOTIVOS[motivo] ?? '') : '';
}

class PaginadorEs extends MatPaginatorIntl {
  override itemsPerPageLabel = 'Registros por página';
  override nextPageLabel = 'Siguiente página';
  override previousPageLabel = 'Página anterior';
  override firstPageLabel = 'Primera página';
  override lastPageLabel = 'Última página';
  override getRangeLabel = (pagina: number, tamano: number, largo: number) => {
    if (largo === 0) return '0 de 0';
    const ini = pagina * tamano;
    return `${ini + 1} – ${Math.min(ini + tamano, largo)} de ${largo}`;
  };
}

@Component({
  selector: 'dentapp-bitacora',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatPaginatorModule, Aviso, Icon, State],
  providers: [{ provide: MatPaginatorIntl, useClass: PaginadorEs }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .filtros { display: grid; gap: var(--dentapp-space-3); grid-template-columns: 1fr; }
    @media (min-width: 768px) { .filtros { grid-template-columns: 1fr 1fr; } }
    @media (min-width: 1280px) { .filtros { grid-template-columns: repeat(4, 1fr); } }
    .evento { display: inline-flex; gap: var(--dentapp-space-1); align-items: center; }
    .evento dentapp-icon { color: var(--dentapp-warning); inline-size: 1.25rem; block-size: 1.25rem; }
    .desconocido { color: var(--dentapp-ink-muted); }
    .origen { color: var(--dentapp-ink-muted); font-size: 0.875rem; }
  `,
  template: `
    <div>
      <h1 class="titulo" tabindex="-1">Bitácora de accesos</h1>
      <p class="texto-suave">Registro de inicios de sesión y cambios de usuarios. Es de solo lectura y no se puede borrar.</p>

      <form [formGroup]="form" (ngSubmit)="aplicar()" role="search" novalidate #formulario>
        <div class="filtros">
          <mat-form-field appearance="outline">
            <mat-label>Desde</mat-label>
            <input matInput type="date" [formControl]="form.controls.desde" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Hasta</mat-label>
            <input matInput type="date" [formControl]="form.controls.hasta" />
            @if (rangoInvalido()) { <mat-error>La fecha final no puede ser anterior a la inicial.</mat-error> }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Usuario</mat-label>
            <mat-select [formControl]="form.controls.usuarioId">
              <mat-option value="">Todos</mat-option>
              @for (u of personas(); track u.id) { <mat-option [value]="u.id">{{ u.nombre }}{{ u.activo ? '' : ' (desactivado)' }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Evento</mat-label>
            <mat-select [formControl]="form.controls.accion">
              <mat-option value="">Todos</mat-option>
              @for (a of acciones(); track a) { <mat-option [value]="a">{{ etiqueta(a) }}</mat-option> }
            </mat-select>
          </mat-form-field>
        </div>
        @if (rangoInvalido()) { <dentapp-aviso kind="error" rol="alert">La fecha final no puede ser anterior a la inicial.</dentapp-aviso> }
        <div class="fila-acciones" style="margin-block: var(--dentapp-space-3)">
          <button mat-stroked-button type="submit">Aplicar filtros</button>
          <button mat-button type="button" (click)="limpiar()">Limpiar</button>
        </div>
      </form>

      @switch (estado()) {
        @case ('cargando') { <dentapp-state kind="loading" message="Cargando registros…" /> }
        @case ('error') {
          <dentapp-state kind="error" [message]="error()">
            @if (!sinAcceso()) { <button mat-stroked-button type="button" (click)="cargar()">Reintentar</button> }
          </dentapp-state>
        }
        @default {
          <h2 class="subtitulo" tabindex="-1" #resultados role="status">{{ resumen() }}</h2>
          @if (registros().length === 0) {
            <dentapp-state kind="empty" message="No hay registros con estos filtros.">
              <button mat-stroked-button type="button" (click)="limpiar()">Limpiar filtros</button>
            </dentapp-state>
          } @else {
            <table class="tabla">
              <caption class="sr-only">Registros de la bitácora, del más reciente al más antiguo</caption>
              <thead><tr><th scope="col">Fecha y hora</th><th scope="col">Persona</th><th scope="col">Evento</th><th scope="col">Detalle</th><th scope="col">Origen</th></tr></thead>
              <tbody>
                @for (r of registros(); track r.id) {
                  <tr>
                    <td><time [attr.datetime]="r.creadoEn">{{ fecha(r.creadoEn) }}</time></td>
                    <td data-etiqueta="Persona">{{ r.usuarioNombre || 'No identificada' }}</td>
                    <td data-etiqueta="Evento">
                      @if (evento(r.accion); as e) {
                        <span class="evento">@if (e.alerta) { <dentapp-icon name="warning" /> }{{ e.texto }}</span>
                      } @else { <span class="desconocido">{{ r.accion }}</span> }
                    </td>
                    <td data-etiqueta="Detalle">{{ detalle(r) }}</td>
                    <td class="origen">{{ r.cliente === 'WEB' ? 'Web' : r.cliente === 'MOVIL' ? 'Móvil' : '' }}{{ r.ip ? ' · ' + r.ip : '' }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <mat-paginator [length]="total()" [pageSize]="tamano()" [pageIndex]="pagina() - 1" [pageSizeOptions]="[20, 50, 100]" (page)="cambiarPagina($event)" />
          }
        }
      }
    </div>
  `,
})
export class Bitacora {
  private readonly servicio = inject(AuditoriaService);
  private readonly usuarios = inject(UsuariosService);
  private readonly injector = inject(Injector);
  private readonly resultados = viewChild<ElementRef<HTMLElement>>('resultados');

  protected readonly form = inject(NonNullableFormBuilder).group({ desde: [''], hasta: [''], usuarioId: [''], accion: [''] });
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly error = signal('');
  protected readonly sinAcceso = signal(false);
  protected readonly registros = signal<RegistroAuditoria[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly tamano = signal(20);
  protected readonly personas = signal<UsuarioDto[]>([]);
  protected readonly acciones = signal<string[]>(Object.keys(EVENTOS));
  protected readonly rangoInvalido = signal(false);
  protected readonly resumen = computed(() => {
    const t = this.total();
    if (t === 0) return 'Sin registros';
    const ini = (this.pagina() - 1) * this.tamano() + 1;
    return `Mostrando ${ini} a ${Math.min(ini + this.tamano() - 1, t)} de ${t} registros`;
  });

  protected readonly fecha = fechaHora;
  protected readonly evento = (a: string): Evento | undefined => EVENTOS[a];
  protected readonly etiqueta = (a: string) => EVENTOS[a]?.texto ?? a;
  protected readonly detalle = (r: RegistroAuditoria) => detalleDe(r.cambio);
  private filtroAplicado: Omit<FiltroAuditoria, 'pagina' | 'tamano'> = {};

  constructor() {
    void this.cargar();
    void this.usuarios.listar(true).then((r) => this.personas.set(r.items)).catch(() => undefined);
    void this.servicio.acciones().then((a) => a?.length && this.acciones.set(a));
  }

  protected aplicar(): void {
    const { desde, hasta, usuarioId, accion } = this.form.getRawValue();
    this.rangoInvalido.set(!!desde && !!hasta && hasta < desde);
    if (this.rangoInvalido()) return;
    this.filtroAplicado = { desde: desde || undefined, hasta: hasta || undefined, usuarioId: usuarioId || undefined, accion: accion || undefined };
    this.pagina.set(1);
    void this.cargar();
  }

  protected limpiar(): void {
    this.form.reset();
    this.rangoInvalido.set(false);
    this.filtroAplicado = {};
    this.pagina.set(1);
    void this.cargar();
  }

  protected cambiarPagina(ev: PageEvent): void {
    this.pagina.set(ev.pageIndex + 1);
    this.tamano.set(ev.pageSize);
    // El encabezado de resultados se vuelve a pintar al terminar la carga: se enfoca tras ese render.
    void this.cargar().then(() => afterNextRender(() => this.resultados()?.nativeElement.focus(), { injector: this.injector }));
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      const r = await this.servicio.listar({ ...this.filtroAplicado, pagina: this.pagina(), tamano: this.tamano() });
      this.registros.set(r.items);
      this.total.set(r.total);
      this.estado.set('listo');
    } catch (e) {
      const err = leerError(e);
      this.sinAcceso.set(err.status === 403);
      this.error.set(err.status === 403 ? 'No tienes acceso a esta sección.' : mensajeError(e));
      this.estado.set('error');
    }
  }
}
