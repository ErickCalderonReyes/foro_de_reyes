import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, ESTADO_LABEL, FUENTE_CORTA, hora } from '../api.service';
import { Campo, EstadoCampo, Expediente } from '../models';

@Component({
  selector: 'app-resultado',
  imports: [RouterLink],
  template: `
    @if (exp(); as e) {
      @if (e.analisis; as a) {
        <section class="container">
          <div class="head">
            <div>
              <p class="eyebrow-line">DS-160 prellenado · Visa B1/B2</p>
              <h1>{{ e.nombre }}</h1>
              <p class="mono muted">{{ e.curp }} · generado {{ hora(a.generado_en) }}</p>
            </div>
            <div class="actions no-print">
              <a class="btn" [href]="api.exportUrl(e.id)">⬇ Word</a>
              <a class="btn" [href]="api.pdfUrl(e.id)" title="Descarga el DS-160 lleno en PDF para enviarlo a tu agente">⬇ PDF</a>
              <a class="btn" [routerLink]="['/entrevista', e.id]">🎙️ Ensayar entrevista</a>
              <a class="btn primary" [routerLink]="['/revision', e.id]">Revisar alertas →</a>
            </div>
          </div>

          <div class="stats">
            @for (s of estados; track s) {
              <button class="stat no-print-btn" [class]="s" [class.activo]="filtro() === s" (click)="toggleFiltro(s)">
                <strong>{{ a.resumen_estados[s] }}</strong>
                <span>{{ ESTADO_LABEL[s] }}</span>
              </button>
            }
            <div class="stat veredicto" [class.ok]="a.resumen.listo_para_enviar" [class.bad]="!a.resumen.listo_para_enviar">
              <strong>{{ a.resumen.listo_para_enviar ? 'Sin alertas graves' : 'Requiere atención' }}</strong>
              <span>{{ alertasPendientes() }} alerta(s) por revisar</span>
            </div>
          </div>

          <div class="layout">
            <div class="campos">
              @if (filtro()) {
                <p class="small">Mostrando solo: <span class="chip" [class]="filtro()!">{{ ESTADO_LABEL[filtro()!] }}</span>
                  <button class="btn sm ghost" (click)="filtro.set(null)">Ver todos</button></p>
              }
              @for (sec of secciones(); track sec.nombre) {
                <div class="card seccion">
                  <h2>{{ sec.nombre }}</h2>
                  @for (c of sec.campos; track c.id) {
                    <div class="campo" [class]="c.estado" [id]="'campo-' + c.id">
                      <div class="label">
                        <div>{{ c.etiqueta }}</div>
                        <div class="en">{{ c.etiqueta_ds160 }}</div>
                      </div>
                      <div class="valor">
                        <div class="v">
                          @if (c.valor) { {{ c.valor }} } @else { <span class="vacio">— vacío —</span> }
                        </div>
                        <div class="srcs">
                          @for (f of c.fuentes; track $index) {
                            <span class="badge-src" [title]="f.fuente_nombre + ': ' + f.valor + (f.fecha ? ' · ' + f.fecha : '')">
                              {{ FUENTE_CORTA[f.fuente] || f.fuente_nombre }}
                              @if (f.fecha) { <span class="muted">· {{ f.fecha.slice(0, 10) }}</span> }
                            </span>
                          }
                        </div>
                        @if (c.estado === 'conflicto' || c.estado === 'faltante') {
                          <div class="nota">{{ c.nota }}</div>
                        }
                        @if (esCapturable(c)) {
                          <div class="captura no-print">
                            @if (OPCIONES[c.id]; as ops) {
                              <select [value]="borrador()[c.id] ?? valorCapturado(c)" (change)="editar(c.id, $any($event.target).value)">
                                <option value="">Elige una opción…</option>
                                @for (o of ops; track o) { <option [value]="o">{{ o }}</option> }
                              </select>
                            } @else {
                              <input [type]="c.id === 'fecha_llegada' ? 'date' : 'text'" [placeholder]="PISTAS[c.id] || 'Escribe tu respuesta'"
                                     [value]="borrador()[c.id] ?? valorCapturado(c)" (input)="editar(c.id, $any($event.target).value)"
                                     (keydown.enter)="guardarCaptura(c)" />
                            }
                            <button class="btn sm primary" (click)="guardarCaptura(c)"
                                    [disabled]="guardando() === c.id || (borrador()[c.id] ?? valorCapturado(c)) === valorCapturado(c)">
                              @if (guardando() === c.id) { <span class="spinner"></span> } @else { Guardar }
                            </button>
                          </div>
                        }
                      </div>
                      <div class="side">
                        <span class="chip" [class]="c.estado">{{ ESTADO_LABEL[c.estado] }}</span>
                        @if (c.valor) {
                          <button class="btn sm no-print" (click)="copiar(c)">{{ copiado() === c.id ? '✓ Copiado' : 'Copiar' }}</button>
                        }
                      </div>
                    </div>
                  }
                </div>
              }
            </div>

            <aside class="panel">
              <div class="card">
                <h2>Alertas</h2>
                @if (aviso()) { <p class="aviso-subida small">{{ aviso() }}</p> }
                @for (al of a.alertas; track al.id) {
                  <div class="alerta" [class]="al.severidad" [class.revisada]="al.revisada">
                    <div class="row">
                      <span class="chip" [class]="al.severidad">{{ al.severidad }}</span>
                      @if (al.revisada) { <span class="chip ok">revisada</span> }
                    </div>
                    <strong>{{ al.titulo }}</strong>
                    <p class="small">{{ al.detalle }}</p>
                    <div class="srcs">
                      @for (f of al.fuentes; track f) { <span class="badge-src">{{ FUENTE_CORTA[f] || f }}</span> }
                      @if (al.campo_id) { <a class="small no-print" [href]="'#campo-' + al.campo_id" (click)="ir($event, al.campo_id)">ver campo</a> }
                    </div>
                    @if (al.enlace || al.documento_sugerido) {
                      <div class="resolver no-print">
                        @if (al.enlace) {
                          <a class="oficial" [href]="al.enlace.url" target="_blank" rel="noopener noreferrer">↗ {{ al.enlace.texto }}</a>
                        }
                        @if (al.documento_sugerido) {
                          <label class="btn sm subir" [class.cargando]="subiendo() === al.id">
                            <input type="file" accept="image/*,application/pdf" (change)="subir(al.id, $event)" [disabled]="!!subiendo()" />
                            @if (subiendo() === al.id) { <span class="spinner"></span> Leyendo y recalculando… } @else { ⬆ Subir: {{ al.documento_sugerido }} }
                          </label>
                        }
                      </div>
                    }
                  </div>
                } @empty {
                  <p class="muted">Sin alertas.</p>
                }
              </div>

              <div class="card">
                <h2>Resumen</h2>
                @if (a.resumen_pendiente) {
                  <p class="small redactando"><span class="spinner"></span> Super Intelligence está redactando el análisis…</p>
                }
                <p class="small">{{ a.resumen.resumen }}</p>
                <ul class="small recs">
                  @for (r of a.resumen.recomendaciones; track $index) { <li>{{ r }}</li> }
                </ul>
                <p class="muted small">
                  {{ a.resumen.generado_por === 'Super Intelligence' ? 'Redactado con Super Intelligence' : 'Resumen automático (modo respaldo)' }}
                </p>
              </div>

              <div class="card">
                <h2>Documentos leídos</h2>
                @for (d of a.documentos; track $index) {
                  <div class="doc">
                    <strong class="small">{{ d.titulo }}</strong>
                    <div class="muted small">{{ d.leido_con || 'expediente' }}{{ d.fecha_documento ? ' · ' + d.fecha_documento : '' }}</div>
                  </div>
                } @empty { <p class="muted small">Sin documentos.</p> }
              </div>

              <p class="disclaimer">
                Borrador para revisión. Ningún dato fue inventado: lo que está vacío no aparece en ninguna fuente.
                Tú capturas y envías el DS-160 en el portal oficial.
              </p>
            </aside>
          </div>
        </section>
      } @else {
        <section class="container"><p>Este expediente aún no tiene análisis. <a [routerLink]="['/consulta', e.id]">Correr consulta</a></p></section>
      }
    } @else if (error()) {
      <section class="container"><p class="err">{{ error() }}</p><a routerLink="/">Volver</a></section>
    } @else {
      <section class="container"><span class="spinner"></span></section>
    }
  `,
  styles: `
    .head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin: 24px 0 16px; flex-wrap: wrap; }
    .eyebrow { color: var(--brand-2); font-weight: 700; text-transform: uppercase; font-size: .78rem; letter-spacing: .08em; margin: 0; }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .stats { display: grid; grid-template-columns: repeat(4, 1fr) 1.6fr; gap: 10px; margin-bottom: 18px; }
    @media (max-width: 860px) { .stats { grid-template-columns: repeat(2, 1fr); } }
    .stat { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; text-align: left; font: inherit; cursor: pointer; color: var(--ink); }
    .stat strong { font-size: 1.5rem; }
    .stat span { font-size: .8rem; color: var(--ink-2); }
    .stat.confirmado strong { color: var(--ok); }
    .stat.una_fuente strong { color: var(--brand); }
    .stat.conflicto strong { color: var(--bad); }
    .stat.faltante strong { color: var(--warn); }
    .stat.activo { border-color: var(--brand-2); box-shadow: 0 0 0 2px var(--brand-soft); }
    .veredicto { cursor: default; }
    .veredicto strong { font-size: 1.1rem; }
    .veredicto.ok { background: var(--ok-soft); border-color: transparent; }
    .veredicto.ok strong { color: var(--ok); }
    .veredicto.bad { background: var(--bad-soft); border-color: transparent; }
    .veredicto.bad strong { color: var(--bad); }
    .layout { display: grid; grid-template-columns: 1fr 360px; gap: 18px; align-items: start; }
    @media (max-width: 980px) { .layout { grid-template-columns: 1fr; } }
    .campos { display: flex; flex-direction: column; gap: 16px; }
    .seccion { padding: 16px 18px; }
    .campo { display: grid; grid-template-columns: 210px 1fr auto; gap: 14px; padding: 12px 0 12px 10px; border-top: 1px solid var(--line); border-left: 3px solid transparent; }
    .campo.conflicto { border-left-color: var(--bad); background: linear-gradient(90deg, var(--bad-soft), transparent 40%); }
    .campo.faltante { border-left-color: var(--warn); }
    .campo.confirmado { border-left-color: var(--ok); }
    .campo.una_fuente { border-left-color: var(--brand-soft); }
    .label { font-weight: 600; font-size: .9rem; }
    .en { font-weight: 400; font-size: .75rem; color: var(--muted); }
    .v { font-size: .95rem; word-break: break-word; }
    .vacio { color: var(--muted); font-style: italic; }
    .srcs { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; align-items: center; }
    .nota { font-size: .8rem; color: var(--ink-2); margin-top: 5px; }
    .side { display: flex; flex-direction: column; align-items: end; gap: 6px; }
    .panel { display: flex; flex-direction: column; gap: 14px; position: sticky; top: 80px; max-height: calc(100vh - 100px); overflow: auto; }
    @media (max-width: 980px) { .panel { position: static; max-height: none; } }
    .alerta { padding: 10px 0 10px 10px; border-top: 1px solid var(--line); border-left: 3px solid var(--line); }
    .alerta.alta { border-left-color: var(--bad); }
    .alerta.media { border-left-color: var(--warn); }
    .alerta.revisada { opacity: .6; }
    .alerta .row { display: flex; gap: 6px; margin-bottom: 4px; }
    .alerta p { margin: 4px 0; color: var(--ink-2); }
    .recs { padding-left: 18px; color: var(--ink-2); }
    .captura { display: flex; gap: 8px; margin-top: 8px; align-items: center; }
    .captura input, .captura select { flex: 1; padding: 8px 10px; border: 1px solid #d6ddd8; border-radius: 8px; font: inherit; font-size: .88rem; background: #fff; color: var(--ink); }
    .captura input:focus, .captura select:focus { outline: 2px solid var(--brand-soft); border-color: var(--brand-2); }
    .resolver { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; align-items: flex-start; }
    .oficial { font-size: .8rem; font-weight: 600; color: var(--brand); text-decoration: none; }
    .oficial:hover { text-decoration: underline; }
    .subir { white-space: normal; text-align: left; }
    .subir input { display: none; }
    .aviso-subida { background: var(--brand-soft); color: var(--brand); border-radius: 8px; padding: 8px 10px; font-weight: 600; }
    .redactando { display: flex; gap: 8px; align-items: center; color: var(--brand); font-weight: 600; }
    .doc { padding: 6px 0; border-top: 1px solid var(--line); }
    .err { color: var(--bad); }
    @media print {
      .layout { grid-template-columns: 1fr; }
      .panel { position: static; max-height: none; }
      .stat { cursor: default; }
    }
  `,
})
export class Resultado implements OnInit {
  protected api = inject(ApiService);
  protected readonly ESTADO_LABEL = ESTADO_LABEL;
  protected readonly FUENTE_CORTA = FUENTE_CORTA;
  protected readonly hora = hora;
  protected readonly estados: EstadoCampo[] = ['confirmado', 'una_fuente', 'conflicto', 'faltante'];

