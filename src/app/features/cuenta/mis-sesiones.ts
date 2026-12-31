import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { SesionDispositivo } from '../../core/auth/auth.models';
import { leerError, mensajeError } from '../../core/http/api-error';
import { Aviso } from '../../shared/aviso/aviso';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { DispositivosConfianza } from './dispositivos-confianza';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { nombreDispositivo } from '../../shared/util/dispositivo-nombre';
import { fechaHora, hace } from '../../shared/util/fechas';

@Component({
  selector: 'dentapp-mis-sesiones',
  imports: [MatCardModule, MatButtonModule, Icon, State, Aviso, DispositivosConfianza],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul { list-style: none; margin: 0 0 var(--dentapp-space-4); padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
    mat-card { padding: var(--dentapp-space-4); display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: center; justify-content: space-between; }
    .info { display: flex; gap: var(--dentapp-space-3); align-items: flex-start; min-inline-size: 0; }
    .info p { margin: 0; }
    .nombre { font-weight: 500; }
    .meta { color: var(--dentapp-ink-muted); font-size: 0.875rem; }
  `,
  template: `
    <div class="pagina">
      <h1 class="titulo" tabindex="-1" #titulo>Mis sesiones</h1>
      <p class="texto-suave">Estos son los lugares donde tu cuenta está abierta. Cierra los que no reconozcas.</p>
      @if (aviso()) { <dentapp-aviso kind="info" rol="status">{{ aviso() }}</dentapp-aviso> }
      @if (estado() === 'cargando') {
        <dentapp-state kind="loading" message="Cargando sesiones…" />
      } @else if (estado() === 'error') {
        <dentapp-state kind="error" [message]="error()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state>
      } @else {
        <ul>
          @for (s of sesiones(); track s.id) {
            <li>
              <mat-card appearance="outlined">
                <div class="info">
                  <dentapp-icon [name]="s.cliente === 'WEB' ? 'web' : 'phone_android'" />
                  <div>
                    <p class="nombre">{{ s.cliente === 'WEB' ? 'Navegador web' : 'App móvil' }} · {{ dispositivo(s) }}</p>
                    <p class="meta">Dirección IP: {{ s.ip || 'No disponible' }}</p>
                    <p class="meta">Inició: <time [attr.datetime]="s.creadoEn">{{ fechaHora(s.creadoEn) }}</time></p>
                    <p class="meta">Última actividad: <time [attr.datetime]="s.ultimaActividadEn" [title]="fechaHora(s.ultimaActividadEn)">{{ hace(s.ultimaActividadEn) }}</time></p>
                    @if (s.actual) { <span class="chip chip--ok"><dentapp-icon name="check_circle" /> Esta sesión</span> }
                  </div>
                </div>
                @if (!s.actual) {
                  <button mat-stroked-button class="btn-neutro" type="button" [attr.aria-label]="'Cerrar la sesión de ' + nombre(s)" (click)="cerrar(s)">Cerrar</button>
                }
              </mat-card>
            </li>
          }
        </ul>
        <div class="fila-acciones">
          <button mat-stroked-button type="button" (click)="cerrarEsta()">Cerrar sesión</button>
          <button mat-stroked-button class="btn-peligro" type="button" (click)="cerrarTodas()">Cerrar sesión en todos los dispositivos</button>
        </div>
      }
      <dentapp-dispositivos-confianza />
    </div>
  `,
})
export class MisSesiones {
  private readonly auth = inject(AuthService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly error = signal('');
  protected readonly aviso = signal<string | null>(null);
  protected readonly sesiones = signal<SesionDispositivo[]>([]);
  protected readonly fechaHora = fechaHora;
  protected readonly hace = (iso: string) => hace(iso);

  constructor() {
    void this.cargar();
  }

  protected readonly dispositivo = (s: SesionDispositivo) => nombreDispositivo(s.dispositivoNombre);

  protected nombre(s: SesionDispositivo): string {
    return `${s.cliente === 'WEB' ? 'Navegador web' : 'App móvil'}, ${nombreDispositivo(s.dispositivoNombre).toLowerCase()}`;
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      this.sesiones.set(await this.auth.listarSesiones());
      this.estado.set('listo');
    } catch (e) {
      this.error.set(mensajeError(e));
      this.estado.set('error');
    }
  }

  protected cerrar(s: SesionDispositivo): void {
    const ref = this.dialogo.open(Confirmar, {
      data: {
        titulo: '¿Cerrar esta sesión?',
        cuerpo: 'Quien la esté usando tendrá que iniciar sesión de nuevo.',
        accion: 'Cerrar sesión',
        ejecutar: async () => {
          try {
            await this.auth.cerrarOtraSesion(s.id);
          } catch (e) {
            if (leerError(e).status === 404) return 'ya-cerrada';
            throw e;
          }
          return 'cerrada';
        },
      },
    });
    ref.afterClosed().subscribe(async (r?: string) => {
      if (!r) return;
      this.aviso.set(r === 'ya-cerrada' ? 'Esa sesión ya estaba cerrada.' : null);
      if (r === 'cerrada') this.snack.open('Sesión cerrada.', undefined, { duration: 5000 });
      await this.cargar();
      this.titulo()?.nativeElement.focus();
    });
  }

  protected cerrarEsta(): void {
    void this.auth.cerrarSesion();
  }

  protected cerrarTodas(): void {
    this.dialogo.open(Confirmar, {
      data: {
        titulo: '¿Cerrar sesión en todos los dispositivos?',
        cuerpo: 'Incluye este. Tendrás que iniciar sesión de nuevo en cada uno.',
        accion: 'Cerrar todo',
        ejecutar: async () => {
          await this.auth.cerrarSesion(true);
          return true;
        },
      },
    });
  }
}
