import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';
import {
  CambiosUsuario,
  ListaUsuarios,
  NuevoUsuario,
  PasswordTemporal,
  UsuarioDto,
} from './usuarios.models';

@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private readonly api = inject(Api);

  listar(incluirInactivos: boolean, pagina = 1, tamano = 100): Promise<ListaUsuarios> {
    return firstValueFrom(this.api.get<ListaUsuarios>('/usuarios', { incluirInactivos, pagina, tamano }));
  }
  obtener(id: string): Promise<UsuarioDto> {
    return firstValueFrom(this.api.get<UsuarioDto>(`/usuarios/${id}`));
  }
  crear(datos: NuevoUsuario): Promise<{ usuario: UsuarioDto } & PasswordTemporal> {
    return firstValueFrom(this.api.post<{ usuario: UsuarioDto } & PasswordTemporal>('/usuarios', datos));
  }
  editar(id: string, cambios: CambiosUsuario): Promise<UsuarioDto> {
    return firstValueFrom(this.api.patch<UsuarioDto>(`/usuarios/${id}`, cambios));
  }
  actualizarMe(nombre: string, version: number): Promise<UsuarioDto> {
    return firstValueFrom(this.api.patch<UsuarioDto>('/usuarios/me', { nombre, version }));
  }
  me(): Promise<UsuarioDto> {
    return firstValueFrom(this.api.get<UsuarioDto>('/usuarios/me'));
  }
  desactivar(id: string): Promise<unknown> {
    return firstValueFrom(this.api.post(`/usuarios/${id}/desactivacion`));
  }
  reactivar(id: string): Promise<unknown> {
    return firstValueFrom(this.api.post(`/usuarios/${id}/reactivacion`));
  }
  desbloquear(id: string): Promise<unknown> {
    return firstValueFrom(this.api.post(`/usuarios/${id}/desbloqueo`));
  }
  restablecerMfa(id: string): Promise<unknown> {
    return firstValueFrom(this.api.post(`/usuarios/${id}/mfa/restablecimiento`));
  }
  passwordTemporal(id: string): Promise<PasswordTemporal> {
    return firstValueFrom(this.api.post<PasswordTemporal>(`/usuarios/${id}/password-temporal`));
  }
}
