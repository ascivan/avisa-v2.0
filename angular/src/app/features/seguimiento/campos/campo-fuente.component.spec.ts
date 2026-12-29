import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CampoFuenteComponent } from './campo-fuente.component';

function montar() {
  TestBed.configureTestingModule({});
  return TestBed.createComponent(CampoFuenteComponent);
}

describe('CampoFuenteComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renderiza tipo, texto y documento y emite cambios', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.componentRef.setInput('fuenteTipo', 'oficio');
    fixture.componentRef.setInput('fuenteActualizacion', 'Oficio 123-2026');
    fixture.componentRef.setInput('documentoFuenteId', 'uuid-1');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#act-fuente-tipo')).not.toBeNull();
    expect(host.querySelector('#act-fuente')).not.toBeNull();
    expect(host.querySelector('#act-doc-fuente')).not.toBeNull();

    const componente = fixture.componentInstance;
    let tipo = '';
    let fuente = '';
    let documento = '';
    componente.fuenteTipoCambio.subscribe((valor) => (tipo = valor));
    componente.fuenteCambio.subscribe((valor) => (fuente = valor));
    componente.documentoCambio.subscribe((valor) => (documento = valor));

    componente.alCambiarTipo({ target: { value: 'acta' } } as unknown as Event);
    componente.alCambiarFuente({ target: { value: 'Acta 1' } } as unknown as Event);
    componente.alCambiarDocumento({ target: { value: 'uuid-2' } } as unknown as Event);

    expect(tipo).toBe('acta');
    expect(fuente).toBe('Acta 1');
    expect(documento).toBe('uuid-2');
  });

  it('muestra la política de fuente y el aviso interno de fuente faltante', () => {
    const fixture = montar();
    fixture.componentRef.setInput('politica', {
      clase: 'compromiso',
      requiereFuente: true,
      mensaje: 'Todo estado sustantivo exige fuente.',
    });
    fixture.componentRef.setInput('fuenteFaltante', true);
    fixture.componentRef.setInput('modo', 'interno');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Todo estado sustantivo exige fuente.');
    expect(host.textContent).toContain('FUENTE_REQUERIDA');
    const politica = host.querySelector('.act-politica') as HTMLElement;
    expect(politica.classList.contains('act-politica-suave')).toBe(false);
  });

  it('suaviza la política cuando la fuente no es obligatoria', () => {
    const fixture = montar();
    fixture.componentRef.setInput('politica', {
      clase: 'accion_sensible',
      requiereFuente: false,
      mensaje: 'La fuente es opcional.',
    });
    fixture.detectChanges();

    const politica = (fixture.nativeElement as HTMLElement).querySelector(
      '.act-politica',
    ) as HTMLElement;
    expect(politica.classList.contains('act-politica-suave')).toBe(true);
  });

  it('muestra el aviso público de fuente faltante', () => {
    const fixture = montar();
    fixture.componentRef.setInput('fuenteFaltante', true);
    fixture.componentRef.setInput('modo', 'publico');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Sin fuente');
    expect(host.textContent).not.toContain('FUENTE_REQUERIDA');
  });

  it('respeta mostrar* y soloLectura', () => {
    const fixture = montar();
    fixture.componentRef.setInput('mostrarTipo', false);
    fixture.componentRef.setInput('mostrarTexto', false);
    fixture.componentRef.setInput('mostrarDocumento', true);
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#campo-fuente-tipo')).toBeNull();
    expect(host.querySelector('#campo-fuente')).toBeNull();
    const documento = host.querySelector('#campo-doc-fuente') as HTMLInputElement;
    expect(documento).not.toBeNull();
    expect(documento.disabled).toBe(true);
  });
});
