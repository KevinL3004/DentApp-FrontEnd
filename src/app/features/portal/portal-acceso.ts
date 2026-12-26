import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatRadioModule } from '@angular/material/radio';
import { RouterLink } from '@angular/router';
import { leerError } from '../../core/http/api-error';
import { SLUG_VALIDO } from '../../core/portal/portal.constantes';
import { Relacion, SolicitudAcceso } from '../../core/portal/portal.models';
import { PortalService } from '../../core/portal/portal.service';
import { esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import { crearEspera, dpiLimpio, dpiPortalValido, edadEn, fechaNacimientoAIso } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

const slugValido = (c: AbstractControl<string>): ValidationErrors | null => (!c.value || SLUG_VALIDO.test(c.value.trim().toLowerCase()) ? null : { formato: true });
const dpiOpcional = (c: AbstractControl<string>): ValidationErrors | null => (!c.value.trim() || dpiPortalValido(c.value) ? null : { formato: true });

/** P4b. Pedir acceso a otra clínica o a un menor (tutor). 5 por día y cuenta; la respuesta es siempre «en revisión». */
@Component({
  selector: 'dentapp-portal-acceso',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatRadioModule, MatProgressBarModule, RouterLink, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: block; max-inline-size: 560px; } .tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; } mat-radio-group { display: flex; flex-direction: column; }`,
  template: `
    <mat-card appearance="outlined" class="tarjeta">
      <h1 class="titulo" tabindex="-1">Pedir acceso</h1>
      @if (enviada()) {
        <dentapp-aviso kind="success" rol="status">Tu solicitud está en aprobación. La clínica te avisará cuando puedas entrar.</dentapp-aviso>
        <p><a mat-stroked-button routerLink="/portal">Volver al inicio</a></p>
      } @else {
        <form class="pila" [formGroup]="form" (ngSubmit)="enviar()" novalidate #formulario>
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
          <fieldset class="pila" style="border: 0; padding: 0; margin: 0">
            <legend class="subtitulo">¿Para quién es?</legend>
            <mat-radio-group [formControl]="form.controls.tipo" aria-label="¿Para quién es?">
              <mat-radio-button value="TITULAR">Para mí en otra clínica</mat-radio-button>
              <mat-radio-button value="TUTOR">Para mi hijo o hija (soy su tutor)</mat-radio-button>
            </mat-radio-group>
          </fieldset>
          <dentapp-campo etiqueta="Código de la clínica" ayuda="Está en el enlace o cartel de la clínica." autocapitalize="none" [maxlength]="40" [control]="form.controls.slug"
            [errores]="{ required: 'Escribe el código de la clínica.', formato: 'Usa solo letras minúsculas, números y guiones.' }" />
          @if (form.controls.tipo.value === 'TUTOR') {
            <dentapp-campo etiqueta="Nombres del menor" [maxlength]="80" [control]="form.controls.nombres" [errores]="{ required: 'Escribe los nombres.' }" />
            <dentapp-campo etiqueta="Apellidos del menor" [maxlength]="80" [control]="form.controls.apellidos" [errores]="{ required: 'Escribe los apellidos.' }" />
            <dentapp-campo etiqueta="Fecha de nacimiento del menor" inputmode="numeric" ayuda="Día/mes/año, por ejemplo 05/03/2015." [maxlength]="10" [control]="form.controls.nacimiento"
              [errores]="{ required: 'Escribe la fecha de nacimiento.', formato: 'Escribe una fecha válida con el formato dd/mm/aaaa.', adulto: 'Para un adulto, la solicitud la hace la propia persona.' }" />
          }
          <dentapp-campo [etiqueta]="form.controls.tipo.value === 'TUTOR' ? 'DPI del menor (opcional)' : 'Tu DPI (opcional)'" inputmode="numeric" ayuda="13 números. Ayuda a la clínica a encontrar la ficha." [maxlength]="17"
            [control]="form.controls.dpi" [errores]="{ formato: 'El DPI debe tener 13 números.' }" />
          @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Enviando" /> }
          <div class="fila-acciones">
            <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()" [disabled]="espera.restante() > 0">
              {{ enCurso() ? 'Enviando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Enviar solicitud' }}
            </button>
            <a mat-button routerLink="/portal">Cancelar</a>
          </div>
        </form>
      }
    </mat-card>
  `,
})
export class PortalAcceso {
  private readonly servicio = inject(PortalService);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');
  protected readonly enCurso = signal(false);
  protected readonly enviada = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly espera = crearEspera();

  protected readonly form = inject(NonNullableFormBuilder).group({
    tipo: ['TITULAR' as Relacion],
    slug: ['', [Validators.required, slugValido]],
    nombres: ['', [Validators.maxLength(80)]],
    apellidos: ['', [Validators.maxLength(80)]],
    nacimiento: [''],
    dpi: ['', [dpiOpcional]],
  });

  constructor() {
    // Los datos del menor solo se exigen cuando la solicitud es de tutor.
    this.form.controls.tipo.valueChanges.subscribe((t) => {
      const c = this.form.controls;
      const menor = t === 'TUTOR';
      c.nombres.setValidators(menor ? [Validators.required, Validators.maxLength(80)] : [Validators.maxLength(80)]);
      c.apellidos.setValidators(menor ? [Validators.required, Validators.maxLength(80)] : [Validators.maxLength(80)]);
      c.nacimiento.setValidators(menor ? [Validators.required, this.fechaMenor] : []);
      [c.nombres, c.apellidos, c.nacimiento].forEach((x) => x.updateValueAndValidity());
    });
  }

  private readonly fechaMenor = (c: AbstractControl<string>): ValidationErrors | null => {
    const iso = fechaNacimientoAIso(c.value);
    if (!c.value.trim()) return null;
    if (!iso) return { formato: true };
    return edadEn(iso) >= 18 ? { adulto: true } : null;
  };

  protected async enviar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const r = this.raiz()?.nativeElement;
      if (r) enfocarPrimerInvalido(r);
      return;
    }
    const v = this.form.getRawValue();
    const solicitud: SolicitudAcceso = { clinicaSlug: v.slug.trim().toLowerCase(), tipo: v.tipo };
    if (v.tipo === 'TUTOR') {
      solicitud.menor = {
        nombres: v.nombres.trim(),
        apellidos: v.apellidos.trim(),
        fechaNacimiento: fechaNacimientoAIso(v.nacimiento)!,
        ...(v.dpi.trim() ? { dpi: dpiLimpio(v.dpi) } : {}),
      };
    } else if (v.dpi.trim()) {
      solicitud.dpi = dpiLimpio(v.dpi);
    }
    this.enCurso.set(true);
    this.error.set(null);
    try {
      await this.servicio.solicitarAcceso(solicitud);
      this.form.reset({ tipo: 'TITULAR' });
      this.enviada.set(true);
    } catch (e) {
      const s = esperaTras429(e);
      if (s) this.espera.iniciar(s);
      this.error.set(leerError(e).status === 404 ? 'Este código no está disponible. Revisa el código o llama a la clínica.' : mensajePortal(e));
    } finally {
      this.enCurso.set(false);
    }
  }
}
