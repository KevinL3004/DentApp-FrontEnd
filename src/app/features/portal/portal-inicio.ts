import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatRadioModule } from '@angular/material/radio';
import { RouterLink } from '@angular/router';
import { crearCarga } from '../../core/portal/carga';
import { PortalNotificacionesService } from '../../core/portal/portal-notificaciones.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { CitaPortal, EnlacePortal } from '../../core/portal/portal.models';
import { PortalService } from '../../core/portal/portal.service';
import { fechaHoraPortal, proximas, puedeSubirComprobante, textoMotivoRechazo, vistaEstadoCita } from '../../core/portal/portal.util';
import { dineroApi } from '../../core/pacientes/plan.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Icon } from '../../shared/state/icon';
import { personaDe } from './portal-layout';
import { PortalEstado } from './portal-estado';

const TEXTO_SOLICITUD: Record<string, string> = { PENDIENTE: 'En revisión', DENEGADA: 'Denegada', VENCIDA: 'Venció' };

/**
 * P4 + P5. Primera pantalla del portal. Según la cuenta muestra: solicitudes en revisión (sin accesos), accesos suspendidos,
 * el selector de paciente y clínica (varias opciones) o el inicio con aviso principal, próxima cita y accesos.
 */
@Component({
  selector: 'dentapp-portal-inicio',
  imports: [MatButtonModule, MatRadioModule, RouterLink, Aviso, Icon, PortalEstado],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .bloque { padding: var(--dentapp-space-4); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); background: var(--dentapp-surface); margin-block-end: var(--dentapp-space-4); }
    .bloque h2 { margin-block: 0 var(--dentapp-space-2); }
    .opcion { display: block; padding: var(--dentapp-space-3); border: 1px solid var(--dentapp-border); border-radius: var(--dentapp-radius-md); margin-block-end: var(--dentapp-space-3); }
    .opcion--off { border-color: var(--dentapp-divider); color: var(--dentapp-ink-muted); }
    ul.enlaces { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-2); }
    ul.enlaces a { display: flex; align-items: center; min-block-size: 48px; }
    ul.sol { padding-inline-start: var(--dentapp-space-4); }
    .estado { display: inline-flex; align-items: center; gap: var(--dentapp-space-2); }
    .pila-aviso { display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
  `,
  template: `
    @if (sesion.enlaces().length === 0) {
      <h1 class="titulo" tabindex="-1">Hola, {{ nombre() }}</h1>
      @if (hayPendiente()) {
        <dentapp-aviso kind="info" rol="status">Tu solicitud sigue en revisión.</dentapp-aviso>
      } @else if (hayDenegada()) {
        <dentapp-aviso kind="warning" rol="status">No pudimos activar tu cuenta. Comunícate con la clínica.</dentapp-aviso>
      } @else if (hayVencida()) {
        <dentapp-aviso kind="warning" rol="status">Tu solicitud venció. Vuelve a enviarla o llama a la clínica.</dentapp-aviso>
      } @else {
        <p>Todavía no tienes acceso a ninguna clínica.</p>
      }
      @if (solicitudes().length > 0) {
        <h2 class="subtitulo">Tus solicitudes</h2>
        <ul class="sol">@for (s of solicitudes(); track $index) { <li>{{ s.clinicaNombre }}: {{ textoSolicitud(s.estado) }}</li> }</ul>
      }
      <p><a mat-flat-button routerLink="/portal/acceso">{{ hayVencida() || !hayPendiente() ? 'Enviar una solicitud' : 'Pedir acceso a otra clínica' }}</a></p>
    } @else if (sesion.enlaces().length > 0 && elegibles().length === 0) {
      <h1 class="titulo" tabindex="-1">Hola, {{ nombre() }}</h1>
      @for (e of sesion.enlaces(); track e.enlaceId) {
        <dentapp-aviso kind="warning" rol="note">Para volver a ver tu información de {{ e.clinica.nombre }}, pide a esa clínica que reactive tu acceso.</dentapp-aviso>
        @if (e.clinica.telefono) { <p><a mat-stroked-button class="btn-neutro" [href]="'tel:' + soloTelefono(e.clinica.telefono)">Llamar a {{ e.clinica.nombre }}</a></p> }
      }
    } @else if (!sesion.enlaceId()) {
      <h1 class="titulo" tabindex="-1">¿De quién quieres ver la información?</h1>
      <mat-radio-group aria-label="Paciente y clínica" [value]="null" (change)="elegir($event.value)">
        @for (e of sesion.enlaces(); track e.enlaceId) {
          <div class="opcion" [class.opcion--off]="e.suspendido">
            <mat-radio-button [value]="e.enlaceId" [disabled]="e.suspendido">
              {{ e.clinica.nombre }} — Ver: {{ persona(e) }}
              @if (e.suspendido) { <span> · Acceso en revisión por la clínica</span> }
            </mat-radio-button>
          </div>
        }
      </mat-radio-group>
      <p><a mat-stroked-button class="btn-neutro" routerLink="/portal/acceso">Pedir acceso a otra clínica o a un menor</a></p>
    } @else {
      <h1 class="titulo" tabindex="-1">Hola, {{ nombre() }}</h1>
      @if (esTutor()) {
        <dentapp-aviso kind="info" rol="note">Estás viendo la información de {{ persona(sesion.enlaceActivo()!) }}. Tu acceso termina cuando cumpla 18 años.</dentapp-aviso>
      }
      <dentapp-portal-estado [estado]="carga.estado()" [mensaje]="carga.mensaje()" [espera]="carga.espera.restante()" [noEncontrado]="carga.noEncontrado()" (reintentar)="carga.cargar()" />
      @if (carga.estado() === 'listo') {
        @if (aviso(); as a) {
          <section class="bloque" aria-labelledby="h-aviso">
            <h2 class="subtitulo" id="h-aviso">Lo que sigue</h2>
            <div class="pila-aviso">
              <dentapp-aviso [kind]="a.tipo" rol="note">{{ a.texto }}</dentapp-aviso>
              @if (a.citaId) { <a mat-flat-button [routerLink]="['/portal/citas', a.citaId, 'comprobante']">{{ a.boton }}</a> }
            </div>
          </section>
        }
        <section class="bloque" aria-labelledby="h-cita">
          <h2 class="subtitulo" id="h-cita">Próxima cita</h2>
          @if (proxima(); as c) {
            <p>{{ fecha(c) }}<br />Con {{ c.doctor.nombre ?? 'tu doctor' }}</p>
            <p class="estado"><dentapp-icon [name]="estado(c).icono" /> {{ estado(c).texto }}</p>
            <p><a mat-stroked-button class="btn-neutro" routerLink="/portal/citas">Ver mis citas</a></p>
          } @else {
            <p>Todavía no tienes citas.</p>
            <p><a mat-stroked-button routerLink="/portal/apartar">Apartar una cita</a></p>
          }
        </section>
        <section class="bloque" aria-labelledby="h-accesos">
          <h2 class="subtitulo" id="h-accesos">Accesos</h2>
          <ul class="enlaces">
            <li><a routerLink="/portal/apartar">Apartar una cita</a></li>
            <li><a routerLink="/portal/mis-datos">Mi información</a></li>
            <li><a routerLink="/portal/estado-de-cuenta">Estado de cuenta</a></li>
            @if (avisos.noLeidas() > 0) { <li><a routerLink="/portal/avisos">Tienes {{ avisos.noLeidas() === 1 ? '1 aviso nuevo' : avisos.noLeidas() + ' avisos nuevos' }}</a></li> }
          </ul>
        </section>
      }
    }
  `,
})
export class PortalInicio {
  protected readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);
  protected readonly avisos = inject(PortalNotificacionesService);

  protected readonly persona = personaDe;
  protected readonly estado = (c: CitaPortal) => vistaEstadoCita(c);
  protected readonly fecha = (c: CitaPortal) => fechaHoraPortal(c.inicio);
  protected readonly textoSolicitud = (e: string) => TEXTO_SOLICITUD[e] ?? e;
  protected readonly soloTelefono = (t: string) => t.replace(/[^\d+]/g, '');

  protected readonly nombre = computed(() => (this.sesion.cuenta()?.nombres ?? '').trim().split(/\s+/)[0] || 'bienvenido');
  protected readonly solicitudes = computed(() => this.sesion.cuenta()?.solicitudes ?? []);
  protected readonly hayPendiente = computed(() => this.solicitudes().some((s) => s.estado === 'PENDIENTE'));
  protected readonly hayDenegada = computed(() => this.solicitudes().some((s) => s.estado === 'DENEGADA'));
  protected readonly hayVencida = computed(() => this.solicitudes().some((s) => s.estado === 'VENCIDA'));
  protected readonly elegibles = computed<EnlacePortal[]>(() => this.sesion.enlaces().filter((e) => !e.suspendido));
  protected readonly esTutor = computed(() => this.sesion.enlaceActivo()?.relacion === 'TUTOR');

  protected readonly carga = crearCarga(() => this.servicio.citas(this.sesion.enlaceId()!));
  protected readonly proxima = computed(() => proximas(this.carga.datos() ?? [])[0] ?? null);

  /** Un solo aviso principal: comprobante rechazado > pago pendiente > comprobante en revisión. */
  protected readonly aviso = computed<{ tipo: 'warning' | 'error' | 'info'; texto: string; citaId?: string; boton?: string } | null>(() => {
    const citas = proximas(this.carga.datos() ?? []);
    const pendiente = citas.find((c) => puedeSubirComprobante(c));
    if (pendiente?.comprobante?.estado === 'RECHAZADO') {
      return {
        tipo: 'error',
        texto: `Tu comprobante no fue aceptado: ${textoMotivoRechazo(pendiente.comprobante.motivoRechazo)}. Sube otro.`,
        citaId: pendiente.id,
        boton: 'Subir otro comprobante',
      };
    }
    if (pendiente) {
      const monto = pendiente.cobroPendiente ? ` de ${dineroApi(pendiente.cobroPendiente.monto)}` : '';
      return { tipo: 'warning', texto: `Tu cita del ${fechaHoraPortal(pendiente.inicio)} está apartada y falta pagar la reserva${monto}.`, citaId: pendiente.id, boton: 'Subir comprobante' };
    }
    if (citas.some((c) => c.estadoPortal === 'APARTADA_EN_REVISION')) return { tipo: 'info', texto: 'La clínica está revisando tu comprobante.' };
    return null;
  });

  constructor() {
    // Al cambiar de paciente o clínica se descartan los datos de la anterior y se vuelve a pedir.
    effect(() => {
      if (this.sesion.enlaceId()) untracked(() => void this.carga.cargar());
    });
  }

  protected elegir(enlaceId: string): void {
    this.sesion.elegirEnlace(enlaceId);
  }
}
