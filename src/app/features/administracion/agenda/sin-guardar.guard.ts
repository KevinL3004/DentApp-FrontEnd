import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { firstValueFrom } from 'rxjs';

/** Pantallas con formulario que avisan antes de descartar lo escrito (UA-14). */
export interface ConCambios {
  hayCambios(): boolean;
}

export const sinGuardarGuard: CanDeactivateFn<ConCambios> = async (pantalla) => {
  if (!pantalla.hayCambios()) return true;
  const dialogo = inject(MatDialog);
  // El diálogo se carga en diferido: el guard está en las rutas y no debe pesar en el bundle inicial.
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
};
