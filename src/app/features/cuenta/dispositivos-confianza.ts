import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { DispositivoConfianza } from '../../core/auth/auth.models';
import { leerError, mensajeError } from '../../core/http/api-error';
import { Aviso } from '../../shared/aviso/aviso';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { fechaCorta, fechaHora } from '../../shared/util/fechas';

export const TEXTO_QUITADO = 'Dispositivo quitado.';
export const TEXTO_YA_QUITADO = 'Ese dispositivo ya no estaba en la lista.';
export const TEXTO_ERROR_QUITAR = 'No se pudo quitar. Inténtalo de nuevo.';

/** «Dispositivos de confianza» de Mis sesiones: dónde no se pide el código de verificación hasta por 90 días. */
@Component({
  selector: 'dentapp-dispositivos-confianza',
  imports: [MatCardModule, MatButtonModule, Icon, State, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; margin-block-start: var(--dentapp-space-6); }
    h2 { margin: 0 0 var(--dentapp-space-2); font-size: 1.25rem; line-height: 1.75rem; font-weight: 500; }
    ul { list-style: none; margin: 0 0 var(--dentapp-space-4); padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
    mat-card { padding: var(--dentapp-space-4); display: flex; flex-direction: row; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: center; justify-content: space-between; }
    .info { display: flex; gap: var(--dentapp-space-3); align-items: flex-start; min-inline-size: 0; flex: 1 1 16rem; }
    button { margin-inline-start: auto; }
    .info p { margin: 0; overflow-wrap: anywhere; }
    .nombre { font-weight: 500; }
    .meta { color: var(--dentapp-ink-muted); font-size: 0.875rem; }
  `,
  template: `
    <section aria-labelledby="dispositivos-titulo">
      <h2 id="dispositivos-titulo" tabindex="-1" #titulo>Dispositivos de confianza</h2>
      <p class="texto-suave">
        En estos dispositivos no se te pide el código de verificación hasta por 90 días. Quita un dispositivo si ya no lo usas o si lo perdiste.
      </p>
      @if (aviso()) { <dentapp-aviso kind="info" rol="status">{{ aviso() }}</dentapp-aviso> }
      @if (estado() === 'cargando') {
        <dentapp-state kind="loading" message="Cargando dispositivos…" />
      } @else if (estado() === 'error') {
        <dentapp-state kind="error" [message]="error()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state>
      } @else if (dispositivos().length === 0) {
        <p class="texto-suave">No tienes dispositivos de confianza.</p>
      } @else {
        <ul>
          @for (d of dispositivos(); track d.id) {
            <li>
              <mat-card appearance="outlined">
                <div class="info">
                  <dentapp-icon [name]="d.cliente === 'WEB' ? 'web' : 'phone_android'" />
                  <div>
                    <p class="nombre">{{ d.cliente === 'WEB' ? 'Web' : 'Móvil' }} · {{ nombre(d) }}</p>
                    @if (d.ultimoUsoEn) {
                      <p class="meta">Último uso: <time [attr.datetime]="d.ultimoUsoEn">{{ fechaHora(d.ultimoUsoEn) }}</time></p>
                    }
                    <p class="meta">Vence: <time [attr.datetime]="d.expiraEn">{{ fechaCorta(d.expiraEn) }}</time></p>
                    @if (d.actual) { <span class="chip chip--ok"><dentapp-icon name="check_circle" /> Este dispositivo</span> }
                  </div>
                </div>
                <button mat-button class="btn-neutro" type="button" [attr.aria-label]="'Quitar dispositivo ' + nombre(d)" (click)="quitar(d)">Quitar</button>
              </mat-card>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class DispositivosConfianza {
  private readonly auth = inject(AuthService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly error = signal('');
  protected readonly aviso = signal<string | null>(null);
  protected readonly dispositivos = signal<DispositivoConfianza[]>([]);
  protected readonly fechaCorta = fechaCorta;
  protected readonly fechaHora = fechaHora;
  /** Respuestas viejas (carga lenta + otra carga) no pisan a la última. */
  private turno = 0;

  constructor() {
    void this.cargar();
  }

  protected nombre(d: DispositivoConfianza): string {
    return d.descripcion?.trim() || 'Dispositivo sin nombre';
  }

  protected async cargar(): Promise<void> {
    const mio = ++this.turno;
    this.estado.set('cargando');
    try {
      const lista = await this.auth.listarDispositivos();
      if (mio !== this.turno) return;
      this.dispositivos.set(lista);
      this.estado.set('listo');
    } catch (e) {
      if (mio !== this.turno) return;
      this.error.set(mensajeError(e));
      this.estado.set('error');
    }
  }

  protected quitar(d: DispositivoConfianza): void {
    const ref = this.dialogo.open(Confirmar, {
      data: {
        titulo: '¿Quitar este dispositivo?',
        cuerpo: 'La próxima vez que inicies sesión desde ahí se te pedirá el código de verificación.',
        accion: 'Quitar',
        ejecutar: async () => {
          try {
            await this.auth.quitarDispositivo(d.id);
          } catch (e) {
            if (leerError(e).status === 404) return 'ya-quitado';
            throw e;
          }
          return 'quitado';
        },
        mensajeError: () => TEXTO_ERROR_QUITAR,
      },
    });
    ref.afterClosed().subscribe(async (r?: string) => {
      if (!r) return;
      this.aviso.set(r === 'ya-quitado' ? TEXTO_YA_QUITADO : null);
      if (r === 'quitado') this.snack.open(TEXTO_QUITADO, undefined, { duration: 5000 });
      await this.cargar();
      this.titulo()?.nativeElement.focus();
    });
  }
}
