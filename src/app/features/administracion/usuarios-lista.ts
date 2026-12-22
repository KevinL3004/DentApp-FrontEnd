import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { NOMBRE_ROL, Rol } from '../../core/auth/auth.models';
import { leerError, mensajeError } from '../../core/http/api-error';
import { UsuarioDto } from '../../core/usuarios/usuarios.models';
import { UsuariosService } from '../../core/usuarios/usuarios.service';
import { Confirmar, DatosConfirmar } from '../../shared/dialogos/confirmar';
import { PasswordTemporalDialogo } from '../../shared/dialogos/password-temporal';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { puedeGestionar } from '../../core/auth/politica-roles';
import { ChipEstado, chipsDe } from './usuario-estado';

type FiltroEstado = 'activos' | 'desactivados' | 'todos';
const TAMANO = 100;
const noDisponible = (e: unknown) => (leerError(e).status === 404 ? 'Ese usuario ya no está disponible.' : null);

@Component({
  selector: 'dentapp-usuarios-lista',
  imports: [
    NgTemplateOutlet, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatChipsModule,
    MatMenuModule, MatExpansionModule, MatPaginatorModule, Icon, State,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .cabecera { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); justify-content: space-between; align-items: center; margin-block-end: var(--dentapp-space-4); }
    .cabecera h1 { margin: 0; }
    .filtros { display: grid; gap: var(--dentapp-space-3); grid-template-columns: 1fr; align-items: start; }
    @media (min-width: 768px) { .filtros { grid-template-columns: 2fr 1fr 1fr; } .filtros .span { grid-column: 1 / -1; } }
    .persona { font-weight: 500; }
    .correo { color: var(--dentapp-ink-muted); overflow-wrap: anywhere; }
    .apagado { color: var(--dentapp-ink-muted); }
    .ayuda-menu { display: block; font-size: 0.75rem; color: var(--dentapp-ink-muted); }
    .accion-celda { text-align: end; }
    @media (max-width: 767px) { .accion-celda { text-align: start; } }
  `,
  template: `
    <div class="pagina">
      <div class="cabecera">
        <h1 class="titulo" tabindex="-1">Usuarios</h1>
        <a mat-stroked-button routerLink="nuevo"><dentapp-icon name="add" /> Nuevo usuario</a>
      </div>

      <ng-template #filtros>
        <div class="filtros" role="search">
          <mat-form-field appearance="outline">
            <mat-label>Buscar por nombre o correo</mat-label>
            <input matInput type="search" autocomplete="off" [value]="texto()" (input)="alEscribir($event)" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Rol</mat-label>
            <mat-select [value]="rol()" (selectionChange)="rol.set($event.value)">
              <mat-option value="">Todos</mat-option>
              @if (esDoctor()) { <mat-option value="DOCTOR">Doctor</mat-option><mat-option value="ASISTENTE_ENCARGADA">Encargada</mat-option> }
              <mat-option value="ASISTENTE">Asistente</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Estado</mat-label>
            <mat-select [value]="estadoFiltro()" (selectionChange)="cambiarEstado($event.value)">
              <mat-option value="activos">Activos</mat-option>
              <mat-option value="desactivados">Desactivados</mat-option>
              <mat-option value="todos">Todos</mat-option>
            </mat-select>
          </mat-form-field>
          <div class="span fila-acciones">
            <mat-chip-listbox multiple aria-label="Filtros rápidos">
              <mat-chip-option [selected]="soloBloqueados()" (selectionChange)="soloBloqueados.set($event.selected)">Bloqueados</mat-chip-option>
              <mat-chip-option [selected]="soloSinMfa()" (selectionChange)="soloSinMfa.set($event.selected)">Sin MFA activo</mat-chip-option>
            </mat-chip-listbox>
            @if (hayFiltros()) { <button mat-button type="button" (click)="limpiar()">Limpiar filtros</button> }
          </div>
        </div>
      </ng-template>

      @if (ancho()) {
        <ng-container [ngTemplateOutlet]="filtros" />
      } @else {
        <mat-expansion-panel>
          <mat-expansion-panel-header><mat-panel-title>Filtros ({{ filtrosActivos() }})</mat-panel-title></mat-expansion-panel-header>
          <ng-container [ngTemplateOutlet]="filtros" />
        </mat-expansion-panel>
      }

      @switch (estado()) {
        @case ('cargando') { <dentapp-state kind="loading" message="Cargando usuarios…" /> }
        @case ('error') {
          <dentapp-state kind="error" [message]="error()">
            @if (!sinAcceso()) { <button mat-stroked-button type="button" (click)="cargar()">Reintentar</button> }
          </dentapp-state>
        }
        @default {
          <p class="texto-suave" role="status">{{ resumen() }}</p>
          @if (visibles().length === 0) {
            <dentapp-state kind="empty" [message]="vacio()">
              @if (hayFiltros()) { <button mat-stroked-button type="button" (click)="limpiar()">Limpiar filtros</button> }
            </dentapp-state>
          } @else {
            <table class="tabla">
              <caption class="sr-only">Usuarios de la clínica</caption>
              <thead><tr><th scope="col">Nombre</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
              <tbody>
                @for (u of visibles(); track u.id) {
                  <tr [class.apagado]="!u.activo">
                    <td>
                      <span class="persona">{{ u.nombre }}</span>
                      @if (esYo(u)) { <span class="chip"><dentapp-icon name="account_circle" /> Eres tú</span> }
                      <br /><span class="correo">{{ u.correo }}</span>
                    </td>
                    <td data-etiqueta="Rol">{{ nombreRol(u.rol) }}</td>
                    <td>
                      <span class="chips">
                        @for (c of chips(u); track c.texto) { <span class="chip" [class]="'chip ' + c.clase"><dentapp-icon [name]="c.icono" /> {{ c.texto }}</span> }
                      </span>
                    </td>
                    <td class="accion-celda">
                      @if (esYo(u) || puedeGestionar(miRol(), u.rol)) {
                      <button mat-icon-button type="button" [id]="'acciones-' + u.id" [attr.aria-label]="'Acciones de ' + u.nombre"
                        [matMenuTriggerFor]="menu" [matMenuTriggerData]="{ u: u }"><dentapp-icon name="more_vert" /></button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            @if (total() > tamano) {
              <mat-paginator [length]="total()" [pageSize]="tamano" [pageIndex]="pagina() - 1" [hidePageSize]="true" (page)="cambiarPagina($event)" />
            }
          }
        }
      }

      <mat-menu #menu="matMenu">
        <ng-template matMenuContent let-u="u">
          @if (u.activo) {
            <a mat-menu-item [routerLink]="['/administracion/usuarios', u.id, 'editar']">Editar</a>
            @if (!esYo(u)) {
              @if (u.bloqueado) { <button mat-menu-item type="button" (click)="desbloquear(u)">Desbloquear</button> }
              <button mat-menu-item type="button" (click)="passwordTemporal(u)">Asignar contraseña temporal</button>
              <button mat-menu-item type="button" [disabled]="!u.mfaActivo" (click)="restablecerMfa(u)">
                Restablecer verificación en dos pasos
                @if (!u.mfaActivo) { <span class="ayuda-menu">Aún no configuró la verificación</span> }
              </button>
              <button mat-menu-item type="button" (click)="desactivar(u)">Desactivar</button>
            }
          } @else {
            <button mat-menu-item type="button" (click)="reactivar(u)">Reactivar</button>
          }
        </ng-template>
      </mat-menu>
    </div>
  `,
})
export class UsuariosLista {
  private readonly usuarios = inject(UsuariosService);
  private readonly auth = inject(AuthService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  protected readonly ancho = toSignal(inject(BreakpointObserver).observe('(min-width: 768px)').pipe(map((r) => r.matches)), { initialValue: true });

  protected readonly tamano = TAMANO;
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly error = signal('');
  protected readonly sinAcceso = signal(false);
  protected readonly lista = signal<UsuarioDto[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);

  protected readonly texto = signal('');
  protected readonly rol = signal<Rol | ''>('');
  protected readonly estadoFiltro = signal<FiltroEstado>('activos');
  protected readonly soloBloqueados = signal(false);
  protected readonly soloSinMfa = signal(false);

  protected readonly esDoctor = computed(() => this.auth.usuario()?.rol === 'DOCTOR');
  protected readonly hayFiltros = computed(
    () => !!this.texto() || !!this.rol() || this.estadoFiltro() !== 'activos' || this.soloBloqueados() || this.soloSinMfa(),
  );
  protected readonly filtrosActivos = computed(
    () => [this.texto(), this.rol(), this.estadoFiltro() !== 'activos', this.soloBloqueados(), this.soloSinMfa()].filter(Boolean).length,
  );

  protected readonly visibles = computed(() => {
    const t = this.texto().trim().toLowerCase();
    return this.lista().filter((u) => {
      if (t && !u.nombre.toLowerCase().includes(t) && !u.correo.toLowerCase().includes(t)) return false;
      if (this.rol() && u.rol !== this.rol()) return false;
      if (this.estadoFiltro() === 'desactivados' && u.activo) return false;
      if (this.estadoFiltro() === 'activos' && !u.activo) return false;
      if (this.soloBloqueados() && !(u.activo && u.bloqueado)) return false;
      if (this.soloSinMfa() && !(u.activo && !u.mfaActivo)) return false;
      return true;
    });
  });
  protected readonly resumen = computed(() => {
    const n = this.visibles().length;
    return n === 1 ? '1 usuario' : `${n} usuarios`;
  });
  protected readonly vacio = computed(() =>
    this.hayFiltros()
      ? 'No hay usuarios con estos filtros.'
      : 'Todavía no hay asistentes. Crea el primero con «Nuevo usuario».',
  );

  constructor() {
    void this.cargar();
  }

  protected readonly puedeGestionar = puedeGestionar;
  protected readonly miRol = computed(() => this.auth.usuario()?.rol);
  private peticion = 0;
  protected esYo = (u: UsuarioDto) => u.id === this.auth.usuario()?.id;
  protected nombreRol = (r: Rol) => NOMBRE_ROL[r];
  protected chips = (u: UsuarioDto): ChipEstado[] => chipsDe(u);

  protected alEscribir(ev: Event): void {
    this.texto.set((ev.target as HTMLInputElement).value);
  }

  protected limpiar(): void {
    this.texto.set('');
    this.rol.set('');
    this.soloBloqueados.set(false);
    this.soloSinMfa.set(false);
    this.cambiarEstado('activos');
  }

  protected cambiarEstado(valor: FiltroEstado): void {
    const recarga = (valor === 'activos') !== (this.estadoFiltro() === 'activos');
    this.estadoFiltro.set(valor);
    if (recarga) {
      this.pagina.set(1);
      void this.cargar();
    }
  }

  protected cambiarPagina(ev: PageEvent): void {
    this.pagina.set(ev.pageIndex + 1);
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    const n = ++this.peticion;
    this.estado.set('cargando');
    try {
      const r = await this.usuarios.listar(this.estadoFiltro() !== 'activos', this.pagina(), TAMANO);
      if (n !== this.peticion) return; // respuesta obsoleta: ya hay una petición más nueva
      this.lista.set(r.items);
      this.total.set(r.total);
      this.estado.set('listo');
    } catch (e) {
      if (n !== this.peticion) return;
      const err = leerError(e);
      this.sinAcceso.set(err.status === 403);
      this.error.set(err.status === 403 ? 'No tienes acceso a esta sección.' : mensajeError(e));
      this.estado.set('error');
    }
  }

  // ---------- Acciones ----------

  private confirmar<T>(u: UsuarioDto, datos: Omit<DatosConfirmar<T>, 'mensajeError'>, exito: string, alTerminar?: (r: T) => void): void {
    this.dialogo
      .open(Confirmar, { data: { ...datos, mensajeError: noDisponible } satisfies DatosConfirmar<T>, maxWidth: '480px', autoFocus: false, restoreFocus: false })
      .afterClosed()
      .subscribe(async (r?: T) => {
        if (r === undefined) {
          document.getElementById('acciones-' + u.id)?.focus();
          return;
        }
        await this.cargar();
        if (exito) this.snack.open(exito, undefined, { duration: 5000 });
        if (alTerminar) alTerminar(r);
        else setTimeout(() => (document.getElementById('acciones-' + u.id) ?? document.querySelector<HTMLElement>('h1'))?.focus());
      });
  }

  protected desactivar(u: UsuarioDto): void {
    this.confirmar(u, {
      titulo: `¿Desactivar a ${u.nombre}?`,
      cuerpo: 'No podrá entrar a DentApp y se cerrarán sus sesiones ahora mismo. Su historial se conserva. Podrás reactivarlo cuando quieras.',
      accion: 'Desactivar',
      destructiva: true,
      ejecutar: async () => (await this.usuarios.desactivar(u.id), true),
    }, 'Usuario desactivado.');
  }

  protected reactivar(u: UsuarioDto): void {
    this.confirmar(u, {
      titulo: `¿Reactivar a ${u.nombre}?`,
      cuerpo: 'Podrá volver a iniciar sesión con su contraseña.',
      accion: 'Reactivar',
      ejecutar: async () => (await this.usuarios.reactivar(u.id), true),
    }, 'Usuario reactivado.');
  }

  protected desbloquear(u: UsuarioDto): void {
    this.confirmar(u, {
      titulo: `¿Desbloquear a ${u.nombre}?`,
      cuerpo: 'Podrá intentar entrar de nuevo ahora. Si olvidó su contraseña, asígnale una temporal.',
      accion: 'Desbloquear',
      ejecutar: async () => (await this.usuarios.desbloquear(u.id), true),
    }, 'Usuario desbloqueado.');
  }

  protected restablecerMfa(u: UsuarioDto): void {
    this.confirmar(u, {
      titulo: `¿Restablecer la verificación en dos pasos de ${u.nombre}?`,
      cuerpo: 'Se cerrarán sus sesiones. Al volver a entrar configurará de nuevo su app autenticadora y recibirá códigos de recuperación nuevos. Hazlo solo si perdió su teléfono y confirmaste que es la persona.',
      casilla: 'Confirmé que es la persona',
      accion: 'Restablecer',
      destructiva: true,
      ejecutar: async () => (await this.usuarios.restablecerMfa(u.id), true),
    }, `Verificación restablecida. ${u.nombre} la configurará al entrar.`);
  }

  protected passwordTemporal(u: UsuarioDto): void {
    this.confirmar(u, {
      titulo: `¿Dar una contraseña temporal a ${u.nombre}?`,
      cuerpo: 'Su contraseña actual dejará de funcionar y se cerrarán sus sesiones. Tendrás que entregarle la nueva.',
      casilla: 'Confirmé que es la persona',
      accion: 'Crear contraseña temporal',
      ejecutar: () => this.usuarios.passwordTemporal(u.id),
    }, '', (r) => {
      this.dialogo.open(PasswordTemporalDialogo, {
        disableClose: true,
        maxWidth: '520px',
        data: { nombre: u.nombre, password: r.passwordTemporal, venceEn: r.passwordTemporalExpiraEn },
      });
    });
  }
}
