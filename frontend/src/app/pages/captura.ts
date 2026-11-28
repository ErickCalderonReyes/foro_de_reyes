import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../api.service';
import { FlujoService } from '../flujo.service';
import { PersonaDemo } from '../models';

const CURP_RE = /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/;

@Component({
  selector: 'app-captura',
  imports: [FormsModule],
  template: `
    <section class="container hero">
      <div>
        <p class="eyebrow">Visa americana de turista · B1/B2</p>
        <h1>Tu DS-160 listo para copiar, con la fuente de cada dato</h1>
        <p class="lead">
          Con tu nombre y CURP, Super Intelligence consulta RENAPO, SRE, INE, SAT e IMSS, lee tu expediente y
          te entrega cada respuesta del formulario con su fuente, su fecha y alertas de lo que no cuadra.
          Tú revisas y tú envías en el portal oficial.
        </p>
      </div>
    </section>

    <section class="container grid">
      <form class="card" (ngSubmit)="enviar()">
        <h2>1. Datos de la persona</h2>
        <label class="field">
          <span>Nombre completo (como aparece en el pasaporte)</span>
          <input name="nombre" [(ngModel)]="nombre" placeholder="Ej. Laura Gabriela Mendoza Ríos" autocomplete="off" />
        </label>
        <label class="field">
          <span>CURP</span>
          <input name="curp" class="mono" [ngModel]="curp()" (ngModelChange)="curp.set($event.toUpperCase())"
                 maxlength="18" placeholder="18 caracteres" autocomplete="off" />
          @if (curp().length === 18 && !curpValida()) {
            <small class="err">El formato de la CURP no parece válido.</small>
          }
        </label>

        <h2>2. Expediente <span class="muted small">(opcional)</span></h2>
        <label class="drop">
          <input type="file" multiple accept="image/*,application/pdf" (change)="elegir($event)" />
          <strong>Sube fotos o PDF</strong>
          <span class="muted small">Pasaporte, INE, constancia laboral, estados de cuenta</span>
        </label>
        @if (archivos().length) {
          <ul class="files">
            @for (a of archivos(); track a.name) {
              <li><span>📄 {{ a.name }}</span> <span class="muted small">{{ (a.size / 1024).toFixed(0) }} KB</span></li>
            }
          </ul>
        } @else {
          <p class="muted small">Si no subes nada, en la demo se usa el expediente ficticio de la persona.</p>
        }

        @if (error()) { <p class="err">{{ error() }}</p> }
        <button class="btn primary big" type="submit" [disabled]="!puedeEnviar() || enviando()">
          @if (enviando()) { <span class="spinner"></span> } Consultar los 5 sistemas →
        </button>
      </form>

      <aside class="card demo">
        <h2>Expedientes de demostración</h2>
        <p class="muted small">Personas ficticias para probar el flujo.</p>
        @for (p of personas(); track p.curp) {
          <button class="persona" type="button" (click)="usar(p)">
            <strong>{{ p.etiqueta }}</strong>
            <span>{{ p.nombre }}</span>
            <span class="mono small muted">{{ p.curp }}</span>
          </button>
        } @empty {
          <p class="muted small">Arranca el backend para ver las personas de demo.</p>
        }
        <div class="disclaimer">
          El agente nunca entra ni envía nada al portal del consulado. Solo prepara las respuestas para que tú las revises.
        </div>
      </aside>
    </section>
  `,
  styles: `
    .hero { padding-top: 36px; padding-bottom: 8px; }
    .eyebrow { color: var(--brand-2); font-weight: 700; text-transform: uppercase; font-size: .78rem; letter-spacing: .08em; }
    .lead { color: var(--ink-2); max-width: 760px; font-size: 1.05rem; }
    .grid { display: grid; grid-template-columns: 1.6fr 1fr; gap: 20px; align-items: start; }
    @media (max-width: 860px) { .grid { grid-template-columns: 1fr; } }
    form h2 { margin-top: 6px; margin-bottom: 14px; }
    .drop { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 22px; border: 2px dashed var(--line); border-radius: 12px; cursor: pointer; text-align: center; margin-bottom: 10px; }
    .drop:hover { border-color: var(--brand-2); background: var(--brand-soft); }
    .drop input { display: none; }
    .files { list-style: none; padding: 0; margin: 0 0 12px; }
    .files li { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--line); font-size: .9rem; }
    .err { color: var(--bad); font-size: .85rem; }
    .big { width: 100%; justify-content: center; padding: 13px; font-size: 1rem; margin-top: 8px; }
    .demo { display: flex; flex-direction: column; gap: 10px; }
    .persona { text-align: left; display: flex; flex-direction: column; gap: 2px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: #fafbfc; cursor: pointer; font: inherit; color: var(--ink); }
    .persona:hover { border-color: var(--brand-2); background: var(--brand-soft); }
  `,
})
export class Captura implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private flujo = inject(FlujoService);

  nombre = '';
  readonly curp = signal('');
  readonly archivos = signal<File[]>([]);
  readonly personas = signal<PersonaDemo[]>([]);
  readonly enviando = signal(false);
  readonly error = signal('');
  readonly curpValida = computed(() => CURP_RE.test(this.curp()));

  async ngOnInit() {
    try {
      this.personas.set(await this.api.personasDemo());
    } catch {
      /* el banner superior ya avisa que no hay backend */
    }
  }

  puedeEnviar() {
    return this.nombre.trim().length >= 3 && this.curp().length === 18;
  }

  usar(p: PersonaDemo) {
    this.nombre = p.nombre;
    this.curp.set(p.curp);
  }

  elegir(ev: Event) {
    const input = ev.target as HTMLInputElement;
    this.archivos.set(Array.from(input.files ?? []));
  }

  async enviar() {
    if (!this.puedeEnviar()) return;
    this.enviando.set(true);
    this.error.set('');
    try {
      const exp = await this.api.crearExpediente(this.nombre.trim(), this.curp());
      this.flujo.archivosPendientes.set(this.archivos());
      await this.router.navigate(['/consulta', exp.id]);
    } catch {
      this.error.set('No se pudo crear el expediente. ¿Está corriendo el backend en el puerto 8000?');
    } finally {
      this.enviando.set(false);
    }
  }
}
