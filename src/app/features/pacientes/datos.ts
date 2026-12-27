import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { dpiAccesible, dpiValido, mostrarDpi, normalizarDpi, celular8, celularLegible, celularParaApi, permisosExpediente } from '../../core/pacientes/expediente.util';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { esConflicto, mensajeErrorExpediente, pacienteDuplicado } from '../../core/pacientes/errores-expediente';
import { CambiosPaciente, EstadoCivil, Municipio, Parentesco, TutorEntrada } from '../../core/pacientes/pacientes.models';
import { PacientesService } from '../../core/pacientes/pacientes.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { fechaDeIsoLocal, hoyLocal } from '../../shared/util/fechas';
import { ConCambios, protegerSalida } from '../administracion/agenda/sin-guardar.guard';
import { AccesoPortal } from '../portal-admin/acceso-portal';
import { FotoPaciente } from './foto-paciente';
import { State } from '../../shared/state/state';

const ESTADOS_CIVILES: readonly [EstadoCivil, string][] = [
  ['SOLTERO', 'Soltero/a'], ['CASADO', 'Casado/a'], ['UNIDO', 'Unido/a'], ['DIVORCIADO', 'Divorciado/a'], ['VIUDO', 'Viudo/a'], ['OTRO', 'Otro'],
];
const PARENTESCOS: readonly [Parentesco, string][] = [['MADRE', 'Madre'], ['PADRE', 'Padre'], ['TUTOR_LEGAL', 'Tutor legal'], ['OTRO', 'Otro']];
const MAX_TUTORES = 3;
const MAX_FOTO = 5 * 1024 * 1024;

interface TutorForm {
  id?: string;
  nombre: FormControl<string>;
  parentesco: FormControl<Parentesco | ''>;
  celular: FormControl<string>;
  dpi: FormControl<string>;
}

