import { Rol } from '../auth/auth.models';

export interface UsuarioDto {
  id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  colegiado: string | null;
  mfaActivo: boolean;
  activo: boolean;
  bloqueado: boolean;
  bloqueadoHasta: string | null;
  debeCambiarPassword: boolean;
  passwordTemporalExpiraEn: string | null;
  creadoEn: string;
  version: number;
}

export interface ListaUsuarios {
  items: UsuarioDto[];
  total: number;
}

export interface PasswordTemporal {
  passwordTemporal: string;
  passwordTemporalExpiraEn: string;
}

export interface NuevoUsuario {
  nombre: string;
  correo: string;
  rol: Rol;
  colegiado?: string;
}

export interface CambiosUsuario {
  nombre?: string;
  correo?: string;
  rol?: Rol;
  colegiado?: string;
  version: number;
}
