import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { leerError } from '../../core/http/api-error';
import { PRIVACIDAD_VERSION, SLUG_VALIDO, TERMINOS_VERSION } from '../../core/portal/portal.constantes';
import { PortalService } from '../../core/portal/portal.service';
import { esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import {
  MAX_PASSWORD,
  MIN_PASSWORD,
  celular8Digitos,
  celularParaPortal,
  correoPortalValido,
  crearEspera,
  dpiLimpio,
  dpiPortalValido,
  edadEn,
  fechaNacimientoAIso,
} from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

const TEXTO_MENOR = 'Para menores de 18 años la solicitud la hace su madre, padre o tutor.';

const fechaValida = (c: AbstractControl<string>): ValidationErrors | null => {
  const iso = fechaNacimientoAIso(c.value);
  if (!c.value.trim()) return null;
  if (!iso) return { formato: true };
  return edadEn(iso) < 18 ? { menor: true } : null;
};
const celularValido = (c: AbstractControl<string>): ValidationErrors | null => (!c.value.trim() || celular8Digitos(c.value) ? null : { formato: true });
const dpiOpcional = (c: AbstractControl<string>): ValidationErrors | null => (!c.value.trim() || dpiPortalValido(c.value) ? null : { formato: true });
const correoOpcional = (c: AbstractControl<string>): ValidationErrors | null => (!c.value.trim() || correoPortalValido(c.value) ? null : { formato: true });
const sinEspacios = (c: AbstractControl<string>): ValidationErrors | null => (c.value.trim() ? null : { required: true });

/** P1. Solicitud de cuenta en 3 pasos. Todo vive solo en memoria de la pantalla; la respuesta es siempre la misma (PP-04). */
@Component({
  selector: 'dentapp-portal-registro',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatCheckboxModule, MatProgressBarModule, RouterLink, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: block; max-inline-size: 560px; } .tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; } .paso { margin: 0 0 var(--dentapp-space-2); color: var(--dentapp-ink-muted); }`,
  template: `
    <mat-card appearance="outlined" class="tarjeta">
      @if (enviada()) {
        <h1 class="titulo" tabindex="-1">Solicitud enviada</h1>
        <dentapp-aviso kind="success" rol="status">Tu solicitud está en revisión. La clínica te avisará cuando puedas entrar.</dentapp-aviso>
        <p><a mat-stroked-button [routerLink]="['/p', slug]">Volver al inicio</a></p>
      } @else {
        <p class="paso">Paso {{ paso() }} de 3</p>
        <h1 class="titulo" tabindex="-1">{{ titulos[paso() - 1] }}</h1>
        <form class="pila" [formGroup]="form" (ngSubmit)="siguiente()" novalidate #formulario>
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
          @switch (paso()) {
            @case (1) {
              <dentapp-campo etiqueta="Nombres" autocomplete="given-name" [maxlength]="80" [autofoco]="true" [control]="form.controls.nombres" [errores]="{ required: 'Escribe tus nombres.' }" />
              <dentapp-campo etiqueta="Apellidos" autocomplete="family-name" [maxlength]="80" [control]="form.controls.apellidos" [errores]="{ required: 'Escribe tus apellidos.' }" />
              <dentapp-campo etiqueta="Fecha de nacimiento" autocomplete="bday" inputmode="numeric" ayuda="Día/mes/año, por ejemplo 05/03/1990." [maxlength]="10" [control]="form.controls.nacimiento"
                [errores]="{ required: 'Escribe tu fecha de nacimiento.', formato: 'Escribe una fecha válida con el formato dd/mm/aaaa.', menor: textoMenor }" />
              <dentapp-campo etiqueta="Celular (+502)" tipo="text" autocomplete="tel-national" inputmode="numeric" ayuda="Solo los 8 números. Se agrega +502." [maxlength]="12" [control]="form.controls.celular"
                [errores]="{ required: 'Escribe tu celular.', formato: 'El celular debe tener 8 números.' }" />
              <dentapp-campo etiqueta="DPI (opcional)" autocomplete="off" inputmode="numeric" ayuda="13 números. Ayuda a la clínica a encontrar tu ficha." [maxlength]="17" [control]="form.controls.dpi" [errores]="{ formato: 'El DPI debe tener 13 números.' }" />
              <dentapp-campo etiqueta="Correo (opcional)" tipo="email" autocomplete="email" inputmode="email" [maxlength]="254" [control]="form.controls.correo" [errores]="{ formato: 'Revisa el correo: parece incompleto.' }" />
            }
            @case (2) {
              <dentapp-campo etiqueta="Contraseña" tipo="password" autocomplete="new-password" [maxlength]="128" [autofoco]="true" [control]="form.controls.password"
                ayuda="Usa una frase larga que solo tú conozcas. Mínimo 12 caracteres."
                [errores]="{ required: 'Usa al menos 12 caracteres.', minlength: 'Usa al menos 12 caracteres.', maxlength: 'Máximo 128 caracteres.' }" />
              <p class="texto-suave">Llevas {{ form.controls.password.value.length }} de {{ minimo }} caracteres como mínimo.</p>
            }
            @case (3) {
              <p>Para enviar tu solicitud necesitamos que aceptes los términos y el aviso de privacidad.</p>
              <p>
                Léelos aquí (se abren en una pestaña nueva):
                <a routerLink="/legal/terminos" target="_blank" rel="noopener noreferrer">Términos de uso</a> y
                <a routerLink="/legal/privacidad" target="_blank" rel="noopener noreferrer">Aviso de privacidad</a>.
              </p>
              <mat-checkbox [formControl]="form.controls.terminos" aria-describedby="error-terminos" data-autofoco>Acepto los términos y el aviso de privacidad</mat-checkbox>
              @if (form.controls.terminos.touched && form.controls.terminos.invalid) { <p id="error-terminos" class="texto-suave" role="alert">Debes aceptar para continuar.</p> }
              <p class="texto-suave">Tu cuenta no se activa sola: la clínica revisará tu solicitud.</p>
            }
          }
          @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Enviando" /> }
          <div class="fila-acciones">
            <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()" [disabled]="espera.restante() > 0">
              {{ paso() < 3 ? 'Siguiente' : enCurso() ? 'Enviando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Enviar solicitud' }}
            </button>
            @if (paso() > 1) { <button mat-button type="button" [disabled]="enCurso()" (click)="atras()">Atrás</button> }
          </div>
          <p class="texto-suave">¿Ya tienes cuenta? <a routerLink="/portal/entrar">Entrar</a></p>
        </form>
      }
    </mat-card>
  `,
})
export class PortalRegistro {
  private readonly servicio = inject(PortalService);
  protected readonly slug = inject(ActivatedRoute).snapshot.paramMap.get('slug') ?? '';
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');

  protected readonly titulos = ['Tus datos', 'Tu contraseña', 'Términos'];
  protected readonly textoMenor = TEXTO_MENOR;
  protected readonly minimo = MIN_PASSWORD;
  protected readonly paso = signal(1);
  protected readonly enCurso = signal(false);
  protected readonly enviada = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly espera = crearEspera();

  protected readonly form = inject(NonNullableFormBuilder).group({
    nombres: ['', [Validators.required, sinEspacios, Validators.maxLength(80)]],
    apellidos: ['', [Validators.required, sinEspacios, Validators.maxLength(80)]],
    nacimiento: ['', [Validators.required, fechaValida]],
    celular: ['', [Validators.required, celularValido]],
    dpi: ['', [dpiOpcional]],
    correo: ['', [correoOpcional, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(MIN_PASSWORD), Validators.maxLength(MAX_PASSWORD)]],
    terminos: [false, [Validators.requiredTrue]],
  });

  private controlesDelPaso(): AbstractControl[] {
    const c = this.form.controls;
    return [[c.nombres, c.apellidos, c.nacimiento, c.celular, c.dpi, c.correo], [c.password], [c.terminos]][this.paso() - 1];
  }

  protected atras(): void {
    this.error.set(null);
    this.paso.update((p) => Math.max(1, p - 1));
  }

  protected async siguiente(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    const controles = this.controlesDelPaso();
    controles.forEach((c) => c.markAsTouched());
    if (controles.some((c) => c.invalid)) {
      const r = this.raiz()?.nativeElement;
      if (r) enfocarPrimerInvalido(r);
      return;
    }
    this.error.set(null);
    if (this.paso() < 3) {
      this.paso.update((p) => p + 1);
      return;
    }
    await this.enviar();
  }

  private async enviar(): Promise<void> {
    if (!SLUG_VALIDO.test(this.slug)) {
      this.error.set('Este enlace no está disponible. Revisa el enlace o llama a la clínica.');
      return;
    }
    const v = this.form.getRawValue();
    this.enCurso.set(true);
    try {
      await this.servicio.registrar({
        clinicaSlug: this.slug,
        nombres: v.nombres.trim(),
        apellidos: v.apellidos.trim(),
        fechaNacimiento: fechaNacimientoAIso(v.nacimiento)!,
        celular: celularParaPortal(celular8Digitos(v.celular)!),
        ...(v.correo.trim() ? { correo: v.correo.trim() } : {}),
        ...(v.dpi.trim() ? { dpi: dpiLimpio(v.dpi) } : {}),
        password: v.password,
        terminosVersion: TERMINOS_VERSION,
        privacidadVersion: PRIVACIDAD_VERSION,
      });
      this.form.reset(); // la contraseña y los datos no se quedan en memoria
      this.enviada.set(true);
    } catch (e) {
      const err = leerError(e);
      const s = esperaTras429(e);
      if (s) this.espera.iniciar(s);
      if (err.codigo === 'MENOR_DE_EDAD') this.paso.set(1);
      else if (err.codigo === 'PASSWORD_DEBIL') this.paso.set(2);
      this.error.set(mensajePortal(e));
    } finally {
      this.enCurso.set(false);
    }
  }
}
