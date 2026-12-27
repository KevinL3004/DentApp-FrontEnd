import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { errorHttp } from '../../../testing/expediente';
import { asentar, boton, textoDe } from '../../../testing/portal-admin';
import { AccionPortalDialogo, DatosAccionPortal } from './accion-dialogo';

describe('AccionPortalDialogo', () => {
  const ref = { close: vi.fn(), disableClose: false };
  let fixture: ComponentFixture<AccionPortalDialogo>;
  const el = () => fixture.nativeElement as HTMLElement;

  function montar(datos: Partial<DatosAccionPortal>) {
    const completos: DatosAccionPortal = { titulo: 'Denegar', accion: 'Denegar solicitud', ejecutar: vi.fn().mockResolvedValue(undefined), ...datos };
    TestBed.configureTestingModule({ imports: [AccionPortalDialogo], providers: [{ provide: MAT_DIALOG_DATA, useValue: completos }, { provide: MatDialogRef, useValue: ref }] });
    fixture = TestBed.createComponent(AccionPortalDialogo);
    fixture.detectChanges();
    return completos;
  }
  const escribirMotivo = (t: string) => {
    const campo = el().querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!;
    campo.value = t;
    campo.dispatchEvent(new Event('input'));
  };
  const confirmar = async () => {
    boton(el(), 'Denegar solicitud')!.click();
    await asentar(fixture);
  };
  const elegir = (i: number) => {
    el().querySelectorAll<HTMLInputElement>('mat-radio-button input')[i].click();
    fixture.detectChanges();
  };
  beforeEach(() => {
    ref.close.mockReset();
    ref.disableClose = false;
  });

  it('con motivo obligatorio: vacío no ejecuta y lo pide; con texto ejecuta recortado y cierra con true', async () => {
    const d = montar({ motivo: { etiqueta: 'Motivo', max: 200 } });
    await confirmar();
    expect(d.ejecutar).not.toHaveBeenCalled();
    expect(textoDe(el())).toContain('Escribe el motivo.');
    escribirMotivo('  duplicada  ');
    await confirmar();
    expect(d.ejecutar).toHaveBeenCalledWith({ motivo: 'duplicada' });
    expect(ref.close).toHaveBeenCalledWith(true);
  });

  it('exige elegir una opción y el método de verificación antes de ejecutar', async () => {
    const d = montar({
      opciones: { leyenda: 'Motivo de la revocación', items: [{ valor: 'A', texto: 'Uno' }, { valor: 'B', texto: 'Dos' }] },
      metodo: true,
      accion: 'Revocar',
    });
    boton(el(), 'Revocar')!.click();
    await asentar(fixture);
    expect(textoDe(el())).toContain('Elige una opción');
    elegir(1);
    boton(el(), 'Revocar')!.click();
    await asentar(fixture);
    expect(textoDe(el())).toContain('Indica cómo verificaste la identidad.');
    expect(d.ejecutar).not.toHaveBeenCalled();
    elegir(2);
    boton(el(), 'Revocar')!.click();
    await asentar(fixture);
    expect(d.ejecutar).toHaveBeenCalledWith({ opcion: 'B', metodo: expect.any(String) });
  });

  it.each([
    [403, undefined, 'Tu rol no permite esta acción.'],
    [500, undefined, 'No se pudo completar. Inténtalo de nuevo.'],
    [422, 'IDENTIDAD_NO_COINCIDE', 'El DPI o la fecha de nacimiento no coinciden'],
  ])('error %s %s: muestra el texto y deja reintentar', async (status, codigo, texto) => {
    const ejecutar = vi.fn().mockRejectedValueOnce(errorHttp(status, codigo));
    montar({ ejecutar });
    await confirmar();
    expect(textoDe(el())).toContain(texto);
    expect(ref.close).not.toHaveBeenCalled();
    expect(ref.disableClose).toBe(false);
    expect(boton(el(), 'Denegar solicitud')!.disabled).toBe(false);
  });

  it('404 (ya no existe): cierra pidiendo recargar la lista, igual que un 409 resuelto por otra persona', async () => {
    montar({ ejecutar: vi.fn().mockRejectedValueOnce(errorHttp(404)) });
    await confirmar();
    expect(ref.close).toHaveBeenCalledWith({ recargar: expect.stringContaining('No encontramos esta información.') });
  });

  it('409 resuelto por otra persona: cierra pidiendo recargar con el texto', async () => {
    montar({ ejecutar: vi.fn().mockRejectedValueOnce(errorHttp(409, 'SOLICITUD_RESUELTA')) });
    await confirmar();
    expect(ref.close).toHaveBeenCalledWith({ recargar: 'Otra persona ya resolvió esta solicitud.' });
  });

  it('409 de versión: también cierra pidiendo recargar', async () => {
    montar({ ejecutar: vi.fn().mockRejectedValueOnce(errorHttp(409, 'VERSION_DESACTUALIZADA')) });
    await confirmar();
    expect(ref.close).toHaveBeenCalledWith({ recargar: expect.stringContaining('Otra persona modificó esto') });
  });

  it('429 de acciones de acceso: texto del límite por hora y espera de 30 s en el botón', async () => {
    montar({ limiteAcceso: true, ejecutar: vi.fn().mockRejectedValueOnce(errorHttp(429)) });
    await confirmar();
    expect(textoDe(el())).toContain('Llegaste al límite de acciones de acceso por hora. Se avisó al doctor.');
    expect(boton(el(), 'Denegar solicitud')!.disabled).toBe(true);
    expect(textoDe(el())).toContain('(30 s)');
  });

  it('429 genérico: texto de demasiados intentos', async () => {
    montar({ ejecutar: vi.fn().mockRejectedValueOnce(errorHttp(429)) });
    await confirmar();
    expect(textoDe(el())).toContain('Demasiados intentos');
  });

  it('mientras envía bloquea el cierre y no permite un doble envío', async () => {
    let soltar!: () => void;
    const ejecutar = vi.fn().mockReturnValue(new Promise<void>((r) => (soltar = r)));
    montar({ ejecutar });
    boton(el(), 'Denegar solicitud')!.click();
    fixture.detectChanges();
    expect(ref.disableClose).toBe(true);
    boton(el(), 'Procesando')!.click();
    expect(ejecutar).toHaveBeenCalledTimes(1);
    soltar();
    await asentar(fixture);
    expect(ref.close).toHaveBeenCalledWith(true);
  });
});
