import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
});