  readonly id = input.required<string>();
  readonly exp = signal<Expediente | null>(null);
  readonly error = signal('');
  readonly filtro = signal<EstadoCampo | null>(null);
  readonly copiado = signal<string | null>(null);
  readonly subiendo = signal<string | null>(null);
  readonly guardando = signal<string | null>(null);
  readonly borrador = signal<Record<string, string>>({});
  protected readonly OPCIONES: Record<string, string[]> = {
    otros_nombres: ['NO', 'SÍ (anótalos en el portal)'],
    estado_civil: ['SOLTERO(A)', 'CASADO(A)', 'UNIÓN LIBRE', 'DIVORCIADO(A)', 'VIUDO(A)', 'SEPARADO(A) LEGALMENTE'],
  };
  protected readonly PISTAS: Record<string, string> = {
    duracion: 'Ej. 7 días',
    domicilio_eua: 'Ej. Hotel Marriott, 1600 N Mesa St, El Paso, TX 79902',
    telefono: 'Ej. 614 123 4567',
    correo: 'tucorreo@ejemplo.com',
    contacto_eua: 'Ej. Hotel donde te hospedas, con su teléfono',
    empleador_domicilio: 'Calle, número, colonia, ciudad',
    empleador_telefono: 'Ej. 614 410 2200',
    ingreso_mensual: 'Ej. 25,000 MXN',
    puesto: 'Ej. Supervisor de producción: coordino turnos y calidad',
  };
  readonly aviso = signal('');

