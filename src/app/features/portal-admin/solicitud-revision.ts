import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Intencion } from '../../core/agenda/intencion';
import { EntradaCatalogo } from '../../core/agenda/agenda.models';
import { AgendaService } from '../../core/agenda/agenda.service';
import { AuthService } from '../../core/auth/auth.service';
import { ResultadoBusqueda } from '../../core/pacientes/pacientes.models';
import { PacientesService } from '../../core/pacientes/pacientes.service';
import { crearCargaAdmin } from '../../core/portal-admin/carga-admin';
import { AprobarSolicitud, MetodoVerificacion, Parentesco, SolicitudCuenta, SugerenciaFicha } from '../../core/portal-admin/portal-admin.models';
import { esConflictoVersionAdmin, esResueltoPorOtro, esperaAdmin429, mensajeAdmin } from '../../core/portal-admin/portal-admin-errores';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import {
  METODOS_VERIFICACION, PARENTESCOS, TEXTO_TIPO, celularOcho, dpiTrece, fechaHora12, fechaNacimientoTexto, nombreCompleto, permisosPortalAdmin, textoCoincidePor,
} from '../../core/portal-admin/portal-admin.util';
import { crearEspera } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { State } from '../../shared/state/state';
import { AccionPortalDialogo, DatosAccionPortal, ResultadoAccionPortal } from './accion-dialogo';

type Via = 'enlazar' | 'otro' | 'crear';
const MIN_BUSQUEDA = 3;
const MAX_MOTIVO = 200;

/**
 * A1b. Revisar una solicitud: lo declarado frente a lo que hay en la ficha, la verificación obligatoria y Aprobar / Denegar.
 * El API no tiene «detalle de solicitud»: se lee de la bandeja pendiente (que ya trae `version` y las sugerencias). Nada de esta
 * pantalla se guarda en almacenamiento; el DPI y el celular nunca se muestran completos.
 */
