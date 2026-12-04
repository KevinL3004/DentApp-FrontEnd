import { IconName } from '../../shared/state/icon';
import { UsuarioDto } from '../../core/usuarios/usuarios.models';
import { soloHora } from '../../shared/util/fechas';

export interface ChipEstado {
  texto: string;
  icono: IconName;
  clase: '' | 'chip--ok' | 'chip--alerta';
}

/** Chips de estado de un usuario (icono + texto, máximo 3). Tolera que falten los campos de fecha del backend. */
export function chipsDe(u: UsuarioDto, ahora = new Date()): ChipEstado[] {
  if (!u.activo) return [{ texto: 'Desactivado', icono: 'block', clase: '' }];
  const chips: ChipEstado[] = [];
  if (u.bloqueado) {
    const hasta = u.bloqueadoHasta ? ` hasta ${soloHora(u.bloqueadoHasta)}` : '';
    chips.push({ texto: `Bloqueado${hasta}`, icono: 'lock', clase: 'chip--alerta' });
  } else {
    chips.push({ texto: 'Activo', icono: 'check_circle', clase: 'chip--ok' });
  }
  chips.push(
    u.mfaActivo
      ? { texto: 'MFA activo', icono: 'verified_user', clase: '' }
      : { texto: 'MFA pendiente', icono: 'shield', clase: 'chip--alerta' },
  );
  if (u.debeCambiarPassword) {
    const vencida = !!u.passwordTemporalExpiraEn && new Date(u.passwordTemporalExpiraEn) < ahora;
    chips.push(
      vencida
        ? { texto: 'Contraseña temporal vencida', icono: 'key', clase: 'chip--alerta' }
        : { texto: 'Contraseña temporal', icono: 'key', clase: '' },
    );
  }
  return chips.slice(0, 3);
}
