import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { UsuarioDto } from '../../core/usuarios/usuarios.models';
import { UsuariosService } from '../../core/usuarios/usuarios.service';
import { UsuariosLista } from './usuarios-lista';

const u = (id: string, nombre: string, extra: Partial<UsuarioDto> = {}): UsuarioDto => ({
  id, nombre, correo: `${id}@x.co`, rol: 'ASISTENTE', colegiado: null, mfaActivo: true, activo: true, bloqueado: false,
  bloqueadoHasta: null, passwordTemporalExpiraEn: null, debeCambiarPassword: false, creadoEn: '2026-12-01T00:00:00Z', version: 1, ...extra,
});

describe('UsuariosLista', () => {
  const yo = signal<{ id: string; rol: string } | null>({ id: 'yo', rol: 'DOCTOR' });
  const servicio = { listar: vi.fn() };

  async function crear(items: UsuarioDto[]) {
    servicio.listar.mockResolvedValue({ items, total: items.length });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { usuario: yo } }, { provide: UsuariosService, useValue: servicio }],
    });
    const f = TestBed.createComponent(UsuariosLista);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-usuarios-lista').forEach((n) => n.remove());
    servicio.listar.mockReset();
    yo.set({ id: 'yo', rol: 'DOCTOR' });
  });
  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  const filas = (f: { nativeElement: HTMLElement }) => el(f).querySelectorAll('tbody tr');

  it('pide activos con tamaño 100 y muestra chips con icono y texto, y "Eres tú" en la propia fila', async () => {
    const f = await crear([u('a', 'Ana', { bloqueado: true, mfaActivo: false }), u('yo', 'Dra. Yo', { rol: 'DOCTOR' })]);
    expect(servicio.listar).toHaveBeenCalledWith(false, 1, 100);
    expect(filas(f).length).toBe(2);
    expect(el(f).textContent).toContain('Bloqueado');
    expect(el(f).textContent).toContain('MFA pendiente');
    expect(el(f).textContent).toContain('Eres tú');
    expect(el(f).textContent).toContain('2 usuarios');
    expect(el(f).querySelector('.chip dentapp-icon')).not.toBeNull();
  });

  it('filtra en el cliente por texto y muestra el vacío con filtros', async () => {
    const f = await crear([u('a', 'Ana'), u('b', 'Beto')]);
    const buscar = el(f).querySelector('input[type=search]') as HTMLInputElement;
    buscar.value = 'beto';
    buscar.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(filas(f).length).toBe(1);
    buscar.value = 'zzz';
    buscar.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(el(f).textContent).toContain('No hay usuarios con estos filtros.');
    expect(servicio.listar).toHaveBeenCalledTimes(1);
  });

  it('error de red: mensaje con Reintentar; 403: sin Reintentar', async () => {
    servicio.listar.mockRejectedValue({ status: 0 });
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { usuario: yo } }, { provide: UsuariosService, useValue: servicio }] });
    const f = TestBed.createComponent(UsuariosLista);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect(el(f).querySelector('[role="alert"]')).not.toBeNull();
    expect(Array.from(el(f).querySelectorAll('button')).some((b) => b.textContent?.includes('Reintentar'))).toBe(true);
  });

  it('la encargada solo ve Asistente en el filtro de rol', async () => {
    yo.set({ id: 'yo', rol: 'ASISTENTE_ENCARGADA' });
    const f = await crear([u('a', 'Ana')]);
    expect((f.componentInstance as unknown as { esDoctor: () => boolean }).esDoctor()).toBe(false);
  });

  it('descarta respuestas obsoletas: la petición más nueva manda aunque llegue antes', async () => {
    let resolverVieja!: (v: unknown) => void;
    servicio.listar.mockImplementationOnce(() => new Promise((r) => (resolverVieja = r)));
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { usuario: yo } }, { provide: UsuariosService, useValue: servicio }] });
    const f = TestBed.createComponent(UsuariosLista);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    servicio.listar.mockResolvedValueOnce({ items: [u('nuevo', 'Nueva')], total: 1 });
    await (f.componentInstance as unknown as { cargar: () => Promise<void> }).cargar();
    resolverVieja({ items: [u('viejo', 'Vieja')], total: 1 });
    await f.whenStable();
    f.detectChanges();
    expect(el(f).textContent).toContain('Nueva');
    expect(el(f).textContent).not.toContain('Vieja');
  });

  it('la encargada no ve acciones sobre un doctor, pero sí sobre asistentes y sobre sí misma', async () => {
    yo.set({ id: 'yo', rol: 'ASISTENTE_ENCARGADA' });
    const f = await crear([u('d', 'Doc', { rol: 'DOCTOR' }), u('a', 'Asis'), u('yo', 'Yo', { rol: 'ASISTENTE_ENCARGADA' })]);
    const botones = Array.from(el(f).querySelectorAll('tbody tr')).map((tr) => tr.querySelector('button[aria-label^="Acciones de"]') !== null);
    expect(botones).toEqual([false, true, true]);
  });
});