@Component({
  selector: 'dentapp-portal-solicitud-revision',
  imports: [FormsModule, ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatRadioModule, MatSelectModule, Aviso, Campo, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .migaja { margin-block-end: var(--dentapp-space-2); }
    .migaja a { color: var(--dentapp-primary); }
    .tarjeta { background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-4); margin-block-end: var(--dentapp-space-4); }
    .tarjeta h2 { margin: 0 0 var(--dentapp-space-3); }
    dl { display: grid; grid-template-columns: minmax(120px, 200px) 1fr; gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0; }
    dt { color: var(--dentapp-ink-muted); }
    dd { margin: 0; overflow-wrap: anywhere; }
    @media (max-width: 599px) { dl { grid-template-columns: 1fr; gap: 0; } dd { margin-block-end: var(--dentapp-space-2); } }
    fieldset { border: 0; margin: 0 0 var(--dentapp-space-4); padding: 0; }
    legend { font-weight: 500; padding: 0; margin-block-end: var(--dentapp-space-2); }
    mat-radio-group { display: flex; flex-direction: column; gap: var(--dentapp-space-2); }
    .opcion { border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-2) var(--dentapp-space-3); }
    .opcion--elegida { border-color: var(--dentapp-primary); background: var(--dentapp-surface-alt); }
    .opcion dl { margin-inline-start: var(--dentapp-space-8, 2rem); }
    .coincide { font-weight: 500; }
    .busqueda { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: flex-start; max-inline-size: 560px; }
    .busqueda dentapp-campo { flex: 1 1 240px; }
    mat-form-field { inline-size: 100%; max-inline-size: 560px; }
    .formulario { max-inline-size: 560px; }
    dentapp-aviso { margin-block-end: var(--dentapp-space-3); }
    .acciones { margin-block-start: var(--dentapp-space-4); }
  `,
  template: `
    <nav class="migaja" aria-label="Ruta"><a routerLink="/portal-admin/solicitudes">‹ Solicitudes de cuenta</a></nav>
    <h1 class="titulo" tabindex="-1">Revisar solicitud</h1>

    @switch (carga.estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="carga.mensaje()">
          <button mat-stroked-button type="button" [disabled]="carga.espera.restante() > 0" (click)="carga.cargar()">
            Reintentar @if (carga.espera.restante() > 0) { <span aria-live="polite">({{ carga.espera.restante() }} s)</span> }
          </button>
          <a mat-button routerLink="/portal-admin/solicitudes">Volver</a>
        </dentapp-state>
      }
      @default {
        @if (solicitud(); as s) {
          @if (resuelta()) { <dentapp-aviso kind="info" rol="status">{{ resuelta() }}</dentapp-aviso> }
          <section class="tarjeta" aria-labelledby="t-declarado">
            <h2 class="subtitulo" id="t-declarado">Declarado por quien la pide</h2>
            <dl>
              <dt>Tipo</dt><dd>{{ textoTipo[s.tipo] }}{{ s.tipo === 'TUTOR' ? ' (pide acceso para un menor)' : '' }}</dd>
              <dt>Nombre</dt><dd>{{ nombre(s.declarado) }}</dd>
              <dt>Fecha de nacimiento</dt><dd>{{ fechaNac(s.declarado.fechaNacimiento) }}</dd>
              <dt>DPI</dt><dd>{{ s.declarado.dpiFinal ? 'Termina en ' + s.declarado.dpiFinal : 'No indicado' }}</dd>
              <dt>Celular</dt><dd>{{ s.declarado.celularParcial ?? 'No indicado' }}</dd>
              @if (s.solicitante; as t) { <dt>Quien la pide</dt><dd>{{ nombre(t) }} · {{ t.celularParcial ?? 'sin celular' }}</dd> }
              <dt>Enviada</dt><dd>{{ fecha(s.creadoEn) }}</dd>
            </dl>
            @if (s.identificadorEnUso) {
              <dentapp-aviso kind="warning" rol="note">El celular o correo ya pertenece a otra cuenta. Si no es la misma persona, verifica por llamada o deniega.</dentapp-aviso>
            }
          </section>

          @if (!permisos().resolverAccesos) {
            <dentapp-aviso kind="info" rol="note">Solo el doctor o la encargada pueden aprobar o denegar. Puedes llamar al paciente.</dentapp-aviso>
          }

          <form (ngSubmit)="aprobar()" novalidate>
            <fieldset>
              <legend>¿A qué ficha se enlaza?</legend>
              <mat-radio-group aria-label="Ficha del paciente" [value]="via()" (change)="cambiarVia($event.value)">
                @if (s.sugerencias.length > 0) { <mat-radio-button value="enlazar">Enlazar con una ficha sugerida</mat-radio-button> }
                <mat-radio-button value="otro">Elegir otro paciente</mat-radio-button>
                <mat-radio-button value="crear">Crear paciente nuevo con los datos declarados</mat-radio-button>
              </mat-radio-group>
            </fieldset>

            @if (via() === 'enlazar') {
              <fieldset>
                <legend>Fichas que coinciden</legend>
                <mat-radio-group aria-label="Ficha sugerida" [value]="sugerida()" (change)="sugerida.set($event.value)">
                  @for (g of s.sugerencias; track g.pacienteId) {
                    <div class="opcion" [class.opcion--elegida]="sugerida() === g.pacienteId">
                      <mat-radio-button [value]="g.pacienteId">{{ nombre(g.ficha) }}</mat-radio-button>
                      <dl>
                        <dt>Coincide por</dt><dd class="coincide">{{ coincide(g.coincidePor) }}</dd>
                        <dt>Fecha de nacimiento</dt><dd>{{ fechaNac(g.ficha.fechaNacimiento) }} · {{ g.coincideFechaNacimiento ? 'coincide' : 'no coincide' }}</dd>
                        <dt>DPI</dt><dd>{{ g.ficha.dpiFinal ? 'Termina en ' + g.ficha.dpiFinal : 'La ficha no tiene DPI' }}</dd>
                        <dt>Celular</dt><dd>{{ g.ficha.telefonoParcial ?? 'Sin celular' }}</dd>
                      </dl>
                    </div>
                  }
                </mat-radio-group>
                <p class="texto-suave">Coincidir solo por celular no basta: el DPI y la fecha de nacimiento deben coincidir (o verificarse en persona).</p>
              </fieldset>
            }

            @if (via() === 'otro') {
              <fieldset>
                <legend>Buscar paciente</legend>
                <div class="busqueda" role="search">
                  <dentapp-campo etiqueta="Nombre o celular" [control]="termino" [maxlength]="50" ayuda="Al menos 3 caracteres." />
                  <button mat-stroked-button type="button" (click)="buscar()">Buscar</button>
                </div>
                @switch (busqueda()) {
                  @case ('cargando') { <dentapp-state kind="loading" message="Buscando…" /> }
                  @case ('vacio') { <p class="texto-suave">No encontramos pacientes con ese dato.</p> }
                  @case ('error') { <dentapp-aviso kind="error" rol="alert">{{ errorBusqueda() }}</dentapp-aviso> }
                  @case ('resultados') {
                    <mat-radio-group aria-label="Resultados de la búsqueda" [value]="otro()" (change)="otro.set($event.value)">
                      @for (r of resultados(); track r.id) {
                        <mat-radio-button [value]="r.id">{{ nombre(r) }} · {{ r.telefonoParcial }}</mat-radio-button>
                      }
                    </mat-radio-group>
                  }
                }
              </fieldset>
            }

            @if (via() === 'crear') {
              <fieldset class="formulario">
                <legend>Datos de la ficha nueva</legend>
                <p class="texto-suave">Se crea con los datos declarados. {{ s.tipo === 'TUTOR' ? 'El tutor queda registrado en la ficha del menor.' : '' }}</p>
                <mat-form-field appearance="outline">
                  <mat-label>Origen del paciente</mat-label>
                  <mat-select [formControl]="origen" aria-required="true">
                    @for (o of origenes(); track o.id) { <mat-option [value]="o.id">{{ o.nombre }}</mat-option> }
                  </mat-select>
                  @if (errorOrigenes()) { <mat-hint>{{ errorOrigenes() }}</mat-hint> }
                </mat-form-field>
                @if (s.tipo === 'TUTOR') {
                  <mat-form-field appearance="outline">
                    <mat-label>Parentesco de quien la pide</mat-label>
                    <mat-select [formControl]="parentesco" aria-required="true">
                      @for (p of parentescos; track p.valor) { <mat-option [value]="p.valor">{{ p.texto }}</mat-option> }
                    </mat-select>
                  </mat-form-field>
                }
                @if (!s.declarado.celularParcial) {
                  <dentapp-campo etiqueta="Celular de la ficha" [control]="telefono" inputmode="numeric" [maxlength]="9" ayuda="8 dígitos" [errores]="{ celular: 'El celular debe tener 8 dígitos.' }" />
                }
              </fieldset>
            }

            @if (permisos().resolverAccesos) {
              <fieldset>
                <legend>Verificación de identidad (obligatoria)</legend>
                <mat-radio-group aria-label="Método de verificación" [value]="metodo()" (change)="metodo.set($event.value)">
                  @for (m of metodos; track m.valor) {
                    <mat-radio-button [value]="m.valor" [disabled]="m.valor === 'LLAMADA_NUMERO_FICHA' && !llamadaPermitida()">{{ m.texto }}</mat-radio-button>
                  }
                </mat-radio-group>
                <p class="texto-suave">El celular coincidente nunca basta por sí solo.{{ llamadaPermitida() ? '' : ' La ficha no tiene DPI: solo se puede verificar en persona.' }}</p>
                @if (pideDpiFicha()) {
                  <div class="formulario">
                    <dentapp-campo etiqueta="DPI de la ficha" [control]="dpiFicha" inputmode="numeric" [maxlength]="17" ayuda="13 dígitos. Se registra en la ficha si aún no tiene DPI." [errores]="{ dpi: 'El DPI debe tener 13 dígitos.' }" />
                  </div>
                }
              </fieldset>
            }

            @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }

            @if (permisos().resolverAccesos) {
              <div class="fila-acciones acciones">
                <button mat-flat-button type="submit" [disabled]="enCurso() || espera.restante() > 0">
                  {{ enCurso() ? 'Aprobando…' : 'Aprobar' }}
                  @if (espera.restante() > 0) { <span aria-live="polite">({{ espera.restante() }} s)</span> }
                </button>
                <button mat-stroked-button type="button" class="btn-peligro" [disabled]="enCurso()" (click)="denegar()">Denegar</button>
              </div>
            }
          </form>
        } @else {
          <dentapp-state kind="empty" [message]="resuelta() || 'Esta solicitud ya no está pendiente o no está disponible.'">
            <a mat-stroked-button routerLink="/portal-admin/solicitudes">Volver a la bandeja</a>
          </dentapp-state>
        }
      }
    }
  `,
})
export class PortalSolicitudRevision {
  private readonly servicio = inject(PortalAdminService);
  private readonly agenda = inject(AgendaService);
  private readonly pacientes = inject(PacientesService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  private readonly intencion = new Intencion();

  private readonly auth = inject(AuthService);
  protected readonly permisos = computed(() => permisosPortalAdmin(this.auth.usuario()?.rol));
  protected readonly textoTipo = TEXTO_TIPO;
  protected readonly metodos = METODOS_VERIFICACION;
  protected readonly parentescos = PARENTESCOS;
  protected readonly nombre = nombreCompleto;
  protected readonly fecha = fechaHora12;
  protected readonly fechaNac = fechaNacimientoTexto;
  protected readonly coincide = textoCoincidePor;

  protected readonly carga = crearCargaAdmin(() => this.servicio.solicitudes('PENDIENTE'));
  protected readonly solicitud = computed<SolicitudCuenta | null>(() => this.carga.datos()?.find((s) => s.id === this.id) ?? null);
  /** Otra persona la resolvió mientras se revisaba: la pantalla queda de solo lectura con el motivo. */
  protected readonly resuelta = signal('');

  protected readonly via = signal<Via | ''>('');
  protected readonly sugerida = signal('');
  protected readonly otro = signal('');
  protected readonly metodo = signal<MetodoVerificacion | ''>('');
  protected readonly termino = new FormControl('', { nonNullable: true });
  protected readonly busqueda = signal<'inicial' | 'cargando' | 'vacio' | 'error' | 'resultados'>('inicial');
  protected readonly resultados = signal<ResultadoBusqueda[]>([]);
  protected readonly errorBusqueda = signal('');
  private turnoBusqueda = 0;

  protected readonly origen = new FormControl('', { nonNullable: true });
  protected readonly parentesco = new FormControl<Parentesco | ''>('', { nonNullable: true });
  protected readonly telefono = new FormControl('', { nonNullable: true });
  protected readonly dpiFicha = new FormControl('', { nonNullable: true });
  protected readonly origenes = signal<EntradaCatalogo[]>([]);
  protected readonly errorOrigenes = signal('');

  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly espera = crearEspera();

  /** La ficha elegida (sugerida) con DPI vacío obliga a verificar en persona y registrar el DPI. */
  private readonly fichaSugerida = computed<SugerenciaFicha | null>(() => (this.via() === 'enlazar' ? (this.solicitud()?.sugerencias.find((g) => g.pacienteId === this.sugerida()) ?? null) : null));
  protected readonly llamadaPermitida = computed(() => {
    const f = this.fichaSugerida();
    return !(f && !f.ficha.dpiFinal && this.solicitud()?.declarado.dpiFinal);
  });
  protected readonly pideDpiFicha = computed(() => {
    if (this.metodo() !== 'PRESENCIAL_DPI' || !this.solicitud()?.declarado.dpiFinal) return false;
    const f = this.fichaSugerida();
    return this.via() === 'otro' || (!!f && !f.ficha.dpiFinal);
  });

  constructor() {
    void this.carga.cargar();
  }

  protected cambiarVia(v: Via): void {
    this.via.set(v);
    this.error.set('');
    if (v === 'crear' && this.origenes().length === 0) void this.cargarOrigenes();
  }

  private async cargarOrigenes(): Promise<void> {
    this.errorOrigenes.set('');
    try {
      const c = await this.agenda.configuracion();
      this.origenes.set(c.catalogos.ORIGEN_PACIENTE.filter((o) => o.activo));
    } catch (e) {
      this.errorOrigenes.set(mensajeAdmin(e));
    }
  }

  protected async buscar(): Promise<void> {
    const q = this.termino.value.trim();
    if (q.length < MIN_BUSQUEDA) {
      this.busqueda.set('error');
      this.errorBusqueda.set(`Escribe al menos ${MIN_BUSQUEDA} caracteres.`);
      return;
    }
    const mio = ++this.turnoBusqueda;
    this.busqueda.set('cargando');
    this.otro.set('');
    try {
      const r = await this.pacientes.buscar(q);
      if (mio !== this.turnoBusqueda) return;
      this.resultados.set(r);
      this.busqueda.set(r.length ? 'resultados' : 'vacio');
    } catch (e) {
      if (mio !== this.turnoBusqueda) return;
      this.errorBusqueda.set(mensajeAdmin(e));
      this.busqueda.set('error');
    }
  }

  /** Arma el cuerpo de «aprobar» o devuelve el texto de lo que falta. */
  private construir(s: SolicitudCuenta): { cuerpo: AprobarSolicitud } | { falta: string } {
    const via = this.via();
    const metodo = this.metodo();
    if (!via) return { falta: 'Elige a qué ficha se enlaza.' };
    const base = { versionEsperada: s.version, metodoVerificacion: metodo as MetodoVerificacion };
    let cuerpo: AprobarSolicitud;
    if (via === 'crear') {
      const origenId = this.origen.value;
      if (!origenId) return { falta: 'Elige el origen del paciente.' };
      if (s.tipo === 'TUTOR' && !this.parentesco.value) return { falta: 'Indica el parentesco de quien pide el acceso.' };
      const tel = s.declarado.celularParcial ? null : celularOcho(this.telefono.value);
      if (!s.declarado.celularParcial && !tel) return { falta: 'Escribe el celular de la ficha (8 dígitos).' };
      const huella = JSON.stringify([s.id, origenId, this.parentesco.value, tel]);
      const { id } = this.intencion.para(huella);
      cuerpo = {
        ...base,
        metodoVerificacion: metodo as MetodoVerificacion,
        crearPaciente: { id, origenId, ...(tel ? { telefono: `+502${tel}` } : {}), ...(s.tipo === 'TUTOR' ? { parentesco: this.parentesco.value as Parentesco } : {}) },
      };
    } else {
      const pacienteId = via === 'enlazar' ? this.sugerida() : this.otro();
      if (!pacienteId) return { falta: via === 'enlazar' ? 'Elige una de las fichas sugeridas.' : 'Busca y elige el paciente.' };
      cuerpo = { ...base, pacienteId };
    }
    if (!metodo) return { falta: 'Indica cómo verificaste la identidad.' };
    if (metodo === 'PRESENCIAL_DPI' && this.pideDpiFicha()) {
      const dpi = dpiTrece(this.dpiFicha.value);
      if (this.fichaSugerida() && !dpi) return { falta: 'Escribe el DPI de la ficha (13 dígitos).' };
      if (this.dpiFicha.value.trim() && !dpi) return { falta: 'El DPI debe tener 13 dígitos.' };
      if (dpi) cuerpo.dpiFicha = dpi;
    }
    return { cuerpo };
  }

  protected async aprobar(): Promise<void> {
    const s = this.solicitud();
    if (!s || this.enCurso() || this.espera.restante() > 0 || !this.permisos().resolverAccesos || this.resuelta()) return;
    this.error.set('');
    const r = this.construir(s);
    if ('falta' in r) {
      this.error.set(r.falta);
      return;
    }
    this.enCurso.set(true);
    try {
      await this.servicio.aprobar(s.id, r.cuerpo);
      this.intencion.concluir();
      this.snack.open('Solicitud aprobada. El paciente verá su acceso al entrar.', undefined, { duration: 5000 });
      await this.router.navigateByUrl('/portal-admin/solicitudes');
    } catch (e) {
      this.error.set(mensajeAdmin(e, { accion: true, limiteAcceso: true }));
      const seg = esperaAdmin429(e);
      if (seg) this.espera.iniciar(seg);
      // Otra persona la resolvió o la versión cambió: se recarga la bandeja (el borrador de esta pantalla se conserva).
      if (esResueltoPorOtro(e)) {
        const resolvio = !esConflictoVersionAdmin(e);
        await this.carga.cargar(true);
        if (resolvio) this.resuelta.set(this.error());
      }
    } finally {
      this.enCurso.set(false);
    }
  }

  protected denegar(): void {
    const s = this.solicitud();
    if (!s || this.enCurso() || !this.permisos().resolverAccesos) return;
    const datos: DatosAccionPortal = {
      titulo: 'Denegar solicitud',
      cuerpo: 'El paciente verá que no pudimos activar su cuenta. El motivo es interno: nunca lo ve.',
      motivo: { etiqueta: 'Motivo interno', max: MAX_MOTIVO },
      accion: 'Denegar',
      destructiva: true,
      ejecutar: (v) => this.servicio.denegar(s.id, s.version, v.motivo!),
    };
    this.dialogo
      .open<AccionPortalDialogo, DatosAccionPortal, ResultadoAccionPortal>(AccionPortalDialogo, { maxWidth: '520px', data: datos })
      .afterClosed()
      .subscribe((r) => {
        if (r === true) {
          this.snack.open('Solicitud denegada.', undefined, { duration: 5000 });
          void this.router.navigateByUrl('/portal-admin/solicitudes');
        } else if (r) {
          void this.carga.cargar(true);
          this.error.set(r.recargar);
        }
      });
  }
}