/** Pestaña «Datos»: perfil, tutores y foto. Cada pantalla de edición conserva lo escrito ante 409. */
@Component({
  selector: 'dentapp-datos-paciente',
  imports: [FormsModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatSelectModule, RouterLink, Aviso, Campo, FotoPaciente, State, AccesoPortal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .tarjeta { background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-4); margin-block-end: var(--dentapp-space-4); }
    .tarjeta__cab { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--dentapp-space-2); margin-block-end: var(--dentapp-space-3); }
    .tarjeta__cab h2 { margin: 0; }
    dl { display: grid; grid-template-columns: minmax(120px, 200px) 1fr; gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0; }
    dt { color: var(--dentapp-ink-muted); }
    dd { margin: 0; overflow-wrap: anywhere; }
    @media (max-width: 599px) { dl { grid-template-columns: 1fr; gap: 0; } dd { margin-block-end: var(--dentapp-space-2); } }
    form { display: flex; flex-direction: column; gap: var(--dentapp-space-2); max-inline-size: 560px; }
    fieldset { border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-3); margin: 0 0 var(--dentapp-space-3); }
    legend { padding-inline: var(--dentapp-space-2); font-weight: 500; }
    .foto { display: flex; flex-wrap: wrap; align-items: center; gap: var(--dentapp-space-4); }
    .lista-limpia { list-style: none; margin: 0; padding: 0; }
  `,
  template: `
    @if (perfil(); as p) {
      <h2 class="sr-only">Datos del paciente</h2>

      <section class="tarjeta" aria-labelledby="t-foto">
        <div class="tarjeta__cab"><h2 class="subtitulo" id="t-foto">Foto</h2></div>
        <div class="foto">
          <dentapp-foto-paciente [archivoId]="p.paciente.fotoArchivoId" [nombres]="p.paciente.nombres" [apellidos]="p.paciente.apellidos" [tam]="96" [version]="versionFoto()" />
          @if (permisos().editarPerfil) {
            <div>
              <input #archivo id="archivo-foto" type="file" accept="image/jpeg,image/png" hidden (change)="elegirFoto($event, archivo)" />
              <button mat-stroked-button type="button" aria-describedby="ayuda-foto" [disabled]="subiendo()" (click)="archivo.click()">
                {{ p.paciente.fotoArchivoId ? 'Cambiar foto' : 'Agregar foto' }}
              </button>
              <p class="texto-suave" id="ayuda-foto">JPG o PNG, hasta 5 MB.</p>
            </div>
          }
        </div>
        @if (subiendo()) { <p role="status">Subiendo…</p> }
        @if (errorFoto()) { <dentapp-aviso kind="error" rol="alert">{{ errorFoto() }}</dentapp-aviso> }
      </section>

      @if (p.paciente.faltaFechaNacimiento && !editando()) {
        <dentapp-aviso kind="info" rol="note">Falta la fecha de nacimiento. Agrégala al editar los datos.</dentapp-aviso>
      }

      <section class="tarjeta" aria-labelledby="t-datos">
        <div class="tarjeta__cab">
          <h2 class="subtitulo" id="t-datos">Datos personales</h2>
          @if (permisos().editarPerfil && !editando()) {
            <button mat-stroked-button type="button" (click)="editar()">Editar datos</button>
          }
        </div>
        @if (!editando()) {
          <dl>
            <dt>Teléfono</dt><dd>{{ celularLegible(p.paciente.telefono) }}</dd>
            <dt>DPI</dt>
            <dd>
              @if (p.paciente.dpi) { <span [attr.aria-label]="dpiAccesible(p.paciente.dpi)">{{ mostrarDpi(p.paciente.dpi) }}</span> } @else { No registrado }
            </dd>
            <dt>Fecha de nacimiento</dt><dd>{{ p.paciente.fechaNacimiento ? fechaDeIsoLocal(p.paciente.fechaNacimiento) : 'No registrada' }}</dd>
            <dt>Correo</dt><dd>{{ p.paciente.correo || 'No registrado' }}</dd>
            <dt>Ocupación</dt><dd>{{ p.paciente.ocupacion || 'No registrada' }}</dd>
            <dt>Estado civil</dt><dd>{{ estadoCivilTexto() || 'No registrado' }}</dd>
            <dt>Municipio</dt><dd>{{ municipioTexto() || 'No registrado' }}</dd>
          </dl>
        } @else {
          <form (ngSubmit)="guardar()" novalidate aria-label="Editar datos personales">
            <dentapp-campo etiqueta="Celular" [control]="fTelefono" inputmode="numeric" [maxlength]="9" ayuda="8 dígitos" [errores]="{ required: 'Escribe el celular.', celular: 'El celular debe tener 8 dígitos.' }" />
            @if (puedeEscribirDpi()) {
              <dentapp-campo etiqueta="DPI" [control]="fDpi" inputmode="numeric" [maxlength]="17" ayuda="13 dígitos" [errores]="{ dpi: 'El DPI debe tener 13 dígitos.' }" />
            } @else {
              <p><strong>DPI:</strong> <span [attr.aria-label]="dpiAccesible(p.paciente.dpi)">{{ p.paciente.dpi }}</span><br />
              <span class="texto-suave">Solo doctor y encargada ven o cambian el DPI completo.</span></p>
            }
            <dentapp-campo etiqueta="Fecha de nacimiento" tipo="date" [control]="fNacimiento" [errores]="{ futura: 'La fecha no puede ser futura.' }" />
            <dentapp-campo etiqueta="Correo" tipo="email" [control]="fCorreo" [maxlength]="254" autocomplete="off" [errores]="{ email: 'Escribe un correo válido.' }" />
            <dentapp-campo etiqueta="Ocupación" [control]="fOcupacion" [maxlength]="80" />
            <mat-form-field appearance="outline">
              <mat-label>Estado civil</mat-label>
              <mat-select [formControl]="fEstadoCivil">
                <mat-option value="">Sin indicar</mat-option>
                @for (e of estadosCiviles; track e[0]) { <mat-option [value]="e[0]">{{ e[1] }}</mat-option> }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Municipio</mat-label>
              <mat-select [formControl]="fMunicipio">
                <mat-option value="">Sin indicar</mat-option>
                @for (g of municipiosPorDepto(); track g.departamento) {
                  <mat-optgroup [label]="g.departamento">
                    @for (m of g.items; track m.codigo) { <mat-option [value]="m.codigo">{{ m.nombre }}</mat-option> }
                  </mat-optgroup>
                }
              </mat-select>
            </mat-form-field>

            @if (info()) { <dentapp-aviso kind="info" rol="status">{{ info() }}</dentapp-aviso> }
            @if (conflicto()) {
              <dentapp-aviso kind="error" rol="alert">
                {{ error() }}
                <div><button mat-stroked-button type="button" (click)="recargar()">Recargar</button></div>
              </dentapp-aviso>
            } @else if (error()) {
              <dentapp-aviso kind="error" rol="alert">
                {{ error() }}
                @if (duplicado(); as d) { <div><a mat-stroked-button [routerLink]="['/pacientes', d.id]">Abrir ese expediente{{ d.nombre ? ': ' + d.nombre : '' }}</a></div> }
              </dentapp-aviso>
            }
            <div class="fila-acciones">
              <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar' }}</button>
              <button mat-button type="button" (click)="cancelarEdicion()">Cancelar</button>
            </div>
          </form>
        }
      </section>

      <section class="tarjeta" aria-labelledby="t-tutores">
        <div class="tarjeta__cab">
          <h2 class="subtitulo" id="t-tutores">Tutores</h2>
          @if (puedeEditarTutores() && !editandoTutores()) {
            <button mat-stroked-button type="button" (click)="editarTutores()">Editar tutores</button>
          }
        </div>
        @if (p.paciente.esMenor && p.tutores.length === 0) {
          <dentapp-aviso kind="warning" rol="note">Es menor de edad y no tiene tutor registrado. Agrégalo.</dentapp-aviso>
        }
        @if (!editandoTutores()) {
          @if (p.tutores.length === 0) { <p class="texto-suave">Sin tutores registrados.</p> }
          <ul class="lista-limpia">
            @for (t of p.tutores; track t.id) {
              <li><strong>{{ t.nombre }}</strong> · {{ parentescoTexto(t.parentesco) }} · {{ celularLegible(t.celular) }}
                @if (t.dpi) { · <span [attr.aria-label]="dpiAccesible(t.dpi)">{{ mostrarDpi(t.dpi) }}</span> }</li>
            }
          </ul>
          @if (permisos().editarPerfil && !puedeEditarTutores()) {
            <p class="texto-suave">Solo doctor y encargada pueden editar tutores que tienen DPI registrado.</p>
          }
        } @else {
          <form (ngSubmit)="guardarTutores()" novalidate aria-label="Editar tutores">
            @for (t of tutoresForm(); track $index; let i = $index) {
              <fieldset>
                <legend>Tutor {{ i + 1 }}</legend>
                <dentapp-campo etiqueta="Nombre" [control]="t.nombre" [maxlength]="120" [errores]="{ required: 'Escribe el nombre.' }" />
                <mat-form-field appearance="outline">
                  <mat-label>Parentesco</mat-label>
                  <mat-select [formControl]="t.parentesco" required>
                    @for (e of parentescos; track e[0]) { <mat-option [value]="e[0]">{{ e[1] }}</mat-option> }
                  </mat-select>
                  <mat-error>Elige el parentesco.</mat-error>
                </mat-form-field>
                <dentapp-campo etiqueta="Celular" [control]="t.celular" inputmode="numeric" [maxlength]="9" [errores]="{ required: 'Escribe el celular.', celular: 'El celular debe tener 8 dígitos.' }" />
                @if (permisos().verDpiCompleto) {
                  <dentapp-campo etiqueta="DPI (opcional)" [control]="t.dpi" inputmode="numeric" [maxlength]="17" [errores]="{ dpi: 'El DPI debe tener 13 dígitos.' }" />
                }
                <button mat-button type="button" (click)="quitarTutor(i)">Quitar tutor {{ i + 1 }}</button>
              </fieldset>
            }
            @if (tutoresForm().length < maxTutores) {
              <div><button mat-stroked-button type="button" (click)="agregarTutor()">Agregar tutor</button></div>
            } @else { <p class="texto-suave">Máximo {{ maxTutores }} tutores.</p> }
            @if (info()) { <dentapp-aviso kind="info" rol="status">{{ info() }}</dentapp-aviso> }
            @if (errorTutores()) {
              <dentapp-aviso kind="error" rol="alert">
                {{ errorTutores() }}
                @if (conflicto()) { <div><button mat-stroked-button type="button" (click)="recargar()">Recargar</button></div> }
              </dentapp-aviso>
            }
            <div class="fila-acciones">
              <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar tutores' }}</button>
              <button mat-button type="button" (click)="cancelarTutores()">Cancelar</button>
            </div>
          </form>
        }
      </section>

      <dentapp-acceso-portal [pacienteId]="p.paciente.id" />
    } @else {
      <dentapp-state kind="loading" message="Cargando…" />
    }
  `,
})
export class DatosPaciente implements ConCambios {
  private readonly store = inject(ExpedienteStore);
  private readonly servicio = inject(PacientesService);
  private readonly auth = inject(AuthService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly perfil = this.store.perfil;
  protected readonly permisos = computed(() => permisosExpediente(this.auth.usuario()?.rol));
  protected readonly estadosCiviles = ESTADOS_CIVILES;
  protected readonly parentescos = PARENTESCOS;
  protected readonly maxTutores = MAX_TUTORES;
  protected readonly celularLegible = celularLegible;
  protected readonly mostrarDpi = mostrarDpi;
  protected readonly dpiAccesible = dpiAccesible;
  protected readonly fechaDeIsoLocal = fechaDeIsoLocal;

  protected readonly editando = signal(false);
  protected readonly editandoTutores = signal(false);
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly errorTutores = signal('');
  protected readonly errorFoto = signal('');
  protected readonly conflicto = signal(false);
  protected readonly info = signal('');
  protected readonly duplicado = signal<{ id: string; nombre: string } | null>(null);
  protected readonly subiendo = signal(false);
  protected readonly versionFoto = signal(0);
  protected readonly municipios = signal<Municipio[]>([]);
  protected readonly tutoresForm = signal<TutorForm[]>([]);

  protected readonly fTelefono = new FormControl('', { nonNullable: true, validators: [Validators.required, (c) => (celularParaApi(c.value) ? null : c.value ? { celular: true } : null)] });
  protected readonly fDpi = new FormControl('', { nonNullable: true, validators: [(c) => (!c.value.trim() || dpiValido(c.value) ? null : { dpi: true })] });
  protected readonly fNacimiento = new FormControl('', { nonNullable: true, validators: [(c) => (c.value && c.value > hoyLocal() ? { futura: true } : null)] });
  protected readonly fCorreo = new FormControl('', { nonNullable: true, validators: [Validators.email] });
  protected readonly fOcupacion = new FormControl('', { nonNullable: true });
  protected readonly fEstadoCivil = new FormControl<EstadoCivil | ''>('', { nonNullable: true });
  protected readonly fMunicipio = new FormControl('', { nonNullable: true });

  /** El DPI completo se edita solo con permiso; la asistente solo puede registrarlo si aún no hay uno. */
  protected readonly puedeEscribirDpi = computed(() => this.permisos().verDpiCompleto || !this.perfil()?.paciente.dpi);
  /** La asistente no ve el DPI de los tutores y el API reemplaza la lista completa: editar la borraría. */
  protected readonly puedeEditarTutores = computed(() => this.permisos().editarPerfil && (this.permisos().verDpiCompleto || !this.perfil()?.tutores.some((t) => t.dpi)));
  protected readonly estadoCivilTexto = computed(() => ESTADOS_CIVILES.find((e) => e[0] === this.perfil()?.paciente.estadoCivil)?.[1] ?? '');
  protected readonly municipioTexto = computed(() => {
    const m = this.municipios().find((x) => x.codigo === this.perfil()?.paciente.municipioCodigo);
    return m ? `${m.nombre}, ${m.departamento}` : '';
  });
  protected readonly municipiosPorDepto = computed(() => {
    const grupos = new Map<string, Municipio[]>();
    for (const m of this.municipios()) grupos.set(m.departamento, [...(grupos.get(m.departamento) ?? []), m]);
    return [...grupos].map(([departamento, items]) => ({ departamento, items }));
  });

  private opId: { clave: string; id: string } | null = null;

  constructor() {
    protegerSalida(() => this.hayCambios());
    effect(() => {
      if (this.perfil() && this.municipios().length === 0) void this.servicio.municipios().then((m) => this.municipios.set(m)).catch(() => undefined);
    });
  }

  hayCambios(): boolean {
    return this.editando() || this.editandoTutores();
  }

  protected parentescoTexto(p: Parentesco): string {
    return PARENTESCOS.find((x) => x[0] === p)?.[1] ?? p;
  }

  // ---------- Perfil ----------

  protected editar(): void {
    const p = this.perfil()?.paciente;
    if (!p) return;
    this.fTelefono.setValue(celular8(p.telefono));
    this.fDpi.setValue(this.permisos().verDpiCompleto ? (p.dpi ?? '') : '');
    this.fNacimiento.setValue(p.fechaNacimiento ?? '');
    this.fCorreo.setValue(p.correo ?? '');
    this.fOcupacion.setValue(p.ocupacion ?? '');
    this.fEstadoCivil.setValue(p.estadoCivil ?? '');
    this.fMunicipio.setValue(p.municipioCodigo ?? '');
    this.error.set('');
    this.conflicto.set(false);
    this.duplicado.set(null);
    this.editando.set(true);
  }

  protected cancelarEdicion(): void {
    this.editando.set(false);
    this.error.set('');
  }

  /** Solo viajan los campos que cambiaron (`null` quita el valor). */
  private cambios(): CambiosPaciente {
    const p = this.perfil()!.paciente;
    const c: CambiosPaciente = {};
    const tel = celularParaApi(this.fTelefono.value);
    if (tel && tel !== p.telefono) c.telefono = tel;
    if (this.puedeEscribirDpi()) {
      const nuevo = normalizarDpi(this.fDpi.value);
      const actual = this.permisos().verDpiCompleto ? (p.dpi ?? '') : '';
      if (nuevo !== actual) c.dpi = nuevo === '' ? null : nuevo;
    }
    if (this.fNacimiento.value && this.fNacimiento.value !== p.fechaNacimiento) c.fechaNacimiento = this.fNacimiento.value;
    const correo = this.fCorreo.value.trim();
    if (correo !== (p.correo ?? '')) c.correo = correo === '' ? null : correo;
    const ocupacion = this.fOcupacion.value.trim();
    if (ocupacion !== (p.ocupacion ?? '')) c.ocupacion = ocupacion === '' ? null : ocupacion;
    if (this.fEstadoCivil.value !== (p.estadoCivil ?? '')) c.estadoCivil = this.fEstadoCivil.value === '' ? null : this.fEstadoCivil.value;
    if (this.fMunicipio.value !== (p.municipioCodigo ?? '')) c.municipioCodigo = this.fMunicipio.value === '' ? null : this.fMunicipio.value;
    return c;
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    const controles = [this.fTelefono, this.fDpi, this.fNacimiento, this.fCorreo];
    controles.forEach((c) => c.markAsTouched());
    if (controles.some((c) => c.invalid)) return;
    const p = this.perfil()!.paciente;
    const cambios = this.cambios();
    if (Object.keys(cambios).length === 0) {
      this.editando.set(false);
      return;
    }
    if (cambios.dpi === null && p.dpi && !(await this.confirmarQuitarDpi())) return;
    // Mismo contenido → mismo opId (un reintento por red devuelve el resultado original).
    const clave = JSON.stringify([p.version, cambios]);
    if (this.opId?.clave !== clave) this.opId = { clave, id: crypto.randomUUID() };
    this.enCurso.set(true);
    this.error.set('');
    this.info.set('');
    this.conflicto.set(false);
    this.duplicado.set(null);
    try {
      await this.servicio.editar(p.id, p.version, cambios, this.opId.id);
      this.opId = null;
      this.editando.set(false);
      this.snack.open('Datos guardados.', undefined, { duration: 5000 });
      await this.store.recargar();
    } catch (e) {
      this.conflicto.set(esConflicto(e));
      this.duplicado.set(pacienteDuplicado(e));
      // El nombre del otro paciente solo se revela a quien puede ver el DPI completo.
      if (!this.permisos().verDpiCompleto) this.duplicado.set(null);
      this.error.set(this.duplicado() ? `Ya existe un paciente con este DPI: ${this.duplicado()!.nombre}.` : mensajeErrorExpediente(e));
    } finally {
      this.enCurso.set(false);
    }
  }

  private async confirmarQuitarDpi(): Promise<boolean> {
    const r = await new Promise<unknown>((resolve) =>
      this.dialogo
        .open(Confirmar, {
          maxWidth: '480px',
          data: { titulo: '¿Quitar el DPI?', cuerpo: 'El paciente quedará sin DPI registrado.', accion: 'Quitar DPI', destructiva: true, ejecutar: async () => true },
        })
        .afterClosed()
        .subscribe(resolve),
    );
    return r === true;
  }

  /** «Recargar» tras un 409: trae los datos nuevos (la versión) y conserva lo escrito para volver a guardar. */
  protected async recargar(): Promise<void> {
    const ok = await this.store.recargar();
    this.conflicto.set(false);
    const texto = ok ? 'Recargamos los datos. Revisa lo que escribiste y guarda de nuevo.' : 'No se pudo cargar. Intenta de nuevo.';
    if (!ok) {
      if (this.editandoTutores()) this.errorTutores.set(texto);
      else this.error.set(texto);
      return;
    }
    this.error.set('');
    this.errorTutores.set('');
    this.info.set(texto);
  }

  // ---------- Tutores ----------

  private formTutor(t?: { id?: string; nombre: string; parentesco: Parentesco; celular: string }): TutorForm {
    const celular = new FormControl(t ? celular8(t.celular) : '', { nonNullable: true, validators: [Validators.required, (c) => (celularParaApi(c.value) ? null : c.value ? { celular: true } : null)] });
    return {
      id: t?.id,
      nombre: new FormControl(t?.nombre ?? '', { nonNullable: true, validators: [Validators.required] }),
      parentesco: new FormControl<Parentesco | ''>(t?.parentesco ?? '', { nonNullable: true, validators: [Validators.required] }),
      celular,
      dpi: new FormControl('', { nonNullable: true, validators: [(c) => (!c.value.trim() || dpiValido(c.value) ? null : { dpi: true })] }),
    };
  }

  protected editarTutores(): void {
    const p = this.perfil()!;
    this.tutoresForm.set(p.tutores.map((t) => {
      const f = this.formTutor(t);
      f.dpi.setValue(this.permisos().verDpiCompleto ? (t.dpi ?? '') : '');
      return f;
    }));
    this.errorTutores.set('');
    this.conflicto.set(false);
    this.editandoTutores.set(true);
    if (p.tutores.length === 0) this.agregarTutor();
  }

  protected agregarTutor(): void {
    if (this.tutoresForm().length < MAX_TUTORES) this.tutoresForm.update((l) => [...l, this.formTutor()]);
  }

  protected quitarTutor(i: number): void {
    this.tutoresForm.update((l) => l.filter((_, k) => k !== i));
  }

  protected cancelarTutores(): void {
    this.editandoTutores.set(false);
    this.errorTutores.set('');
  }

  protected async guardarTutores(): Promise<void> {
    if (this.enCurso()) return;
    const forms = this.tutoresForm();
    forms.forEach((t) => [t.nombre, t.parentesco, t.celular, t.dpi].forEach((c) => c.markAsTouched()));
    if (forms.some((t) => [t.nombre, t.parentesco, t.celular, t.dpi].some((c) => c.invalid))) return;
    const p = this.perfil()!;
    const tutores: TutorEntrada[] = forms.map((t) => ({
      ...(t.id ? { id: t.id } : {}),
      nombre: t.nombre.value.trim(),
      parentesco: t.parentesco.value as Parentesco,
      celular: celularParaApi(t.celular.value)!,
      // El DPI se reenvía siempre (el API reemplaza el tutor completo); la asistente nunca lo ve ni lo envía.
      ...(this.permisos().verDpiCompleto && t.dpi.value.trim() ? { dpi: normalizarDpi(t.dpi.value) } : {}),
    }));
    this.enCurso.set(true);
    this.errorTutores.set('');
    this.conflicto.set(false);
    try {
      await this.servicio.tutores(p.paciente.id, p.paciente.version, tutores);
      this.editandoTutores.set(false);
      this.snack.open('Tutores guardados.', undefined, { duration: 5000 });
      await this.store.recargar();
    } catch (e) {
      this.conflicto.set(esConflicto(e));
      this.errorTutores.set(mensajeErrorExpediente(e));
    } finally {
      this.enCurso.set(false);
    }
  }

  // ---------- Foto ----------

  protected async elegirFoto(ev: Event, input: HTMLInputElement): Promise<void> {
    const archivo = (ev.target as HTMLInputElement).files?.[0];
    input.value = '';
    if (!archivo || this.subiendo()) return;
    this.errorFoto.set('');
    if (archivo.type !== 'image/jpeg' && archivo.type !== 'image/png') return this.errorFoto.set('Usa una imagen JPG o PNG.');
    if (archivo.size > MAX_FOTO) return this.errorFoto.set('La imagen supera 5 MB.');
    this.subiendo.set(true);
    try {
      await this.servicio.subirFoto(this.perfil()!.paciente.id, archivo);
      this.snack.open('Foto actualizada.', undefined, { duration: 5000 });
      await this.store.recargar();
      this.versionFoto.update((v) => v + 1);
    } catch (e) {
      this.errorFoto.set(mensajeErrorExpediente(e));
    } finally {
      this.subiendo.set(false);
    }
  }
}
