import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { RiesgoRecurrenciaComponent } from './riesgo-recurrencia.component';

describe('RiesgoRecurrenciaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra el riesgo y marca la revisión vencida', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RiesgoRecurrenciaComponent);
    fixture.componentRef.setInput('riesgo', 'alto');
    fixture.componentRef.setInput('proximaRevision', '2020-01-01');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Alto');
    expect(host.textContent).toContain('01ENE2020');
    expect(host.textContent).toContain('vencida');
  });
});
