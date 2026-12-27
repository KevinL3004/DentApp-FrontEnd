import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { crearCargaAdmin } from '../../core/portal-admin/carga-admin';
import { AccesoPortal as Acceso, MotivoRevocar } from '../../core/portal-admin/portal-admin.models';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { TEXTO_RELACION, permisosPortalAdmin } from '../../core/portal-admin/portal-admin.util';
import { fechaCorta } from '../../shared/util/fechas';
import { Aviso } from '../../shared/aviso/aviso';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { AccionPortalDialogo, DatosAccionPortal, ResultadoAccionPortal } from './accion-dialogo';
import { DatosPasswordTemporalPortal, PasswordTemporalPortalDialogo, configPasswordTemporal } from './password-temporal-portal';

/**
 * A2. Bloque «Acceso al portal» de la pestaña Datos: accesos vigentes de esta clínica. Todo el personal los ve; revocar, reactivar y la
 * contraseña temporal son de DOCTOR y ENCARGADA. Reactivar no re-verifica la identidad (decisión del CTO) y queda auditado en el API.
 * Si el paciente cambia mientras carga, la respuesta vieja se descarta.
 */
@Component({
  selector: 'dentapp-acceso-portal',
  imports: [MatButtonModule, Aviso, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .tarjeta { background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-4); margin-block-end: var(--dentapp-space-4); }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
    li { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2) var(--dentapp-space-4); justify-content: space-between; align-items: center; padding-block-end: var(--dentapp-space-3); border-block-end: 1px solid var(--dentapp-divider); }
    li:last-child { border-block-end: 0; padding-block-end: 0; }
    .datos { flex: 1 1 240px; min-inline-size: 0; }
    .datos p { margin: 0; overflow-wrap: anywhere; }
    .meta { color: var(--dentapp-ink-muted); font-size: 0.875rem; }
    dentapp-aviso { margin-block-start: var(--dentapp-space-3); }
  `,
  template: `
    <section class="tarjeta" aria-labelledby="t-portal">
      <h2 class="subtitulo" id="t-portal">Acceso al portal</h2>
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
            <p class="texto-suave">Este paciente no tiene acceso al portal.</p>
          } @else {
            <ul>
              @for (a of lista(); track a.enlaceId) {
                <li>
                  <div class="datos">
                    <p><strong>{{ relacion[a.relacion] }}</strong> · {{ a.cuenta.nombres }}{{ a.cuenta.celularParcial ? ' · ' + a.cuenta.celularParcial : '' }}</p>
                    <p class="meta">
                      Aprobado el {{ fecha(a.aprobadoEn) }}
                      @if (a.suspendido) { · <span class="chip chip--alerta"><dentapp-icon name="warning" /> Suspendido</span> }
                    </p>
                  </div>
                  @if (permisos().resolverAccesos) {
                    <div class="fila-acciones">
                      @if (a.suspendido) {
                        <button mat-stroked-button type="button" [disabled]="ocupado()" (click)="reactivar(a)">Reactivar acceso</button>
                      } @else {
                        <button mat-stroked-button type="button" class="btn-peligro" [disabled]="ocupado()" (click)="revocar(a)">Revocar acceso</button>
                        @if (a.cuenta.id) {
                          <button mat-stroked-button type="button" class="btn-neutro" [disabled]="ocupado()" (click)="passwordTemporal(a.cuenta.id)">Dar contraseña temporal</button>
                        }
                      }
                    </div>
                  }
                </li>
              }
            </ul>
          }
          @if (aviso()) { <dentapp-aviso [kind]="avisoError() ? 'error' : 'success'" [rol]="avisoError() ? 'alert' : 'status'">{{ aviso() }}</dentapp-aviso> }
        }
      }
    </section>
  `,
})
export class AccesoPortal {
  readonly pacienteId = input.required<string>();

  private readonly servicio = inject(PortalAdminService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly auth = inject(AuthService);
  protected readonly permisos = computed(() => permisosPortalAdmin(this.auth.usuario()?.rol));
  protected readonly relacion = TEXTO_RELACION;
  protected readonly fecha = fechaCorta;
  protected readonly carga = crearCargaAdmin(() => this.servicio.accesos(this.pacienteId()));
  protected readonly lista = computed<Acceso[]>(() => this.carga.datos() ?? []);
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal('');
  protected readonly avisoError = signal(false);

  constructor() {
    // Cada paciente nuevo recarga; la respuesta del anterior se descarta dentro de `crearCargaAdmin`.
    effect(() => {
      this.pacienteId();
      this.aviso.set('');
      void this.carga.cargar();
    });
  }

  private abrir(datos: DatosAccionPortal, exito: string): void {
    this.aviso.set('');
    this.ocupado.set(true);
    this.dialogo
      .open<AccionPortalDialogo, DatosAccionPortal, ResultadoAccionPortal>(AccionPortalDialogo, { maxWidth: '520px', data: datos })
      .afterClosed()
      .subscribe((r) => {
        this.ocupado.set(false);
        if (r === true) {
          this.snack.open(exito, undefined, { duration: 5000 });
          void this.carga.cargar(true);
        } else if (r) {
          this.avisoError.set(true);
          this.aviso.set(r.recargar);
          void this.carga.cargar(true);
        }
      });
  }

  protected revocar(a: Acceso): void {
    const tutor = a.relacion === 'TUTOR';
    this.abrir(
      {
        titulo: 'Revocar acceso',
        cuerpo: 'La persona dejará de ver esta clínica. Sus otras clínicas no se afectan.',
        ...(tutor ? { opciones: { leyenda: 'Motivo de la revocación', items: [{ valor: 'PERSONAL', texto: 'Revocar' }, { valor: 'TUTOR_REVOCADO', texto: 'Tutor revocado' }] } } : {}),
        accion: 'Revocar',
        destructiva: true,
        ejecutar: (v) => this.servicio.revocar(a.enlaceId, (v.opcion ?? 'PERSONAL') as MotivoRevocar),
      },
      'Acceso revocado.',
    );
  }

  protected reactivar(a: Acceso): void {
    // El API todavía exige `metodoVerificacion` al reactivar (decisión 7 del CTO: no re-verificar). Se pide para no registrar un dato falso.
    this.abrir(
      {
        titulo: 'Reactivar acceso',
        cuerpo: 'La persona volverá a ver la información de esta clínica. La reactivación queda registrada en la auditoría.',
        metodo: true,
        accion: 'Reactivar',
        limiteAcceso: true,
        ejecutar: (v) => this.servicio.reactivar(a.enlaceId, v.metodo!),
      },
      'Acceso reactivado.',
    );
  }

  protected passwordTemporal(cuentaId: string): void {
    this.dialogo.open<PasswordTemporalPortalDialogo, DatosPasswordTemporalPortal>(PasswordTemporalPortalDialogo, configPasswordTemporal(cuentaId));
  }
}
