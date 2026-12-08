import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { of } from 'rxjs';
import { ConCambios, protegerSalida, sinGuardarGuard } from './sin-guardar.guard';

describe('sinGuardarGuard (UA-14)', () => {
  const abrir = vi.spyOn(MatDialog.prototype, 'open');
  afterEach(() => abrir.mockReset());
  afterAll(() => abrir.mockRestore());

  const correr = (pantalla: ConCambios) =>
    TestBed.runInInjectionContext(() => sinGuardarGuard(pantalla, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot));

  it('sin cambios deja salir sin preguntar', async () => {
    expect(await correr({ hayCambios: () => false })).toBe(true);
    expect(abrir).not.toHaveBeenCalled();
  });

  it('con cambios pregunta con «Seguir editando» como botón de cancelar y respeta la decisión', async () => {
    abrir.mockReturnValue({ afterClosed: () => of(undefined) } as never);
    expect(await correr({ hayCambios: () => true })).toBe(false);
    const cfg = abrir.mock.calls[0][1] as { data: { titulo: string; cuerpo: string; accion: string; cancelar: string } };
    expect(cfg.data).toMatchObject({ titulo: '¿Salir sin guardar?', cuerpo: 'Tienes cambios sin guardar.', accion: 'Salir sin guardar', cancelar: 'Seguir editando' });

    abrir.mockReturnValue({ afterClosed: () => of(true) } as never);
    expect(await correr({ hayCambios: () => true })).toBe(true);
  });
});

describe('protegerSalida (beforeunload)', () => {
  @Component({ selector: 'dentapp-prueba-salida', template: '' })
  class Prueba {
    cambios = false;
    constructor() {
      protegerSalida(() => this.cambios);
    }
  }
  const evento = () => {
    const ev = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(ev);
    return ev;
  };

  it('con cambios cancela el cierre; sin cambios no; y se desregistra al destruir', () => {
    const f = TestBed.createComponent(Prueba);
    expect(evento().defaultPrevented).toBe(false);
    f.componentInstance.cambios = true;
    expect(evento().defaultPrevented).toBe(true);
    f.destroy();
    expect(evento().defaultPrevented).toBe(false);
  });
});
