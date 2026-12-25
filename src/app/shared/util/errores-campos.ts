import { AbstractControl } from '@angular/forms';

/** Pone (o quita) el texto de error de cada control: lo muestran `dentapp-campo` y `dentapp-monto-campo` como error `api`. */
export function ponerErrores(controles: Record<string, AbstractControl>, errores: Record<string, string | undefined>): void {
  for (const [nombre, control] of Object.entries(controles)) {
    const texto = errores[nombre];
    control.setErrors(texto ? { api: texto } : null);
    if (texto) control.markAsTouched();
  }
}