  readonly secciones = computed(() => {
    const a = this.exp()?.analisis;
    if (!a) return [];
    const f = this.filtro();
    const out: { nombre: string; campos: Campo[] }[] = [];
    for (const c of a.campos) {
      if (f && c.estado !== f) continue;
      let s = out.find((x) => x.nombre === c.seccion);
      if (!s) out.push((s = { nombre: c.seccion, campos: [] }));
      s.campos.push(c);
    }
    return out;
  });

  readonly alertasPendientes = computed(() => this.exp()?.analisis?.alertas.filter((a) => !a.revisada).length ?? 0);

  async ngOnInit() {
    try {
      this.exp.set(await this.api.expediente(this.id()));
      this.esperarResumen();
    } catch {
      this.error.set('No se encontró el expediente. Si reiniciaste el backend, vuelve a capturarlo.');
    }
  }

  /** Mientras Super Intelligence redacta el resumen, consulta cada 2 s (máximo 90 s). */
  private async esperarResumen() {
    for (let i = 0; i < 45 && this.exp()?.analisis?.resumen_pendiente; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const e = await this.api.expediente(this.id());
        this.exp.update((prev) =>
          prev?.analisis && e.analisis
            ? { ...prev, analisis: { ...prev.analisis, resumen: e.analisis.resumen, resumen_pendiente: e.analisis.resumen_pendiente } }
            : prev,
        );
      } catch {
        return;
      }
    }
  }

  toggleFiltro(s: EstadoCampo) {
    this.filtro.set(this.filtro() === s ? null : s);
  }

  async copiar(c: Campo) {
    try {
      await navigator.clipboard.writeText(c.valor);
    } catch {
      const t = document.createElement('textarea');
      t.value = c.valor;
      document.body.appendChild(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    this.copiado.set(c.id);
    setTimeout(() => this.copiado() === c.id && this.copiado.set(null), 1500);
  }

  /** Campos que la persona puede responder aquí: los que no tiene ninguna fuente o los que ya respondió. */
  esCapturable(c: Campo) {
    return c.estado === 'faltante' || c.fuentes.some((f) => f.fuente === 'captura_persona');
  }

  valorCapturado(c: Campo) {
    return c.fuentes.find((f) => f.fuente === 'captura_persona')?.valor ?? '';
  }

  editar(id: string, valor: string) {
    this.borrador.update((b) => ({ ...b, [id]: valor }));
  }

  async guardarCaptura(c: Campo) {
    const valor = (this.borrador()[c.id] ?? this.valorCapturado(c)).trim();
    this.guardando.set(c.id);
    try {
      this.exp.set(await this.api.guardarCapturas(this.id(), { [c.id]: valor }));
      this.borrador.update((b) => {
        const { [c.id]: _, ...resto } = b;
        return resto;
      });
      this.esperarResumen();
    } catch {
      this.aviso.set('No se pudo guardar tu respuesta.');
    } finally {
      this.guardando.set(null);
    }
  }

  /** Sube el documento que resuelve una alerta, lo lee con Super Intelligence y recalcula el DS-160. */
  async subir(alertaId: string, ev: Event) {
    const input = ev.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;
    this.subiendo.set(alertaId);
    this.aviso.set('');
    try {
      const r = await this.api.subirDocumentos(this.id(), [archivo]);
      if (!r.leidos.length) {
        this.aviso.set('No se pudo leer el documento. Revisa que sea una foto o PDF legible.');
        return;
      }
      this.exp.set(await this.api.analizar(this.id()));
      this.aviso.set(`Se leyó "${archivo.name}" y se recalculó el DS-160.`);
      this.esperarResumen();
    } catch {
      this.aviso.set('No se pudo subir el documento.');
    } finally {
      this.subiendo.set(null);
      input.value = '';
    }
  }

  ir(ev: Event, campoId: string) {
    ev.preventDefault();
    this.filtro.set(null);
    setTimeout(() => document.getElementById('campo-' + campoId)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  imprimir() {
    window.print();
  }
}
