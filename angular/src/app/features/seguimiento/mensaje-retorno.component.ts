import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { SeguimientoService } from './seguimiento.service';

async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Cae al respaldo heredado.
  }
  try {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Mensaje de retorno desde un corte aprobado.
 *
 * Redacta un texto breve y no burocrático para devolver el avance al espacio de
 * diálogo o a líderes. Se puede copiar o enviar por correo institucional; nunca
 * se envía solo.
 */
@Component({
  selector: 'app-mensaje-retorno',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="retorno" aria-label="Mensaje de retorno">
      <header class="retorno-cabecera">
        <div>
          <h4>Mensaje de retorno</h4>
          <p class="retorno-ayuda">
            Desde el corte aprobado, redacta un mensaje breve para devolver el avance al espacio de
            diálogo o a líderes. No se envía solo.
          </p>
        </div>
      </header>

      <div class="retorno-controles">
        <div class="form-field">
          <label class="form-label" for="retorno-audiencia">Audiencia</label>
          <select
            id="retorno-audiencia"
            class="form-select"
            [value]="audiencia()"
            (change)="audiencia.set(valorDe($event))"
          >
            <option value="espacio_dialogo" [selected]="audiencia() === 'espacio_dialogo'">
              Espacio de diálogo
            </option>
            <option value="lideres" [selected]="audiencia() === 'lideres'">Líderes / dirigentes</option>
            <option value="autoridades" [selected]="audiencia() === 'autoridades'">
              Autoridades
            </option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="retorno-tono">Tono</label>
          <select
            id="retorno-tono"
            class="form-select"
            [value]="tono()"
            (change)="tono.set(valorDe($event))"
          >
            <option value="breve" [selected]="tono() === 'breve'">Breve</option>
            <option value="cercano" [selected]="tono() === 'cercano'">Cercano</option>
            <option value="formal" [selected]="tono() === 'formal'">Formal</option>
          </select>
        </div>
        <button
          type="button"
          class="button-primary"
          [disabled]="redactando() || soloLectura()"
          (click)="redactar()"
        >
          {{ redactando() ? 'Redactando…' : 'Redactar mensaje de retorno' }}
        </button>
      </div>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (mensaje()) {
        <div class="form-field">
          <label class="form-label" for="retorno-mensaje">Mensaje editable</label>
          <textarea
            id="retorno-mensaje"
            class="form-textarea"
            rows="5"
            [value]="mensaje()"
            (input)="mensaje.set(valorDe($event))"
          ></textarea>
        </div>

        @if (siguientePaso(); as paso) {
          <div class="retorno-fuentes">
            <span class="form-label">Próximo paso</span>
            <p>{{ paso }}</p>
          </div>
        }

        @if (fuentes().length > 0) {
          <div class="retorno-fuentes">
            <span class="form-label">Fuentes del corte</span>
            <ul>
              @for (fuente of fuentes(); track fuente) {
                <li>{{ fuente }}</li>
              }
            </ul>
          </div>
        }

        <div class="retorno-acciones">
          <button type="button" class="button-secondary" (click)="copiar()">
            {{ copiado() ? 'Copiado' : 'Copiar' }}
          </button>
        </div>

        <div class="retorno-correo">
          <div class="form-field">
            <label class="form-label" for="retorno-destinatario">Correo del destinatario</label>
            <input
              id="retorno-destinatario"
              class="form-input"
              type="email"
              placeholder="nombre@entidad.gob.pe"
              [value]="destinatario()"
              (input)="destinatario.set(valorDe($event))"
            />
          </div>
          <div class="form-field">
            <label class="form-label" for="retorno-asunto">Asunto</label>
            <input
              id="retorno-asunto"
              class="form-input"
              type="text"
              [value]="asunto()"
              (input)="asunto.set(valorDe($event))"
            />
          </div>
          <button
            type="button"
            class="button-secondary"
            [disabled]="enviandoCorreo() || !destinatario().trim() || !mensaje().trim()"
            (click)="enviarCorreo()"
          >
            {{ enviandoCorreo() ? 'Enviando…' : 'Enviar por correo' }}
          </button>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .retorno {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .retorno-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .retorno-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .retorno-controles {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
    }
    .retorno-controles .form-field {
      flex: 1 1 160px;
    }
    .retorno-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .retorno-fuentes {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .retorno-fuentes p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.45;
    }
    .retorno-fuentes ul {
      margin: 0;
      padding-left: 16px;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
    }
    .retorno-correo {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .retorno-correo .form-field {
      flex: 1 1 200px;
    }
  `,
})
export class MensajeRetornoComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly actualizacionId = input<string | null>(null);
  readonly soloLectura = input(false);

  readonly audiencia = signal('espacio_dialogo');
  readonly tono = signal('breve');
  readonly mensaje = signal('');
  readonly fuentes = signal<readonly string[]>([]);
  readonly siguientePaso = signal<string | null>(null);
  readonly destinatario = signal('');
  readonly asunto = signal('Avance de compromiso');
  readonly redactando = signal(false);
  readonly enviandoCorreo = signal(false);
  readonly copiado = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  async redactar(): Promise<void> {
    if (this.redactando()) return;
    this.redactando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const resultado = await this.servicio.redactarMensajeRetorno(this.compromisoId(), {
        actualizacionId: this.actualizacionId(),
        audiencia: this.audiencia(),
        tono: this.tono(),
      });
      this.mensaje.set(resultado.mensaje);
      this.fuentes.set(resultado.fuentes);
      this.siguientePaso.set(resultado.siguientePaso);
      this.aviso.set('Mensaje redactado. Revíselo antes de copiar o enviar.');
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo redactar el mensaje.').message);
    } finally {
      this.redactando.set(false);
    }
  }

  async copiar(): Promise<void> {
    const ok = await copiarTexto(this.mensaje());
    this.copiado.set(ok);
    if (!ok) {
      this.error.set('No se pudo copiar. Seleccione el texto y use Ctrl + C.');
      return;
    }
    this.error.set(null);
    setTimeout(() => this.copiado.set(false), 1800);
  }

  async enviarCorreo(): Promise<void> {
    if (this.enviandoCorreo()) return;
    const destinatario = this.destinatario().trim();
    const asunto = this.asunto().trim();
    const cuerpo = this.mensaje().trim();
    if (!destinatario || !asunto || !cuerpo) {
      this.error.set('Indique destinatario, asunto y mensaje.');
      return;
    }
    this.enviandoCorreo.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.enviarCorreo({ destinatario, asunto, cuerpo });
      this.aviso.set(`Correo enviado a ${destinatario}.`);
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo enviar el correo institucional.');
      this.error.set(
        api.estado === 503 || api.codigo === 'CONFIG_MISSING'
          ? 'Correo institucional no configurado.'
          : api.message,
      );
    } finally {
      this.enviandoCorreo.set(false);
    }
  }
}
