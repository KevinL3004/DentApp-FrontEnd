import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { State, StateKind } from './state';

@Component({
  imports: [State],
  template: `<dentapp-state [kind]="kind" title="T" message="M"><button type="button">Acción</button></dentapp-state>`,
})
class Host {
  kind: StateKind = 'loading';
}

describe('State', () => {
  function render(kind: StateKind) {
    const f = TestBed.createComponent(Host);
    f.componentInstance.kind = kind;
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }

  it('loading: role=status, aria-busy y barra de progreso', () => {
    const el = render('loading');
    const region = el.querySelector('[role="status"]');
    expect(region?.getAttribute('aria-busy')).toBe('true');
    expect(el.querySelector('mat-progress-bar')).not.toBeNull();
  });

  it.each<StateKind>(['success', 'empty'])('%s: role=status sin aria-busy', (kind) => {
    const el = render(kind);
    const region = el.querySelector('[role="status"]');
    expect(region).not.toBeNull();
    expect(region?.getAttribute('aria-busy')).toBeNull();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('error: role=alert', () => {
    const el = render('error');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('T');
    expect(el.querySelector('[role="status"]')).toBeNull();
  });

  it('la región en vivo solo contiene el texto; las acciones quedan fuera', () => {
    for (const kind of ['loading', 'success', 'error'] as StateKind[]) {
      TestBed.resetTestingModule();
      const el = render(kind);
      const region = el.querySelector('[role="status"], [role="alert"]')!;
      expect(region.querySelector('button')).toBeNull();
      expect(el.querySelector('button')).not.toBeNull();
    }
  });

  it('focus() enfoca el host estable', () => {
    const f = TestBed.createComponent(Host);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    const host = (f.nativeElement as HTMLElement).querySelector('dentapp-state') as HTMLElement;
    host.focus();
    expect(document.activeElement).toBe(host);
    f.nativeElement.remove();
  });
});
