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
      <div class="hero-grid">
      <div>
      <p class="eyebrow-line">Visa B1/B2 · DS-160 con Super Intelligence</p>
      <h1>Prepara tu solicitud con claridad y confianza.</h1>
      <p class="lead">
        Escribe tu nombre y tu CURP. Super Intelligence cruza tus datos de RENAPO, SRE, INE, SAT e IMSS (simulados en esta demo), lee tus
        documentos y te entrega cada respuesta del DS-160 lista para copiar, con su fuente y avisos de lo que no cuadra.
      </p>
      <div class="aviso">
        <span class="i">i</span>
        <span><strong>Importante:</strong> esta es una demostración con datos ficticios. Los sistemas de gobierno están
          simulados, no envía solicitudes y no está afiliada al gobierno de Estados Unidos.</span>
      </div>
      </div>
      <img class="portada" src="portada.jpg" alt="SI for Visa: todos los portales que necesitas para tu DS-160 en un solo lugar" />
      </div>
    </section>

    <section class="container grid">
      <form class="card form" (ngSubmit)="enviar()">
        <div class="paso">
          <div class="paso-head">
            <span class="num">01</span>
            <div>
              <h2>Datos de la persona</h2>
              <p class="muted small">Escribe el nombre tal como aparece en tu pasaporte.</p>
            </div>
          </div>
          <label class="field">
            <span>Nombre completo *</span>
            <div class="input-icon">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>
              <input name="nombre" [(ngModel)]="nombre" placeholder="Ej. Laura Gabriela Mendoza Ríos" autocomplete="off" />
            </div>
          </label>
          <label class="field">
            <span>CURP *</span>
            <div class="input-icon">
              <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2"/><path d="M14 10h4M14 14h3"/></svg>
              <input name="curp" class="mono" [ngModel]="curp()" (ngModelChange)="curp.set($event.toUpperCase())"
                     maxlength="18" placeholder="18 caracteres" autocomplete="off" />
            </div>
            @if (curp().length === 18 && !curpValida()) {
              <small class="err">El formato de la CURP no parece válido.</small>
            } @else {
              <small class="hint">La usamos para consultar los 5 sistemas. {{ curp().length }}/18</small>
            }
          </label>
        </div>

        <div class="paso">
          <div class="paso-head">
            <span class="num">02</span>
            <div>
              <h2>Archivos de apoyo <span class="opc">(opcional)</span></h2>
              <p class="muted small">Pasaporte, INE, constancia laboral o estados de cuenta, en foto o PDF.</p>
            </div>
          </div>
          <label class="drop" [class.over]="arrastrando()" (dragover)="$event.preventDefault(); arrastrando.set(true)"
                 (dragleave)="arrastrando.set(false)" (drop)="soltar($event)">
            <input type="file" multiple accept="image/*,application/pdf" (change)="elegir($event)" />
            <span class="nube">
              <svg viewBox="0 0 24 24"><path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8"/><path d="M12 12v8M9 15l3-3 3 3"/></svg>
            </span>
            <strong>Agrega fotos o documentos PDF</strong>
            <span class="muted small">Arrastra tus archivos aquí o selecciónalos desde tu dispositivo.</span>
            <span class="btn sm">Seleccionar archivos</span>
          </label>
          @if (archivos().length) {
            <ul class="files">
              @for (a of archivos(); track a.name) {
                <li><span>📄 {{ a.name }}</span> <span class="muted small">{{ (a.size / 1024).toFixed(0) }} KB</span></li>
              }
            </ul>
          }
          <p class="hint">JPG, PNG o PDF · Hasta 15 MB por archivo · Si no subes nada, se usa el expediente ficticio de la demo.</p>
        </div>

        @if (error()) { <p class="err">{{ error() }}</p> }
        <button class="btn primary big" type="submit" [disabled]="!puedeEnviar() || enviando()">
          @if (enviando()) { <span class="spinner"></span> } Revisar mi información →
        </button>
      </form>

      <div class="lado">
        <aside class="card demo">
          <div class="paso-head">
            <span class="num ico">
              <svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
            </span>
            <div>
              <h2>Expedientes de ejemplo</h2>
              <p class="muted small">Explora cómo se organiza la información.</p>
            </div>
          </div>
          <label class="field">
            <span>Buscar un ejemplo</span>
            <div class="input-icon">
              <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
              <input name="buscar" [ngModel]="busqueda()" (ngModelChange)="busqueda.set($event)" placeholder="Nombre o CURP" autocomplete="off" />
            </div>
          </label>
          @for (p of personasFiltradas(); track p.curp) {
            <button class="persona" type="button" (click)="usar(p)" [class.sel]="curp() === p.curp">
              <strong>{{ p.etiqueta }}</strong>
              <span>{{ p.nombre }}</span>
              <span class="mono xs muted">{{ p.curp }} · Ejemplo ficticio</span>
            </button>
          } @empty {
            <p class="muted small">{{ personas().length ? 'Sin coincidencias.' : 'Arranca el backend para ver los ejemplos.' }}</p>
          }
          <div class="nota-verde">Selecciona un ejemplo para completar los campos del formulario. Los nombres y expedientes son ficticios.</div>
        </aside>
        <p class="legal">
          <svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>
          SI for Visa nunca entra ni envía nada al portal del consulado. Tú revisas las respuestas y las envías por el canal oficial.
        </p>
      </div>
    </section>
  `,
  styles: `
    .hero { padding-top: 44px; padding-bottom: 8px; }
    .hero-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 32px; align-items: center; }
    .portada { width: 100%; border-radius: 18px; box-shadow: 0 18px 40px rgba(23, 59, 59, .18); display: block; }
    @media (max-width: 980px) { .hero-grid { grid-template-columns: 1fr; } .portada { max-width: 640px; } }
    .hero h1 { font-size: clamp(2rem, 4.2vw, 3.1rem); font-weight: 800; max-width: 760px; letter-spacing: -.035em; margin-bottom: 18px; }
    .lead { color: var(--ink-2); max-width: 740px; font-size: 1.05rem; margin-bottom: 24px; }
    .grid { display: grid; grid-template-columns: 1.65fr 1fr; gap: 22px; align-items: start; }
    @media (max-width: 880px) { .grid { grid-template-columns: 1fr; } }
    .form { padding: 28px; }
    .paso { padding-bottom: 22px; margin-bottom: 22px; border-bottom: 1px solid var(--line); }
    .paso-head { display: flex; gap: 12px; align-items: flex-start; margin-bottom: 18px; }
    .paso-head h2 { margin-bottom: 2px; font-size: 1.2rem; }
    .paso-head p { margin: 0; }
    .opc { color: var(--muted); font-weight: 500; }
    .input-icon { position: relative; }
    .input-icon svg { position: absolute; left: 13px; top: 50%; transform: translateY(-50%); width: 18px; height: 18px; fill: none; stroke: var(--ink-2); stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    .input-icon input { padding-left: 40px; font-weight: 400; }
    .hint { display: block; color: var(--muted); font-size: .78rem; font-weight: 400; margin-top: 6px; }
    .drop { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 26px; border: 1.5px dashed #b9cfc8; border-radius: 12px; cursor: pointer; text-align: center; background: #f7faf8; }
    .drop:hover, .drop.over { border-color: var(--brand-2); background: var(--brand-soft); }
    .drop input { display: none; }
    .nube { width: 40px; height: 40px; border-radius: 10px; background: var(--brand-soft); display: grid; place-items: center; margin-bottom: 4px; }
    .nube svg, .num.ico svg, .legal svg { width: 20px; height: 20px; fill: none; stroke: var(--brand); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .drop .btn { margin-top: 8px; }
    .files { list-style: none; padding: 0; margin: 10px 0 0; }
    .files li { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid var(--line); font-size: .9rem; }
    .err { color: var(--bad); font-size: .85rem; display: block; margin-top: 6px; }
    .big { width: 100%; justify-content: center; padding: 15px; font-size: 1rem; }
    .lado { display: flex; flex-direction: column; gap: 14px; }
    .demo { display: flex; flex-direction: column; gap: 10px; padding: 24px; }
    .demo .paso-head { margin-bottom: 8px; }
    .num.ico { width: 32px; height: 32px; }
    .persona { text-align: left; display: flex; flex-direction: column; gap: 3px; padding: 13px 15px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); cursor: pointer; font: inherit; color: var(--ink); font-size: .85rem; transition: border-color .15s, background .15s; }
    .persona strong { font-size: .85rem; }
    .persona:hover, .persona.sel { border-color: var(--brand-2); background: var(--brand-soft); }
    .xs { font-size: .72rem; }
    .nota-verde { background: var(--brand-soft); border-radius: 10px; padding: 12px 14px; font-size: .8rem; color: var(--ink); }
    .legal { display: flex; gap: 8px; font-size: .78rem; color: var(--ink-2); margin: 0 6px; }
    .legal svg { flex: none; width: 16px; height: 16px; stroke: var(--ink-2); }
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
  readonly busqueda = signal('');
  readonly arrastrando = signal(false);
  readonly personasFiltradas = computed(() => {
    const q = this.busqueda().trim().toUpperCase();
    return q ? this.personas().filter((p) => (p.nombre + ' ' + p.curp + ' ' + p.etiqueta).toUpperCase().includes(q)) : this.personas();
  });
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

  soltar(ev: DragEvent) {
    ev.preventDefault();
    this.arrastrando.set(false);
    this.archivos.set(Array.from(ev.dataTransfer?.files ?? []));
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
