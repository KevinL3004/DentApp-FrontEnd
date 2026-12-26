import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture } from '@angular/core/testing';
import { signal } from '@angular/core';
import { CuentaPortal, EnlacePortal } from '../app/core/portal/portal.models';

export const errorPortal = (status: number, codigo?: string, headers?: Record<string, string>) =>
  new HttpErrorResponse({ status, error: { codigo, mensaje: 'texto interno' }, headers: headers ? (new Headers(headers) as never) : undefined });

export const enlacePortal = (id = 'e1', extra: Partial<EnlacePortal> = {}): EnlacePortal =>
  ({ enlaceId: id, clinica: { nombre: 'Clínica Sonrisa', telefono: '+502 2222-3333' }, relacion: 'TITULAR', paciente: { nombres: 'Ana' }, suspendido: false, ...extra }) as EnlacePortal;

export const cuentaPortal = (enlaces: EnlacePortal[] = [enlacePortal()]): CuentaPortal =>
  ({ nombres: 'Ana', apellidos: 'Pérez', celular: '+50255551234', correo: null, enlaces, solicitudes: [] }) as unknown as CuentaPortal;

/** Sesión del paciente falsa: solo las señales y métodos que usan las pantallas. */
export function sesionFalsa(enlaces: EnlacePortal[] = [enlacePortal()]) {
  const cuenta = signal<CuentaPortal | null>(cuentaPortal(enlaces));
  const enlaceActivo = signal<EnlacePortal | null>(enlaces[0] ?? null);
  return {
    cuenta,
    enlaces: signal(enlaces),
    enlaceActivo,
    enlaceId: signal<string | null>(enlaces[0]?.enlaceId ?? null),
    autenticado: signal(true),
    debeCambiarPassword: signal(false),
    aviso: signal<string | null>(null),
    salidaPendiente: signal(false),
    login: vi.fn(),
    cargarCuenta: vi.fn().mockResolvedValue(cuentaPortal(enlaces)),
    cambiarPassword: vi.fn(),
    cerrarSesion: vi.fn().mockResolvedValue(undefined),
    cuentaEliminada: vi.fn(),
    elegirEnlace: vi.fn(),
    consumirAviso: vi.fn().mockReturnValue(null),
    reintentarCierre: vi.fn(),
    expirar: vi.fn(),
  };
}

/** Escribe en el campo n-ésimo (en orden de aparición) y avisa al formulario. */
export function escribir(fixture: ComponentFixture<unknown>, indice: number, texto: string): void {
  const campos = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input:not([type=radio]):not([type=checkbox]):not([type=file])');
  campos[indice].value = texto;
  campos[indice].dispatchEvent(new Event('input'));
}

export function enviar(fixture: ComponentFixture<unknown>): void {
  (fixture.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));
}

export const texto = (fixture: ComponentFixture<unknown>): string => ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

export const clic = (fixture: ComponentFixture<unknown>, textoBoton: string): void => {
  const boton = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('button, a, [role=tab]')].find((b) => (b.textContent ?? '').trim().startsWith(textoBoton));
  if (!boton) throw new Error(`No hay botón «${textoBoton}»`);
  boton.click();
};

export const esperar = async (fixture: ComponentFixture<unknown>, veces = 3): Promise<void> => {
  for (let i = 0; i < veces; i++) {
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    fixture.detectChanges();
  }
};
