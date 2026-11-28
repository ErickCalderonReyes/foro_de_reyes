import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, FUENTE_CORTA } from '../api.service';
import { Alerta, Expediente } from '../models';

@Component({
  selector: 'app-revision',
  imports: [RouterLink],
  template: `
    @if (exp(); as e) {
      <section class="container narrow">
        <div class="head">
          <div>
            <p class="eyebrow-line">Revisión final</p>
            <h1>{{ e.nombre }}</h1>
            <p class="muted">Marca cada alerta como revisada. Cuando no quede ninguna pendiente puedes dar la solicitud por lista.</p>
          </div>
          <a class="btn" [routerLink]="['/resultado', e.id]">← DS-160</a>
        </div>

        @if (e.lista) {
          <div class="card listo">
            <h2>✓ Solicitud lista</h2>
            <p>Todas las alertas fueron revisadas. Ya puedes copiar las respuestas al portal oficial del DS-160 y enviarlo tú.</p>
            <div class="row">
              <a class="btn primary" href="https://ceac.state.gov/genniv/" target="_blank" rel="noopener noreferrer">↗ Ir al portal oficial del DS-160</a>
              <a class="btn primary" [href]="api.pdfUrl(e.id)">⬇ Descargar PDF para enviar a tu agente</a>
              <a class="btn" [href]="api.exportUrl(e.id)">⬇ Word</a>
              <a class="btn" [routerLink]="['/resultado', e.id]">Ver respuestas para copiar</a>
              <a class="btn" [routerLink]="['/entrevista', e.id]">🎙️ Ensayar entrevista</a>
              <a class="btn ghost" routerLink="/">Nuevo expediente</a>
            </div>
          </div>
        }

        <div class="card">
          <div class="progreso">
            <div class="barra"><div [style.width.%]="porcentaje()"></div></div>
            <span class="small muted">{{ revisadas() }} de {{ alertas().length }} revisadas</span>
          </div>
          @for (al of alertas(); track al.id) {
            <label class="alerta" [class]="al.severidad" [class.revisada]="al.revisada">
              <input type="checkbox" [checked]="al.revisada" (change)="toggle(al, $any($event.target).checked)" [disabled]="guardando() === al.id" />
              <div>
                <div class="row">
                  <span class="chip" [class]="al.severidad">{{ al.severidad }}</span>
                  <strong>{{ al.titulo }}</strong>
                </div>
                <p class="small">{{ al.detalle }}</p>
                <div class="srcs">@for (f of al.fuentes; track f) { <span class="badge-src">{{ FUENTE_CORTA[f] || f }}</span> }</div>
                @if (al.enlace) {
                  <a class="oficial" [href]="al.enlace.url" target="_blank" rel="noopener noreferrer" (click)="$event.stopPropagation()">↗ {{ al.enlace.texto }}</a>
                }
              </div>
            </label>
          } @empty {
            <p class="muted">No hay alertas.</p>
          }
          @if (error()) { <p class="err">{{ error() }}</p> }
          <button class="btn primary big" [disabled]="pendientes() > 0 || e.lista || enviando()" (click)="darPorLista()">
            {{ e.lista ? 'Solicitud lista ✓' : pendientes() > 0 ? 'Faltan ' + pendientes() + ' alerta(s) por revisar' : 'Dar por lista la solicitud' }}
          </button>
        </div>
      </section>
    } @else if (error()) {
      <section class="container"><p class="err">{{ error() }}</p><a routerLink="/">Volver</a></section>
    } @else {
      <section class="container"><span class="spinner"></span></section>
    }
  `,
  styles: `
    .narrow { max-width: 860px; }
    .head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin: 24px 0 16px; }
    .eyebrow { color: var(--brand-2); font-weight: 700; text-transform: uppercase; font-size: .78rem; letter-spacing: .08em; margin: 0; }
    .listo { background: var(--ok-soft); border-color: transparent; margin-bottom: 16px; }
    .listo h2 { color: var(--ok); }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .progreso { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
    .barra { flex: 1; height: 8px; background: var(--gray-soft); border-radius: 99px; overflow: hidden; }
    .barra div { height: 100%; background: var(--ok); transition: width .3s; }
    .alerta { display: grid; grid-template-columns: 26px 1fr; gap: 10px; padding: 14px 0 14px 10px; border-top: 1px solid var(--line); border-left: 3px solid var(--line); cursor: pointer; }
    .alerta.alta { border-left-color: var(--bad); }
    .alerta.media { border-left-color: var(--warn); }
    .alerta.revisada { opacity: .6; }
    .alerta input { width: 18px; height: 18px; margin-top: 3px; }
    .alerta p { margin: 4px 0; color: var(--ink-2); }
    .srcs { display: flex; gap: 5px; flex-wrap: wrap; }
    .big { width: 100%; justify-content: center; padding: 13px; margin-top: 12px; }
    .err { color: var(--bad); }
    .oficial { display: inline-block; margin-top: 6px; font-size: .8rem; font-weight: 600; color: var(--brand); text-decoration: none; }
  `,
})
export class Revision implements OnInit {
  protected api = inject(ApiService);
  protected readonly FUENTE_CORTA = FUENTE_CORTA;

  readonly id = input.required<string>();
  readonly exp = signal<Expediente | null>(null);
  readonly error = signal('');
  readonly guardando = signal<string | null>(null);
  readonly enviando = signal(false);

  readonly alertas = computed(() => this.exp()?.analisis?.alertas ?? []);
  readonly revisadas = computed(() => this.alertas().filter((a) => a.revisada).length);
  readonly pendientes = computed(() => this.alertas().length - this.revisadas());
  readonly porcentaje = computed(() => (this.alertas().length ? (100 * this.revisadas()) / this.alertas().length : 100));

  async ngOnInit() {
    try {
      const e = await this.api.expediente(this.id());
      if (!e.analisis) {
        this.error.set('Este expediente aún no tiene análisis.');
        return;
      }
      this.exp.set(e);
    } catch {
      this.error.set('No se encontró el expediente. Si reiniciaste el backend, vuelve a capturarlo.');
    }
  }

  async toggle(al: Alerta, revisada: boolean) {
    this.guardando.set(al.id);
    this.error.set('');
    try {
      await this.api.revisarAlerta(this.id(), al.id, revisada);
      this.exp.update((e) => {
        if (!e?.analisis) return e;
        const alertas = e.analisis.alertas.map((a) => (a.id === al.id ? { ...a, revisada } : a));
        return { ...e, lista: revisada ? e.lista : false, analisis: { ...e.analisis, alertas } };
      });
    } catch {
      this.error.set('No se pudo guardar. Intenta de nuevo.');
    } finally {
      this.guardando.set(null);
    }
  }

  async darPorLista() {
    this.enviando.set(true);
    try {
      this.exp.set(await this.api.marcarLista(this.id()));
    } catch {
      this.error.set('Aún hay alertas pendientes.');
    } finally {
      this.enviando.set(false);
    }
  }
}
