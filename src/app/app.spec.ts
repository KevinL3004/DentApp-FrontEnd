import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';

describe('App', () => {
  it('tiene el enlace "Saltar al contenido" hacia #contenido y un main con ese id', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const f = TestBed.createComponent(App);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const link = el.querySelector('a.skip-link');
    expect(link?.textContent).toContain('Saltar al contenido');
    expect(link?.getAttribute('href')).toBe('#contenido');
    expect(el.querySelector('main#contenido')).not.toBeNull();
    // Es el primer elemento focalizable
    expect(el.querySelector('a, button')).toBe(link);
  });

  it('en /portal no se muestra nada del personal (ni «Cargando…» de su sesión ni su <main>): el portal trae el suyo', async () => {
    @Component({ template: '<p id="portal-falso">portal</p>' })
    class PortalFalso {}
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'portal/entrar', component: PortalFalso }])] });
    const f = TestBed.createComponent(App);
    f.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/portal/entrar');
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('#portal-falso')).not.toBeNull();
    expect(el.querySelector('main#contenido')).toBeNull();
    expect(el.querySelector('header')).toBeNull();
    expect(el.textContent).not.toContain('Cargando');
  });

  it('en /legal/* (pública, sin guarda que restaure la sesión) no queda «Cargando…» de la sesión del personal y sí hay <main id="contenido">', async () => {
    @Component({ template: '<h1>Texto legal falso</h1>' })
    class LegalFalso {}
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'legal/privacidad', component: LegalFalso }])] });
    const f = TestBed.createComponent(App);
    f.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/legal/privacidad');
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('main#contenido h1')?.textContent).toContain('Texto legal falso');
    expect(el.textContent).not.toContain('Cargando');
    expect(el.querySelector('header')).toBeNull();
  });
  it.each(['/recuperar-password', '/restablecer-password#t=abc'])('en %s (pública, sin guarda) no queda «Cargando…» y hay <main id="contenido">', async (url) => {
    @Component({ template: '<h1>Pantalla pública falsa</h1>' })
    class PublicaFalsa {}
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'recuperar-password', component: PublicaFalsa }, { path: 'restablecer-password', component: PublicaFalsa }])],
    });
    const f = TestBed.createComponent(App);
    f.detectChanges();
    await TestBed.inject(Router).navigateByUrl(url);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('main#contenido h1')?.textContent).toContain('Pantalla pública falsa');
    expect(el.textContent).not.toContain('Cargando');
    expect(el.querySelector('header')).toBeNull();
  });
});
