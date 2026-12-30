import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { resumenBase } from '../../../testing/inicio';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config.service';
import { ResumenInicio } from '../../core/inicio/inicio.models';
import { InicioService } from '../../core/inicio/inicio.service';
import { Inicio, TEXTO_ERROR_429, TEXTO_ERROR_CONFIG, TEXTO_ERROR_RESUMEN } from './inicio';

interface Pendiente {
  ok: (r: ResumenInicio) => void;
  ko: (e: unknown) => void;
}

describe('Inicio', () => {
  let pedidas: Pendiente[];
  const http = (status: number) => new HttpErrorResponse({ status, statusText: 'x', error: { codigo: 'X' } });

  function create(opciones: { configError?: boolean; nombreSesion?: string } = {}) {
    pedidas = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: InicioService, useValue: { resumen: () => new Promise<ResumenInicio>((ok, ko) => pedidas.push({ ok, ko })) } },
        { provide: AppConfigService, useValue: { configError: () => opciones.configError ?? false } },
        { provide: AuthService, useValue: { usuario: signal(opciones.nombreSesion ? { nombre: opciones.nombreSesion } : null) } },
      ],
    });
    const fixture = TestBed.createComponent(Inicio);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return fixture;
  }

  async function resolver(f: ReturnType<typeof create>, r: ResumenInicio, i = pedidas.length - 1) {
    pedidas[i].ok(r);
    await f.whenStable();
    f.detectChanges();
  }
  async function rechazar(f: ReturnType<typeof create>, e: unknown, i = pedidas.length - 1) {
    pedidas[i].ko(e);
    await f.whenStable();
    f.detectChanges();
  }

  afterEach(() => document.querySelectorAll('dentapp-inicio').forEach((n) => n.remove()));

  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  const texto = (f: { nativeElement: HTMLElement }) => (el(f).textContent ?? '').replace(/\s+/g, ' ');
  const botones = (f: { nativeElement: HTMLElement }) => Array.from(el(f).querySelectorAll('button'));
  const boton = (f: { nativeElement: HTMLElement }, t: string) => botones(f).find((b) => b.textContent?.includes(t))!;

  describe('cargando', () => {
    it('muestra el esqueleto, el estado con aria-busy y pide el resumen una sola vez', () => {
      const f = create({ nombreSesion: 'Dra. Ana López' });
      expect(pedidas.length).toBe(1);
      expect(el(f).querySelector('[role="status"][aria-busy="true"]')?.textContent).toContain('Cargando tu resumen');
      expect(el(f).querySelectorAll('.esqueleto').length).toBeGreaterThan(0);
      expect(el(f).querySelector('.rejilla[aria-hidden="true"]')).not.toBeNull();
      expect(el(f).querySelector('h1')?.textContent).toMatch(/^(Buenos días|Buenas tardes|Buenas noches), Ana López$/);
    });
  });

  describe('con datos y finanzas', () => {
    it('encabezado, cifras, próximas citas, pendientes, finanzas, pacientes y semana', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const t = texto(f);
      expect(el(f).querySelector('h1')?.textContent).toMatch(/, Ana López$/); // sin «Dra.»
      expect(el(f).querySelector('h1')?.textContent).not.toContain('Dra');
      expect(el(f).querySelectorAll('h1').length).toBe(1);
      expect(t).toContain('Clínica Sonrisas · miércoles 30 de diciembre de 2026');
      expect(t).toContain('Actualizado a las 08:14'); // 14:14 UTC = 08:14 en Guatemala
      expect(t).toContain('13 citas');
      expect(el(f).querySelector('.cifras')?.textContent).toContain('No asistieron');
      expect(t).toContain('9:45 a. m.');
      expect(t).toContain('Lucía Gómez');
      expect(t).toContain('Limpieza · Sillón 1 · Dra. Ana López');
      expect(t).toContain('Confirmada');
      expect(t).toContain('Por aceptar');
      expect(t).toContain('Cobrado hoy');
      expect(t).toContain('Q 100.00');
      expect(t).toContain('Q 1,250.50');
      expect(t).toContain('Q 230.00');
      expect(t).toContain('Nuevos este mes');
      expect(t).toContain('Pacientes activos');
      expect(el(f).querySelector('.grafico')?.getAttribute('role')).toBe('img');
      expect(el(f).querySelector('.grafico')?.getAttribute('aria-label')).toContain('miércoles 30 (hoy): 12 citas');
      expect(el(f).querySelectorAll('.col').length).toBe(7);
      expect(el(f).querySelector('[aria-busy="true"]')).toBeNull();
    });

    it('un h2 por tarjeta, cada una como región con nombre', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const regiones = el(f).querySelectorAll('mat-card[role="region"]');
      expect(regiones.length).toBe(5);
      regiones.forEach((r) => {
        const id = r.getAttribute('aria-labelledby')!;
        expect(r.querySelector(`h2#${id}`)).not.toBeNull();
      });
    });

    it('los pendientes con pantalla web son enlaces reales; «citas por aceptar» no (no existe en la web)', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const enlaces = Array.from(el(f).querySelectorAll<HTMLAnchorElement>('a.fila'));
      expect(enlaces.map((a) => a.getAttribute('href'))).toEqual(['/portal-admin/comprobantes', '/portal-admin/solicitudes']);
      expect(enlaces[0].textContent).toContain('Comprobantes por revisar');
      expect(enlaces[0].textContent).toContain('1');
      expect(enlaces[1].textContent).toContain('Al día'); // 0 sigue siendo enlace
      const plana = el(f).querySelector('.fila--plana')!;
      expect(plana.tagName).toBe('DIV');
      expect(plana.textContent).toContain('Citas por aceptar');
      expect(plana.textContent).toContain('2');
      expect(el(f).querySelector('a[href="/pacientes"]')?.textContent).toContain('Ver pacientes');
    });

    it('no enlaza citas, finanzas ni agenda (no hay ruta web)', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const hrefs = Array.from(el(f).querySelectorAll('a')).map((a) => a.getAttribute('href'));
      expect(hrefs.sort()).toEqual(['/pacientes', '/portal-admin/comprobantes', '/portal-admin/solicitudes']);
      expect(texto(f)).toContain('La agenda completa está en la app móvil.');
    });

    it('cita sin motivo ni sillón muestra solo el doctor', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const metas = Array.from(el(f).querySelectorAll('.cita__meta')).map((m) => m.textContent?.trim());
      expect(metas[1]).toBe('Dr. Luis Ruiz');
    });
  });

  describe('sin finanzas (ASISTENTE)', () => {
    it('no dibuja la tarjeta de finanzas ni ningún monto', async () => {
      const f = create();
      const sin: Partial<ResumenInicio> = resumenBase();
      delete sin.finanzas;
      await resolver(f, sin as ResumenInicio);
      expect(el(f).querySelector('.tarjeta--finanzas')).toBeNull();
      expect(texto(f)).not.toContain('Finanzas');
      expect(texto(f)).not.toContain('Q ');
      expect(el(f).querySelectorAll('mat-card[role="region"]').length).toBe(4);
    });
  });

  describe('vacío', () => {
    it('sin citas hoy: mensaje, cifras en 0 visibles y semana sin citas', async () => {
      const f = create();
      const base = resumenBase();
      await resolver(f, {
        ...base,
        hoy: { ...base.hoy, citasTotal: 0, citasPendientes: 0, citasAtendidas: 0, citasNoAsistio: 0, citasCanceladas: 0, proximasCitas: [] },
        pendientes: { comprobantesPorRevisar: 0, solicitudesAccesoPortal: 0, citasPorAceptar: 0 },
        semana: base.semana.map((d) => ({ ...d, citas: 0 })),
      });
      const t = texto(f);
      expect(t).toContain('No hay citas para hoy.');
      expect(t).toContain('0 citas');
      expect(el(f).querySelectorAll('.cifra').length).toBe(3); // «No asistieron» solo si hay
      expect(el(f).querySelector('.citas')).toBeNull();
      expect(t).toContain('Sin citas esta semana.');
      expect(el(f).querySelectorAll('.al-dia').length).toBe(3);
      expect(el(f).querySelectorAll<HTMLElement>('.col__barra').length).toBe(7);
    });

    it('citas hoy pero ninguna activa por delante', async () => {
      const f = create();
      const base = resumenBase();
      await resolver(f, { ...base, hoy: { ...base.hoy, proximasCitas: [] } });
      expect(texto(f)).toContain('No quedan citas por atender hoy.');
    });
  });

  describe('error', () => {
    it('error de red: estado de error con título, mensaje y Reintentar; sin tarjetas', async () => {
      const f = create();
      await rechazar(f, http(0));
      const alerta = el(f).querySelector('[role="alert"]')!;
      expect(alerta.textContent).toContain('No se pudo cargar el resumen');
      expect(alerta.textContent).toContain(TEXTO_ERROR_RESUMEN);
      expect(boton(f, 'Reintentar')).toBeTruthy();
      expect(el(f).querySelector('.rejilla')).toBeNull();
    });

    it('429 usa su propio texto', async () => {
      const f = create();
      await rechazar(f, http(429));
      expect(texto(f)).toContain(TEXTO_ERROR_429);
    });

    it('403 lleva a /sin-acceso', async () => {
      const f = create();
      const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      await rechazar(f, http(403));
      expect(ir).toHaveBeenCalledWith('/sin-acceso');
    });

    it('Reintentar vuelve a pedir, muestra cargando y al llegar el resumen lo dibuja con el foco en el saludo', async () => {
      const f = create();
      await rechazar(f, http(500));
      boton(f, 'Reintentar').click();
      f.detectChanges();
      expect(pedidas.length).toBe(2);
      expect(el(f).querySelector('[aria-busy="true"]')).not.toBeNull();
      await resolver(f, resumenBase());
      expect(el(f).querySelector('.rejilla')).not.toBeNull();
      expect(document.activeElement).toBe(el(f).querySelector('h1'));
    });

    it('un fallo del reintento deja el estado de error con el foco en él', async () => {
      const f = create();
      await rechazar(f, http(500));
      boton(f, 'Reintentar').click();
      await rechazar(f, http(500));
      expect(el(f).querySelector('[role="alert"]')).not.toBeNull();
      expect(document.activeElement).toBe(el(f).querySelector('dentapp-state'));
    });

    it('error de configuración: mensaje propio, no pide la API ni ofrece Reintentar', () => {
      const f = create({ configError: true });
      expect(pedidas.length).toBe(0);
      expect(texto(f)).toContain(TEXTO_ERROR_CONFIG);
      expect(botones(f).some((b) => b.textContent?.trim() === 'Reintentar')).toBe(false);
    });
  });

  describe('actualizar', () => {
    it('conserva los datos mientras actualiza, anuncia y reemplaza al llegar', async () => {
      const f = create();
      await resolver(f, resumenBase());
      boton(f, 'Actualizar').click();
      f.detectChanges();
      expect(pedidas.length).toBe(2);
      expect(texto(f)).toContain('Actualizando…');
      expect(el(f).querySelector('.rejilla')).not.toBeNull(); // sin parpadeo a esqueleto
      expect(el(f).querySelector('.esqueleto')).toBeNull();
      const base = resumenBase();
      await resolver(f, { ...base, generadoEn: '2026-12-30T15:30:00.000Z', pacientes: { nuevosMes: 9, totalActivos: 99 } });
      expect(texto(f)).toContain('Actualizado a las 09:30');
      expect(texto(f)).toContain('99');
      expect(el(f).querySelector('.actualizado')?.getAttribute('aria-live')).toBe('polite');
    });

    it('si falla, mantiene los datos anteriores y lo avisa', async () => {
      const f = create();
      await resolver(f, resumenBase());
      boton(f, 'Actualizar').click();
      await rechazar(f, http(0));
      expect(el(f).querySelector('dentapp-aviso[role="alert"]')?.textContent).toContain('No se pudo actualizar. Mostramos los datos de las 08:14.');
      expect(el(f).querySelector('.rejilla')).not.toBeNull();
      expect(texto(f)).toContain('Lucía Gómez');
    });

    it('no pide dos veces mientras una actualización sigue en vuelo', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const b = boton(f, 'Actualizar');
      b.click();
      f.detectChanges();
      b.click();
      expect(pedidas.length).toBe(2);
      expect(b.getAttribute('aria-disabled')).toBe('true');
    });

    it('descarta una respuesta vieja que llega después de una más nueva', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const base = resumenBase();
      boton(f, 'Actualizar').click(); // pedida 1, en vuelo
      f.detectChanges();
      await rechazar(f, http(0), 1); // la 1 falla: el botón vuelve a estar libre
      boton(f, 'Actualizar').click(); // pedida 2
      expect(pedidas.length).toBe(3);
      await resolver(f, { ...base, pacientes: { nuevosMes: 7, totalActivos: 77 } }, 2);
      pedidas[1].ok({ ...base, pacientes: { nuevosMes: 0, totalActivos: 0 } }); // tardía: ignorada
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('77');
      expect(texto(f)).not.toMatch(/Pacientes activos\s*0\b/);
    });

    it('una respuesta que llega con la pantalla destruida no navega ni lanza', async () => {
      const f = create();
      const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
      f.destroy();
      pedidas[0].ko(http(403));
      await Promise.resolve();
      await Promise.resolve();
      expect(ir).not.toHaveBeenCalled();
    });
  });

  describe('gráfico semanal', () => {
    it('la tabla está oculta (sr-only) y «Ver como tabla» la muestra con aria-expanded', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const tabla = el(f).querySelector<HTMLElement>('#tabla-semana')!;
      expect(tabla.classList.contains('sr-only')).toBe(true);
      expect(tabla.querySelectorAll('tbody tr').length).toBe(7);
      expect(tabla.querySelector('thead')?.textContent).toContain('Día');
      const b = boton(f, 'Ver como tabla');
      expect(b.getAttribute('aria-expanded')).toBe('false');
      expect(b.getAttribute('aria-controls')).toBe('tabla-semana');
      b.click();
      f.detectChanges();
      expect(tabla.classList.contains('sr-only')).toBe(false);
      expect(b.getAttribute('aria-expanded')).toBe('true');
      expect(b.textContent).toContain('Ocultar tabla');
    });

    it('la barra de hoy se marca con la etiqueta «hoy» y la altura sigue al máximo', async () => {
      const f = create();
      await resolver(f, resumenBase());
      const cols = Array.from(el(f).querySelectorAll<HTMLElement>('.col'));
      expect(cols[0].classList.contains('col--hoy')).toBe(true);
      expect(cols[0].querySelector('.col__dia')?.textContent).toBe('hoy');
      expect(cols[0].querySelector<HTMLElement>('.col__barra')?.style.height).toBe('100%');
      expect(cols[0].querySelector('.col__n')?.textContent).toBe('12');
      expect(cols[2].querySelector<HTMLElement>('.col__barra')?.style.height).toBe('3%');
    });
  });

  it('ya no muestra el estado del servidor (health)', async () => {
    const f = create();
    await resolver(f, resumenBase());
    expect(texto(f)).not.toMatch(/Conectado al servidor|Estado del servicio|Bienvenido a DentApp/);
  });
});
