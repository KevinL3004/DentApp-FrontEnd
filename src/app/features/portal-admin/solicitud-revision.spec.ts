import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { AgendaService } from '../../core/agenda/agenda.service';
import { PacientesService } from '../../core/pacientes/pacientes.service';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { authCon, errorHttp } from '../../../testing/expediente';
import { SOLICITUD_ID, asentar, boton, solicitud, sugerencia, textoDe } from '../../../testing/portal-admin';
import { PortalSolicitudRevision } from './solicitud-revision';

describe('PortalSolicitudRevision (A1b)', () => {
  const api = { solicitudes: vi.fn(), aprobar: vi.fn(), denegar: vi.fn() };
  const agenda = { configuracion: vi.fn() };
  const pacientes = { buscar: vi.fn() };
  const abrir = vi.fn();
  let fixture: ComponentFixture<PortalSolicitudRevision>;
  let navegar: ReturnType<typeof vi.spyOn>;
  let snack: ReturnType<typeof vi.spyOn>;
  const el = () => fixture.nativeElement as HTMLElement;

  async function montar(rol: 'DOCTOR' | 'ASISTENTE_ENCARGADA' | 'ASISTENTE' = 'DOCTOR', id = SOLICITUD_ID) {
    TestBed.configureTestingModule({
      imports: [PortalSolicitudRevision],
      providers: [
        provideRouter([]),
        authCon(rol),
        { provide: PortalAdminService, useValue: api },
        { provide: AgendaService, useValue: agenda },
        { provide: PacientesService, useValue: pacientes },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', id]]) as unknown as import('@angular/router').ParamMap } } },
      ],
    });
    TestBed.inject(MatDialog).open = abrir as never;
    navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    snack = vi.spyOn(TestBed.inject(MatSnackBar), 'open').mockReturnValue(undefined as never);
    fixture = TestBed.createComponent(PortalSolicitudRevision);
    fixture.detectChanges();
    await asentar(fixture);
  }
  const radios = (grupo: string) => [...el().querySelectorAll<HTMLInputElement>(`mat-radio-group[aria-label="${grupo}"] input`)];
  const elegir = (grupo: string, i: number) => {
    radios(grupo)[i].click();
    fixture.detectChanges();
  };
  const aprobar = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await asentar(fixture);
  };
  const texto = () => textoDe(el());

  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset());
    agenda.configuracion.mockReset();
    pacientes.buscar.mockReset();
    abrir.mockReset();
    api.solicitudes.mockResolvedValue([solicitud()]);
  });

  it('muestra lo declarado frente a la ficha sugerida, sin DPI ni celular completos', async () => {
    await montar();
    elegir('Ficha del paciente', 0);
    expect(texto()).toContain('Ana María Pérez');
    expect(texto()).toContain('Termina en 0101');
    expect(texto()).toContain('****1234');
    expect(texto()).toContain('01/05/1990');
    expect(texto()).toContain('Coincide por');
  });

  it('solicitud que ya no está pendiente: estado vacío con vuelta a la bandeja', async () => {
    await montar('DOCTOR', 'otra-id');
    expect(texto()).toContain('Esta solicitud ya no está pendiente o no está disponible.');
    expect(boton(el(), 'Volver a la bandeja')).toBeDefined();
  });

  it('error al cargar: texto por código y Reintentar', async () => {
    api.solicitudes.mockReset();
    api.solicitudes.mockRejectedValueOnce(errorHttp(500)).mockResolvedValueOnce([solicitud()]);
    await montar();
    expect(texto()).toContain('No se pudo cargar. Inténtalo de nuevo.');
    boton(el(), 'Reintentar')!.click();
    await asentar(fixture);
    expect(texto()).toContain('Revisar solicitud');
    expect(el().querySelector('form')).not.toBeNull();
  });

  it('403 al cargar: sin acceso a la sección', async () => {
    api.solicitudes.mockReset();
    api.solicitudes.mockRejectedValueOnce(errorHttp(403));
    await montar();
    expect(texto()).toContain('No tienes acceso a esta sección.');
  });

  describe('permisos', () => {
    it('la ASISTENTE lee, ve el aviso y no tiene Aprobar, Denegar ni verificación', async () => {
      await montar('ASISTENTE');
      expect(texto()).toContain('Solo el doctor o la encargada pueden aprobar o denegar');
      expect(boton(el(), 'Aprobar')).toBeUndefined();
      expect(boton(el(), 'Denegar')).toBeUndefined();
      expect(radios('Método de verificación')).toHaveLength(0);
    });

    it('la ASISTENTE no aprueba aunque dispare el envío del formulario', async () => {
      await montar('ASISTENTE');
      await aprobar();
      expect(api.aprobar).not.toHaveBeenCalled();
    });

    it.each(['DOCTOR', 'ASISTENTE_ENCARGADA'] as const)('%s ve Aprobar y Denegar', async (rol) => {
      await montar(rol);
      expect(boton(el(), 'Aprobar')).toBeDefined();
      expect(boton(el(), 'Denegar')).toBeDefined();
    });
  });

  describe('aprobar', () => {
    it('sin elegir ficha ni método no envía y dice qué falta', async () => {
      await montar();
      await aprobar();
      expect(texto()).toContain('Elige a qué ficha se enlaza.');
      elegir('Ficha del paciente', 0);
      await aprobar();
      expect(texto()).toContain('Elige una de las fichas sugeridas.');
      elegir('Ficha sugerida', 0);
      await aprobar();
      expect(texto()).toContain('Indica cómo verificaste la identidad.');
      expect(api.aprobar).not.toHaveBeenCalled();
    });

    it('enlazar con la ficha sugerida: envía versionEsperada, pacienteId y método; avisa y vuelve a la bandeja', async () => {
      api.aprobar.mockResolvedValue(undefined);
      await montar();
      elegir('Ficha del paciente', 0);
      elegir('Ficha sugerida', 0);
      elegir('Método de verificación', 0);
      await aprobar();
      expect(api.aprobar).toHaveBeenCalledWith(SOLICITUD_ID, { versionEsperada: 2, metodoVerificacion: 'LLAMADA_NUMERO_FICHA', pacienteId: 'p-ficha-1' });
      expect(snack).toHaveBeenCalled();
      expect(navegar).toHaveBeenCalledWith('/portal-admin/solicitudes');
    });

    it('ficha sin DPI y DPI declarado: solo verificación presencial y pide el DPI de la ficha', async () => {
      api.solicitudes.mockResolvedValue([solicitud({ sugerencias: [sugerencia({ ficha: { nombres: 'Ana', apellidos: 'Pérez', fechaNacimiento: '1990-05-01', dpiFinal: null, telefonoParcial: '****1234' }, coincidePor: 'CELULAR' })] })]);
      api.aprobar.mockResolvedValue(undefined);
      await montar();
      elegir('Ficha del paciente', 0);
      elegir('Ficha sugerida', 0);
      expect(radios('Método de verificación')[0].disabled).toBe(true);
      expect(texto()).toContain('La ficha no tiene DPI: solo se puede verificar en persona.');
      elegir('Método de verificación', 1);
      await aprobar();
      expect(texto()).toContain('Escribe el DPI de la ficha (13 dígitos).');
      const dpi = el().querySelector<HTMLInputElement>('input[inputmode="numeric"]')!;
      dpi.value = '2345 67890 1234';
      dpi.dispatchEvent(new Event('input'));
      await aprobar();
      expect(api.aprobar).toHaveBeenCalledWith(SOLICITUD_ID, expect.objectContaining({ metodoVerificacion: 'PRESENCIAL_DPI', dpiFicha: '2345678901234' }));
    });

    it('elegir otro paciente: exige 3 caracteres, muestra resultados y enlaza con el elegido', async () => {
      pacientes.buscar.mockResolvedValue([{ id: 'p-otro', nombres: 'Rosa', apellidos: 'Lima', telefonoParcial: '****9999', proximaCita: null }]);
      api.aprobar.mockResolvedValue(undefined);
      await montar();
      elegir('Ficha del paciente', 1);
      boton(el(), 'Buscar')!.click();
      await asentar(fixture);
      expect(texto()).toContain('Escribe al menos 3 caracteres.');
      expect(pacientes.buscar).not.toHaveBeenCalled();
      const campo = el().querySelector<HTMLInputElement>('input:not([type=radio])')!;
      campo.value = 'Rosa';
      campo.dispatchEvent(new Event('input'));
      boton(el(), 'Buscar')!.click();
      await asentar(fixture);
      expect(texto()).toContain('Rosa Lima');
      elegir('Resultados de la búsqueda', 0);
      elegir('Método de verificación', 0);
      await aprobar();
      expect(api.aprobar).toHaveBeenCalledWith(SOLICITUD_ID, { versionEsperada: 2, metodoVerificacion: 'LLAMADA_NUMERO_FICHA', pacienteId: 'p-otro' });
    });

    it('búsqueda sin resultados y con error', async () => {
      pacientes.buscar.mockResolvedValueOnce([]).mockRejectedValueOnce(errorHttp(500));
      await montar();
      elegir('Ficha del paciente', 1);
      const campo = el().querySelector<HTMLInputElement>('input:not([type=radio])')!;
      campo.value = 'Zzz';
      campo.dispatchEvent(new Event('input'));
      boton(el(), 'Buscar')!.click();
      await asentar(fixture);
      expect(texto()).toContain('No encontramos pacientes con ese dato.');
      boton(el(), 'Buscar')!.click();
      await asentar(fixture);
      expect(texto()).toContain('No se pudo cargar. Inténtalo de nuevo.');
    });

    it('crear paciente nuevo: pide origen, y conserva el mismo id de la ficha al reintentar tras un error', async () => {
      agenda.configuracion.mockResolvedValue({ catalogos: { ORIGEN_PACIENTE: [{ id: 'o1', nombre: 'Redes', activo: true }, { id: 'o2', nombre: 'Viejo', activo: false }] } });
      api.aprobar.mockRejectedValueOnce(errorHttp(500)).mockResolvedValueOnce(undefined);
      await montar();
      elegir('Ficha del paciente', 2);
      await asentar(fixture);
      elegir('Método de verificación', 0);
      await aprobar();
      expect(texto()).toContain('Elige el origen del paciente.');
      (fixture.componentInstance as unknown as { origen: { setValue(v: string): void } }).origen.setValue('o1');
      await aprobar();
      expect(texto()).toContain('No se pudo completar. Inténtalo de nuevo.');
      await aprobar();
      expect(api.aprobar).toHaveBeenCalledTimes(2);
      const [a, b] = api.aprobar.mock.calls.map((c) => c[1].crearPaciente);
      expect(a.id).toBeTruthy();
      expect(b.id).toBe(a.id);
      expect(a.origenId).toBe('o1');
      expect(navegar).toHaveBeenCalledWith('/portal-admin/solicitudes');
    });

    it('dos aprobaciones seguidas con el mismo contenido: tras el éxito el id de la ficha nueva es otro (concluir())', async () => {
      agenda.configuracion.mockResolvedValue({ catalogos: { ORIGEN_PACIENTE: [{ id: 'o1', nombre: 'Redes', activo: true }] } });
      api.aprobar.mockResolvedValue(undefined);
      await montar();
      elegir('Ficha del paciente', 2);
      await asentar(fixture);
      elegir('Método de verificación', 0);
      (fixture.componentInstance as unknown as { origen: { setValue(v: string): void } }).origen.setValue('o1');
      await aprobar();
      await aprobar();
      expect(api.aprobar).toHaveBeenCalledTimes(2);
      expect(api.aprobar.mock.calls[1][1].crearPaciente.id).not.toBe(api.aprobar.mock.calls[0][1].crearPaciente.id);
    });

    it('crear paciente: los orígenes inactivos no se ofrecen', async () => {
      agenda.configuracion.mockResolvedValue({ catalogos: { ORIGEN_PACIENTE: [{ id: 'o1', nombre: 'Redes', activo: true }, { id: 'o2', nombre: 'Viejo', activo: false }] } });
      await montar();
      elegir('Ficha del paciente', 2);
      await asentar(fixture);
      expect((fixture.componentInstance as unknown as { origenes(): { id: string }[] }).origenes().map((o) => o.id)).toEqual(['o1']);
    });

    it('crear paciente sin celular declarado: exige 8 dígitos', async () => {
      api.solicitudes.mockResolvedValue([solicitud({ declarado: { nombres: 'Ana', apellidos: 'Pérez', fechaNacimiento: '1990-05-01', dpiFinal: null, celularParcial: null } })]);
      agenda.configuracion.mockResolvedValue({ catalogos: { ORIGEN_PACIENTE: [{ id: 'o1', nombre: 'Redes', activo: true }] } });
      await montar();
      elegir('Ficha del paciente', 2);
      await asentar(fixture);
      (fixture.componentInstance as unknown as { origen: { setValue(v: string): void } }).origen.setValue('o1');
      elegir('Método de verificación', 0);
      await aprobar();
      expect(texto()).toContain('Escribe el celular de la ficha (8 dígitos).');
      expect(api.aprobar).not.toHaveBeenCalled();
    });

    it('crear paciente de un TUTOR: exige el parentesco', async () => {
      api.solicitudes.mockResolvedValue([solicitud({ tipo: 'TUTOR', sugerencias: [] })]);
      agenda.configuracion.mockResolvedValue({ catalogos: { ORIGEN_PACIENTE: [{ id: 'o1', nombre: 'Redes', activo: true }] } });
      await montar();
      elegir('Ficha del paciente', 1);
      await asentar(fixture);
      (fixture.componentInstance as unknown as { origen: { setValue(v: string): void } }).origen.setValue('o1');
      elegir('Método de verificación', 0);
      await aprobar();
      expect(texto()).toContain('Indica el parentesco de quien pide el acceso.');
    });

    describe('errores del API al aprobar', () => {
      async function aprobarCon(error: unknown) {
        api.aprobar.mockRejectedValueOnce(error);
        await montar();
        elegir('Ficha del paciente', 0);
        elegir('Ficha sugerida', 0);
        elegir('Método de verificación', 0);
        await aprobar();
      }

      it.each([
        [403, undefined, 'Tu rol no permite esta acción.'],
        [404, undefined, 'No encontramos esta información.'],
        [422, 'IDENTIDAD_NO_COINCIDE', 'El DPI o la fecha de nacimiento no coinciden con la ficha.'],
        [422, 'TUTOR_NO_REGISTRADO', 'El tutor no figura en el perfil del menor.'],
        [422, 'CUENTA_NO_DISPONIBLE', 'No se pudo crear la cuenta con esos datos.'],
        [409, 'PACIENTE_YA_ENLAZADO', 'Ese paciente ya tiene una cuenta enlazada.'],
        [500, undefined, 'No se pudo completar. Inténtalo de nuevo.'],
        [0, undefined, 'Necesitas conexión a internet'],
      ])('%s %s: muestra el texto y permite corregir', async (status, codigo, esperado) => {
        await aprobarCon(errorHttp(status, codigo));
        expect(texto()).toContain(esperado);
        expect(boton(el(), 'Aprobar')!.disabled).toBe(false);
        expect(navegar).not.toHaveBeenCalled();
      });

      it('409 de versión: recarga la bandeja y conserva lo elegido', async () => {
        api.solicitudes.mockResolvedValueOnce([solicitud()]).mockResolvedValueOnce([solicitud({ version: 3 })]);
        await aprobarCon(errorHttp(409, 'VERSION_DESACTUALIZADA'));
        expect(texto()).toContain('Otra persona modificó esto mientras lo veías.');
        expect(api.solicitudes).toHaveBeenCalledTimes(2);
        expect(radios('Método de verificación')[0].checked).toBe(true);
        api.aprobar.mockResolvedValueOnce(undefined);
        await aprobar();
        expect(api.aprobar).toHaveBeenLastCalledWith(SOLICITUD_ID, expect.objectContaining({ versionEsperada: 3 }));
      });

      it('409 SOLICITUD_RESUELTA: ya no hay formulario y se explica el motivo', async () => {
        api.solicitudes.mockResolvedValueOnce([solicitud()]).mockResolvedValueOnce([]);
        await aprobarCon(errorHttp(409, 'SOLICITUD_RESUELTA'));
        expect(texto()).toContain('Otra persona ya resolvió esta solicitud.');
        expect(boton(el(), 'Aprobar')).toBeUndefined();
        expect(boton(el(), 'Volver a la bandeja')).toBeDefined();
      });

      it('429: límite por hora del doctor, botón bloqueado 30 s', async () => {
        await aprobarCon(errorHttp(429));
        expect(texto()).toContain('Llegaste al límite de acciones de acceso por hora. Se avisó al doctor.');
        expect(boton(el(), 'Aprobar')!.disabled).toBe(true);
        expect(texto()).toContain('(30 s)');
        api.aprobar.mockClear();
        await aprobar();
        expect(api.aprobar).not.toHaveBeenCalled();
      });
    });

    it('doble envío: mientras aprueba no manda otra petición', async () => {
      let soltar!: () => void;
      api.aprobar.mockReturnValue(new Promise<void>((r) => (soltar = r)));
      await montar();
      elegir('Ficha del paciente', 0);
      elegir('Ficha sugerida', 0);
      elegir('Método de verificación', 0);
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      expect(api.aprobar).toHaveBeenCalledTimes(1);
      soltar();
      await asentar(fixture);
    });
  });

  describe('denegar', () => {
    it('abre el diálogo con motivo interno obligatorio (máx. 200) y la acción usa la versión de la solicitud', async () => {
      const cierre = new Subject<unknown>();
      abrir.mockReturnValue({ afterClosed: () => cierre });
      api.denegar.mockResolvedValue(undefined);
      await montar();
      boton(el(), 'Denegar')!.click();
      const datos = abrir.mock.calls[0][1].data;
      expect(datos.motivo).toEqual({ etiqueta: 'Motivo interno', max: 200 });
      expect(datos.cuerpo).toContain('nunca lo ve');
      expect(datos.destructiva).toBe(true);
      await datos.ejecutar({ motivo: 'Duplicada' });
      expect(api.denegar).toHaveBeenCalledWith(SOLICITUD_ID, 2, 'Duplicada');
      cierre.next(true);
      expect(snack).toHaveBeenCalled();
      expect(navegar).toHaveBeenCalledWith('/portal-admin/solicitudes');
    });

    it('si el diálogo pide recargar (otra persona resolvió), recarga la bandeja y muestra el motivo', async () => {
      const cierre = new Subject<unknown>();
      abrir.mockReturnValue({ afterClosed: () => cierre });
      await montar();
      boton(el(), 'Denegar')!.click();
      api.solicitudes.mockResolvedValueOnce([]);
      cierre.next({ recargar: 'Otra persona ya resolvió esta solicitud.' });
      await asentar(fixture);
      expect(api.solicitudes).toHaveBeenCalledTimes(2);
      expect(navegar).not.toHaveBeenCalled();
    });

    it('cancelar el diálogo no hace nada', async () => {
      const cierre = new Subject<unknown>();
      abrir.mockReturnValue({ afterClosed: () => cierre });
      await montar();
      boton(el(), 'Denegar')!.click();
      cierre.next(undefined);
      expect(navegar).not.toHaveBeenCalled();
      expect(api.denegar).not.toHaveBeenCalled();
    });
  });
});
