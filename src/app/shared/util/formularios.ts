import { FormControl } from '@angular/forms';

/** Mueve el foco al primer control inválido de un formulario (accesibilidad al enviar). */
export function enfocarPrimerInvalido(raiz: HTMLElement): boolean {
  const el = raiz.querySelector<HTMLElement>('input.ng-invalid, textarea.ng-invalid, mat-select.ng-invalid');
  el?.focus();
  return el !== null;
}

/** Códigos de 6 dígitos: quita todo lo que no sea número (pegado con espacios). */
export function soloDigitos(v: string): string {
  return v.replace(/\D/g, '');
}

/** Mantiene el campo de 6 dígitos solo con números (tolera pegar «123 456»). */
export function limpiarCodigo(control: FormControl<string>): void {
  control.valueChanges.subscribe((v) => {
    const limpio = soloDigitos(v).slice(0, 6);
    if (limpio !== v) control.setValue(limpio);
  });
}
