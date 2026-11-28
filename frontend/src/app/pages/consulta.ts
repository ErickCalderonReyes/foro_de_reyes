import { Component, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService, hora } from '../api.service';
import { FlujoService } from '../flujo.service';
import { Consulta, Expediente } from '../models';

type EstadoPaso = 'pendiente' | 'consultando' | 'ok' | 'sin_registro' | 'error';

interface Paso {
  clave: string;
  nombre: string;
  descripcion: string;
  estado: EstadoPaso;
  hora?: string;
  detalle?: string;
}

function vistaPrevia(c: Consulta): string {
  const d = c.datos as Record<string, any>;
  if (c.estatus !== 'encontrado') return 'Sin registro para esta CURP';
  switch (c.sistema) {
    case 'renapo':
      return `${d['nombres']} ${d['primer_apellido']} ${d['segundo_apellido']} · nac. ${d['fecha_nacimiento']} · ${d['municipio_nacimiento']}`;
    case 'sre':
      return `Pasaporte ${d['numero_pasaporte']} · vence ${d['fecha_vencimiento']}`;
    case 'ine':
      return `Vigencia ${d['vigencia']} · ${d['domicilio']?.['colonia'] ?? ''}, CP ${d['domicilio']?.['cp'] ?? ''}`;
    case 'sat':
      return `RFC ${d['rfc']} · ${d['estatus_padron']} · CP fiscal ${d['domicilio_fiscal']?.['cp'] ?? ''}`;
    case 'imss':
      return `${d['empleador_actual']} · desde ${d['fecha_ingreso']}`;
    default:
      return '';
  }
}

