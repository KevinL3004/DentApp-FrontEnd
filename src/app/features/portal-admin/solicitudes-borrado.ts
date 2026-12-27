import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { crearCargaAdmin } from '../../core/portal-admin/carga-admin';
import { SolicitudBorrado } from '../../core/portal-admin/portal-admin.models';
import { mensajeAdmin } from '../../core/portal-admin/portal-admin-errores';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { fechaHora12, nombreCompleto } from '../../core/portal-admin/portal-admin.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { State } from '../../shared/state/state';
import { AccionPortalDialogo, DatosAccionPortal, ResultadoAccionPortal } from './accion-dialogo';

/**
 * Solicitudes de borrado de cuenta pedidas desde la web pública (solo DOCTOR y ENCARGADA, `rolGuard` en la ruta). El API busca, entre las
 * cuentas enlazadas a esta clínica, las que coinciden con el celular o correo pedido; el personal verifica la identidad y ejecuta o descarta.
 * El expediente clínico se conserva siempre.
 */
@Component({
  selector: 'dentapp-portal-solicitudes-borrado',
  imports: [MatButtonModule, Aviso, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-4); }
    li { background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-4); }
    h2 { margin: 0 0 var(--dentapp-space-2); }
    .cuenta { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2) var(--dentapp-space-4); align-items: center; justify-content: space-between; margin-block-end: var(--dentapp-space-2); }
    .cuenta p { margin: 0; overflow-wrap: anywhere; }
    dentapp-aviso { margin-block-end: var(--dentapp-space-3); }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Borrado de cuentas</h1>
    <p class="texto-suave">Personas que pidieron borrar su cuenta del portal. Verifica su identidad antes de ejecutar. El expediente clínico se conserva en la clínica.</p>
    @if (aviso()) { <dentapp-aviso [kind]="avisoError() ? 'error' : 'success'" [rol]="avisoError() ? 'alert' : 'status'">{{ aviso() }}</dentapp-aviso> }
    @switch (carga.estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="carga.mensaje()">
          <button mat-stroked-button type="button" [disabled]="carga.espera.restante() > 0" (click)="carga.cargar()">
            Reintentar @if (carga.espera.restante() > 0) { <span aria-live="polite">({{ carga.espera.restante() }} s)</span> }
          </button>
        </dentapp-state>
      }
      @default {
        @if (lista().length === 0) {
          <dentapp-state kind="empty" message="No hay solicitudes de borrado." />
        } @else {
          <ul>
            @for (s of lista(); track s.id) {
              <li>
                <h2 class="subtitulo">Solicitud del {{ fecha(s.creadoEn) }}</h2>
                @if (s.cuentasCoincidentes.length === 0) {
                  <p class="texto-suave">No encontramos una cuenta con ese dato en esta clínica. Puedes descartar la solicitud.</p>
                }
                @for (c of s.cuentasCoincidentes; track c.cuentaId) {
                  <div class="cuenta">
                    <p>{{ nombre(c) }} · {{ c.celularParcial ?? 'sin celular' }}</p>
                    <button mat-stroked-button type="button" class="btn-peligro" [disabled]="ocupado()" [attr.aria-label]="'Borrar la cuenta de ' + nombre(c)" (click)="ejecutar(s, c.cuentaId)">Borrar esta cuenta</button>
                  </div>
                }
                <button mat-button type="button" [disabled]="ocupado()" (click)="descartar(s)">Descartar solicitud</button>
              </li>
            }
          </ul>
        }
      }
    }
  `,
})
export class PortalSolicitudesBorrado {
  private readonly servicio = inject(PortalAdminService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  protected readonly carga = crearCargaAdmin(() => this.servicio.solicitudesBorrado());
  protected readonly lista = computed<SolicitudBorrado[]>(() => this.carga.datos() ?? []);
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal('');
  protected readonly avisoError = signal(false);
  protected readonly fecha = fechaHora12;
  protected readonly nombre = nombreCompleto;

  constructor() {
    void this.carga.cargar();
  }

  private terminar(r: ResultadoAccionPortal, exito: string): void {
    this.ocupado.set(false);
    if (r === true) {
      this.avisoError.set(false);
      this.aviso.set('');
      this.snack.open(exito, undefined, { duration: 5000 });
      void this.carga.cargar(true);
    } else if (r) {
      this.avisoError.set(true);
      this.aviso.set(r.recargar);
      void this.carga.cargar(true);
    }
  }

  protected ejecutar(s: SolicitudBorrado, cuentaId: string): void {
    this.ocupado.set(true);
    const datos: DatosAccionPortal = {
      titulo: 'Borrar cuenta del portal',
      cuerpo: 'Se borrará el acceso de esta persona al portal y sus avisos. El expediente clínico se conserva en la clínica.',
      metodo: true,
      accion: 'Borrar cuenta',
      destructiva: true,
      limiteAcceso: true,
      ejecutar: (v) => this.servicio.ejecutarBorrado(s.id, cuentaId, v.metodo!),
    };
    this.dialogo
      .open<AccionPortalDialogo, DatosAccionPortal, ResultadoAccionPortal>(AccionPortalDialogo, { maxWidth: '520px', data: datos })
      .afterClosed()
      .subscribe((r) => this.terminar(r, 'Cuenta borrada.'));
  }

  protected descartar(s: SolicitudBorrado): void {
    this.ocupado.set(true);
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        data: {
          titulo: 'Descartar solicitud',
          cuerpo: 'La solicitud se cierra sin borrar ninguna cuenta.',
          accion: 'Descartar',
          ejecutar: async () => {
            await this.servicio.descartarBorrado(s.id);
            return true;
          },
          mensajeError: (e: unknown) => mensajeAdmin(e, { accion: true }),
        },
      })
      .afterClosed()
      .subscribe((r) => this.terminar(r === true ? true : undefined, 'Solicitud descartada.'));
  }
}
