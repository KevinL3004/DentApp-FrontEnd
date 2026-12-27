import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { authCon, errorHttp } from '../../../testing/expediente';
import { asentar, boton, textoDe } from '../../../testing/portal-admin';
import { AccesoPortal as Acceso } from '../../core/portal-admin/portal-admin.models';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { AccesoPortal } from './acceso-portal';
import { PasswordTemporalPortalDialogo } from './password-temporal-portal';

const acceso = (extra: Partial<Acceso> = {}): Acceso => ({
  enlaceId: 'e1',
  relacion: 'TITULAR',
  cuenta: { id: 'cta-1', nombres: 'Ana', celularParcial: '****1234' },
  aprobadoEn: '2027-01-05T15:00:00.000Z',
  suspendido: false,
  ...extra,
});

@Component({ imports: [AccesoPortal], template: `<dentapp-acceso-portal [pacienteId]="id()" />` })
class Anfitrion {
  readonly id = signal('pac-1');
}

describe('AccesoPortal (A2)', () => {
  const api = { accesos: vi.fn(), revocar: vi.fn(), reactivar: vi.fn() };
  const abrir = vi.fn();
  let fixture: ComponentFixture<Anfitrion>;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => textoDe(el());

  async function montar(rol: 'DOCTOR' | 'ASISTENTE_ENCARGADA' | 'ASISTENTE' = 'DOCTOR') {
    TestBed.configureTestingModule({ imports: [Anfitrion], providers: [authCon(rol), { provide: PortalAdminService, useValue: api }] });
    TestBed.inject(MatDialog).open = abrir as never;
    vi.spyOn(TestBed.inject(MatSnackBar), 'open').mockReturnValue(undefined as never);
    fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    await asentar(fixture);
  }
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset());
    abrir.mockReset();
  });

  it('sin accesos: lo dice', async () => {
    api.accesos.mockResolvedValue([]);
    await montar();
    expect(texto()).toContain('Este paciente no tiene acceso al portal.');
  });

  it('lista los accesos con relación, nombre y celular parcial; marca el suspendido', async () => {
    api.accesos.mockResolvedValue([acceso(), acceso({ enlaceId: 'e2', relacion: 'TUTOR', suspendido: true, cuenta: { id: 'cta-2', nombres: 'Rosa', celularParcial: null } })]);
    await montar();
    expect(texto()).toContain('Ana · ****1234');
    expect(texto()).toContain('Rosa');
    expect(texto()).toContain('Suspendido');
    expect(boton(el(), 'Revocar acceso')).toBeDefined();
    expect(boton(el(), 'Reactivar acceso')).toBeDefined();
  });

  it('error 500 con Reintentar; 403 y 429 con su texto', async () => {
    api.accesos.mockRejectedValueOnce(errorHttp(500)).mockResolvedValueOnce([acceso()]);
    await montar();
    expect(texto()).toContain('No se pudo cargar. Inténtalo de nuevo.');
    boton(el(), 'Reintentar')!.click();
    await asentar(fixture);
    expect(texto()).toContain('Ana');
    TestBed.resetTestingModule();
    api.accesos.mockRejectedValueOnce(errorHttp(403));
    await montar();
    expect(texto()).toContain('No tienes acceso a esta sección.');
    TestBed.resetTestingModule();
    api.accesos.mockRejectedValueOnce(errorHttp(429));
    await montar();
    expect(boton(el(), 'Reintentar')!.disabled).toBe(true);
  });

  describe('permisos', () => {
    it('la ASISTENTE ve los accesos pero ninguna acción', async () => {
      api.accesos.mockResolvedValue([acceso(), acceso({ enlaceId: 'e2', suspendido: true })]);
      await montar('ASISTENTE');
      expect(texto()).toContain('Ana');
      expect(boton(el(), 'Revocar acceso')).toBeUndefined();
      expect(boton(el(), 'Reactivar acceso')).toBeUndefined();
      expect(boton(el(), 'Dar contraseña temporal')).toBeUndefined();
    });

    it.each(['DOCTOR', 'ASISTENTE_ENCARGADA'] as const)('%s puede revocar', async (rol) => {
      api.accesos.mockResolvedValue([acceso()]);
      await montar(rol);
      expect(boton(el(), 'Revocar acceso')).toBeDefined();
    });
  });

  describe('contraseña temporal', () => {
    it.each(['DOCTOR', 'ASISTENTE_ENCARGADA'] as const)('con la forma real del API, %s ve el botón', async (rol) => {
      api.accesos.mockResolvedValue([acceso()]);
      await montar(rol);
      expect(boton(el(), 'Dar contraseña temporal')).toBeDefined();
    });

    it('con la forma real del API, la ASISTENTE no ve el botón', async () => {
      api.accesos.mockResolvedValue([acceso()]);
      await montar('ASISTENTE');
      expect(boton(el(), 'Dar contraseña temporal')).toBeUndefined();
    });

    it('abre el diálogo con solo el cuentaId (la clave nunca viaja en data)', async () => {
      api.accesos.mockResolvedValue([acceso({ cuenta: { id: 'cta-9', nombres: 'Ana', celularParcial: null } })]);
      await montar();
      boton(el(), 'Dar contraseña temporal')!.click();
      expect(abrir).toHaveBeenCalledWith(PasswordTemporalPortalDialogo, expect.objectContaining({ data: { cuentaId: 'cta-9' }, closeOnNavigation: true }));
    });
  });

  describe('revocar', () => {
    it('titular: confirma sin motivo y recarga; usa PERSONAL', async () => {
      const cierre = new Subject<unknown>();
      abrir.mockReturnValue({ afterClosed: () => cierre });
      api.accesos.mockResolvedValue([acceso()]);
      api.revocar.mockResolvedValue(undefined);
      await montar();
      boton(el(), 'Revocar acceso')!.click();
      const datos = abrir.mock.calls[0][1].data;
      expect(datos.opciones).toBeUndefined();
      await datos.ejecutar({});
      expect(api.revocar).toHaveBeenCalledWith('e1', 'PERSONAL');
      api.accesos.mockResolvedValue([]);
      cierre.next(true);
      await asentar(fixture);
      expect(api.accesos).toHaveBeenCalledTimes(2);
    });

    it('tutor: pide el motivo (revocar / tutor revocado)', async () => {
      abrir.mockReturnValue({ afterClosed: () => new Subject() });
      api.accesos.mockResolvedValue([acceso({ relacion: 'TUTOR' })]);
      api.revocar.mockResolvedValue(undefined);
      await montar();
      boton(el(), 'Revocar acceso')!.click();
      const datos = abrir.mock.calls[0][1].data;
      expect(datos.opciones.items.map((i: { valor: string }) => i.valor)).toEqual(['PERSONAL', 'TUTOR_REVOCADO']);
      await datos.ejecutar({ opcion: 'TUTOR_REVOCADO' });
      expect(api.revocar).toHaveBeenCalledWith('e1', 'TUTOR_REVOCADO');
    });

    it('si otra persona ya lo resolvió: recarga y muestra el motivo', async () => {
      const cierre = new Subject<unknown>();
      abrir.mockReturnValue({ afterClosed: () => cierre });
      api.accesos.mockResolvedValue([acceso()]);
      await montar();
      boton(el(), 'Revocar acceso')!.click();
      cierre.next({ recargar: 'Otra persona modificó esto mientras lo veías. Recarga para ver los cambios.' });
      await asentar(fixture);
      expect(texto()).toContain('Otra persona modificó esto mientras lo veías.');
      expect(api.accesos).toHaveBeenCalledTimes(2);
    });
  });

  describe('reactivar', () => {
    it('pide el método de verificación que exige el API, usa el texto del límite por hora y queda auditado', async () => {
      abrir.mockReturnValue({ afterClosed: () => new Subject() });
      api.accesos.mockResolvedValue([acceso({ suspendido: true })]);
      api.reactivar.mockResolvedValue(undefined);
      await montar();
      boton(el(), 'Reactivar acceso')!.click();
      const datos = abrir.mock.calls[0][1].data;
      expect(datos.metodo).toBe(true);
      expect(datos.limiteAcceso).toBe(true);
      expect(datos.cuerpo).toContain('auditoría');
      await datos.ejecutar({ metodo: 'LLAMADA_NUMERO_FICHA' });
      expect(api.reactivar).toHaveBeenCalledWith('e1', 'LLAMADA_NUMERO_FICHA');
    });
  });

  it('cambiar de paciente recarga y descarta la respuesta tardía del anterior', async () => {
    let soltarViejo!: (a: Acceso[]) => void;
    api.accesos.mockImplementationOnce(() => new Promise<Acceso[]>((r) => (soltarViejo = r))).mockResolvedValueOnce([acceso({ cuenta: { id: 'cta-3', nombres: 'Nuevo', celularParcial: null } })]);
    TestBed.configureTestingModule({ imports: [Anfitrion], providers: [authCon('DOCTOR'), { provide: PortalAdminService, useValue: api }] });
    fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    fixture.componentInstance.id.set('pac-2');
    fixture.detectChanges();
    await asentar(fixture);
    soltarViejo([acceso({ cuenta: { id: 'cta-4', nombres: 'Viejo', celularParcial: null } })]);
    await asentar(fixture);
    expect(api.accesos).toHaveBeenNthCalledWith(1, 'pac-1');
    expect(api.accesos).toHaveBeenNthCalledWith(2, 'pac-2');
    expect(texto()).toContain('Nuevo');
    expect(texto()).not.toContain('Viejo');
  });
});
