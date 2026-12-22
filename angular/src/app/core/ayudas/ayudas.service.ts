import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

const CLAVE_VENTANAS = 'avisa-ayuda-ventanas';
const CLAVE_MENSAJES = 'avisa-ayuda-mensajes';

/**
 * Preferencias de las ayudas contextuales.
 *
 * Dos modalidades independientes:
 *  · ventanas emergentes: popover al mantener el cursor 1 s sobre una columna
 *    de las plantillas y vistas previas de carga masiva;
 *  · mensajes incrustados: instrucciones breves dentro de los formularios.
 *
 * Se guardan en `localStorage` porque la API no valida estas claves. El valor
 * por defecto es activado en ambas. El atributo `data-ayudas-*` de `<html>`
 * permite que la hoja global oculte los mensajes incrustados sin que cada
 * componente repita la condición.
 */
@Injectable({ providedIn: 'root' })
export class AyudasService {
  private readonly plataforma = inject(PLATFORM_ID);

  private readonly ventanas = signal(this.leer(CLAVE_VENTANAS));
  private readonly mensajes = signal(this.leer(CLAVE_MENSAJES));

  readonly ventanasEmergentes = this.ventanas.asReadonly();
  readonly mensajesIncrustados = this.mensajes.asReadonly();

  constructor() {
    this.aplicar();
  }

  fijarVentanas(valor: boolean): void {
    if (this.ventanas() === valor) return;
    this.ventanas.set(valor);
    this.persistir(CLAVE_VENTANAS, valor);
    this.aplicar();
  }

  alternarVentanas(): void {
    this.fijarVentanas(!this.ventanas());
  }

  fijarMensajes(valor: boolean): void {
    if (this.mensajes() === valor) return;
    this.mensajes.set(valor);
    this.persistir(CLAVE_MENSAJES, valor);
    this.aplicar();
  }

  alternarMensajes(): void {
    this.fijarMensajes(!this.mensajes());
  }

  /** Aplica el estado actual a `<html>`; lo llama el inicializador de la app. */
  aplicarActual(): void {
    this.aplicar();
  }

  private aplicar(): void {
    if (!isPlatformBrowser(this.plataforma) || typeof document === 'undefined') return;
    const raiz = document.documentElement;
    raiz.dataset['ayudasVentanas'] = this.ventanas() ? 'on' : 'off';
    raiz.dataset['ayudasMensajes'] = this.mensajes() ? 'on' : 'off';
  }

  private leer(clave: string): boolean {
    if (!isPlatformBrowser(this.plataforma)) return true;
    try {
      const valor = window.localStorage.getItem(clave);
      return valor === null ? true : valor === '1';
    } catch {
      return true;
    }
  }

  private persistir(clave: string, valor: boolean): void {
    if (!isPlatformBrowser(this.plataforma)) return;
    try {
      window.localStorage.setItem(clave, valor ? '1' : '0');
    } catch {
      // Un navegador que niega el almacenamiento no rompe la vista: la
      // preferencia vive sólo en memoria durante esta sesión.
    }
  }
}
