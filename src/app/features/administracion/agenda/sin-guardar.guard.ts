import { DestroyRef, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { firstValueFrom } from 'rxjs';

/** Pantallas con formulario que avisan antes de descartar lo escrito (UA-14). */
export interface ConCambios {
  hayCambios(): boolean;
}

/** «¿Salir sin guardar?» con foco en «Seguir editando». Devuelve `true` si la persona decide salir. */
export async function confirmarSalirSinGuardar(dialogo: MatDialog): Promise<boolean> {
  // El diálogo se carga en diferido: esto se usa desde las rutas y no debe pesar en el bundle inicial.
  const { Confirmar } = await import('../../../shared/dialogos/confirmar');
  const ref = dialogo.open(Confirmar, {
    maxWidth: '480px',
    data: {
      titulo: '¿Salir sin guardar?',
      cuerpo: 'Tienes cambios sin guardar.',
      accion: 'Salir sin guardar',
      cancelar: 'Seguir editando',
      ejecutar: async () => true,
    },
  });
  return (await firstValueFrom(ref.afterClosed())) === true;
}

export const sinGuardarGuard: CanDeactivateFn<ConCambios> = (pantalla) => {
  if (!pantalla.hayCambios()) return true;
  return confirmarSalirSinGuardar(inject(MatDialog));
};

/** Al cerrar o recargar la pestaña con cambios sin guardar, el navegador pide confirmación. Llamar en el constructor. */
export function protegerSalida(hayCambios: () => boolean): void {
  const alSalir = (ev: BeforeUnloadEvent) => {
    if (!hayCambios()) return;
    ev.preventDefault();
    ev.returnValue = '';
  };
  window.addEventListener('beforeunload', alSalir);
  inject(DestroyRef).onDestroy(() => window.removeEventListener('beforeunload', alSalir));
}