@Component({
  selector: 'app-consulta',
  imports: [RouterLink],
  template: `
    <section class="container">
      <div class="head">
        <div>
          <p class="eyebrow-line">Consulta en vivo</p>
          <h1>{{ exp()?.nombre }}</h1>
          <p class="mono muted">{{ exp()?.curp }}</p>
        </div>
        @if (terminado()) {
          <a class="btn primary" [routerLink]="['/resultado', id()]">Ver DS-160 →</a>
        }
      </div>

      <div class="card steps">
        @for (p of pasos(); track p.clave; let i = $index) {
          <div class="step" [class]="p.estado">
            <div class="icon">
              @switch (p.estado) {
                @case ('consultando') { <span class="spinner"></span> }
                @case ('ok') { ✓ }
                @case ('sin_registro') { ! }
                @case ('error') { ✕ }
                @default { {{ i + 1 }} }
              }
            </div>
            <div class="body">
              <div class="row">
                <strong>{{ p.nombre }}</strong>
                @if (p.hora) { <span class="muted small mono">{{ p.hora }}</span> }
              </div>
              <div class="small muted">{{ p.descripcion }}</div>
              @if (p.detalle) { <div class="detalle">{{ p.detalle }}</div> }
            </div>
            <div class="estado small">
              @switch (p.estado) {
                @case ('pendiente') { <span class="chip">En espera</span> }
                @case ('consultando') { <span class="chip una_fuente">Consultando…</span> }
                @case ('ok') { <span class="chip ok">Listo</span> }
                @case ('sin_registro') { <span class="chip warn">Sin registro</span> }
                @case ('error') { <span class="chip bad">Error</span> }
              }
            </div>
          </div>
        }
      </div>
      @if (error()) { <p class="err">{{ error() }}</p> }
      <p class="muted small">Sistemas simulados con datos ficticios, con la misma interfaz que tendría la integración oficial.</p>
    </section>
  `,
  styles: `
    .head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin: 24px 0 16px; }
    .eyebrow { color: var(--brand-2); font-weight: 700; text-transform: uppercase; font-size: .78rem; letter-spacing: .08em; margin: 0; }
    .steps { padding: 6px 20px; }
    .step { display: grid; grid-template-columns: 40px 1fr auto; gap: 14px; align-items: center; padding: 14px 0; border-bottom: 1px solid var(--line); transition: opacity .3s; }
    .step:last-child { border-bottom: 0; }
    .step.pendiente { opacity: .45; }
    .icon { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font-weight: 700; background: var(--gray-soft); color: var(--ink-2); }
    .ok .icon { background: var(--ok-soft); color: var(--ok); }
    .sin_registro .icon { background: var(--warn-soft); color: var(--warn); }
    .error .icon { background: var(--bad-soft); color: var(--bad); }
    .consultando .icon { background: var(--brand-soft); }
    .row { display: flex; gap: 10px; align-items: baseline; }
    .detalle { margin-top: 4px; font-size: .85rem; color: var(--ink); background: #fafbfc; border: 1px solid var(--line); border-radius: 7px; padding: 4px 8px; display: inline-block; animation: aparece .4s ease; }
    @keyframes aparece { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: none; } }
    .err { color: var(--bad); }
  `,
})
export class ConsultaEnVivo implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private flujo = inject(FlujoService);

  readonly id = input.required<string>();
  readonly exp = signal<Expediente | null>(null);
  readonly pasos = signal<Paso[]>([]);
  readonly terminado = signal(false);
  readonly error = signal('');

  private actualizar(clave: string, cambios: Partial<Paso>) {
    this.pasos.update((ps) => ps.map((p) => (p.clave === clave ? { ...p, ...cambios } : p)));
  }

  async ngOnInit() {
    try {
      const exp = await this.api.expediente(this.id());
      this.exp.set(exp);
      this.pasos.set([
        ...exp.sistemas.map((s) => ({ ...s, estado: 'pendiente' as EstadoPaso })),
        { clave: 'documentos', nombre: 'Expediente · documentos', descripcion: 'Lectura de fotos y PDF con Super Intelligence', estado: 'pendiente' },
        { clave: 'cruce', nombre: 'Cruce con Super Intelligence', descripcion: 'Compara fuentes, llena el DS-160 y genera alertas', estado: 'pendiente' },
      ]);
      await this.correr(exp);
    } catch {
      this.error.set('No se encontró el expediente o el backend no responde.');
    }
  }

  private async correr(exp: Expediente) {
    for (const s of exp.sistemas) {
      this.actualizar(s.clave, { estado: 'consultando' });
      try {
        const r = await this.api.consultar(exp.id, s.clave);
        this.actualizar(s.clave, {
          estado: r.estatus === 'encontrado' ? 'ok' : 'sin_registro',
          hora: hora(r.consultado_en),
          detalle: vistaPrevia(r),
        });
      } catch {
        this.actualizar(s.clave, { estado: 'error', detalle: 'No respondió' });
      }
    }

    // Documentos
    this.actualizar('documentos', { estado: 'consultando' });
    const archivos = this.flujo.archivosPendientes();
    let detalleDocs = 'Sin archivos subidos: se usa el expediente de demostración';
    if (archivos.length) {
      try {
        const r = await this.api.subirDocumentos(exp.id, archivos);
        detalleDocs = `${r.leidos.length} leído(s)` + (r.no_leidos.length ? ` · ${r.no_leidos.length} sin leer (se usa respaldo)` : '');
      } catch {
        detalleDocs = 'No se pudieron leer los archivos: se usa el expediente de demostración';
      }
      this.flujo.archivosPendientes.set([]);
    } else {
      await new Promise((r) => setTimeout(r, 600));
    }
    this.actualizar('documentos', { estado: 'ok', hora: hora(new Date().toISOString()), detalle: detalleDocs });

    // Cruce
    this.actualizar('cruce', { estado: 'consultando' });
    try {
      const res = await this.api.analizar(exp.id);
      const a = res.analisis!;
      const c = a.resumen_estados;
      this.actualizar('cruce', {
        estado: 'ok',
        hora: hora(a.generado_en),
        detalle: `${c.confirmado} confirmados · ${c.una_fuente} de una fuente · ${c.conflicto} en conflicto · ${c.faltante} faltantes · ${a.alertas.length} alertas`,
      });
      this.terminado.set(true);
      setTimeout(() => this.router.navigate(['/resultado', exp.id]), 1800);
    } catch {
      this.actualizar('cruce', { estado: 'error', detalle: 'Falló el análisis' });
      this.error.set('El análisis falló. Intenta de nuevo.');
    }
  }
}
