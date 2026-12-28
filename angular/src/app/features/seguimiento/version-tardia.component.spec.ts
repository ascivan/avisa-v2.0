import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { VersionTardiaComponent } from './version-tardia.component';

describe('VersionTardiaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra el badge y la fecha de la versión tardía', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(VersionTardiaComponent);
    fixture.componentRef.setInput('esTardia', true);
    fixture.componentRef.setInput('fecha', '2026-12-20');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Versión tardía');
    expect(host.textContent).toContain('20DIC2026');
  });

  it('muestra el motivo y respeta mostrarAviso', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(VersionTardiaComponent);
    fixture.componentRef.setInput('esTardia', true);
    fixture.componentRef.setInput('motivo', 'Llegó después de otra versión');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Llegó después de otra versión',
    );

    fixture.componentRef.setInput('mostrarAviso', false);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Versión tardía');
    expect(host.textContent).not.toContain('Llegó después de otra versión');
  });

  it('no muestra nada si no es tardía', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(VersionTardiaComponent);
    fixture.componentRef.setInput('esTardia', false);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('trata null como no tardía', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(VersionTardiaComponent);
    fixture.componentRef.setInput('esTardia', null);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });
});
