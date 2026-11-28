import { Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../api.service';
import { PreguntaEntrevista, Retro } from '../models';

type Fase = 'cargando' | 'intro' | 'hablando' | 'respondiendo' | 'evaluando' | 'retro' | 'fin' | 'error';

interface Turno {
  pregunta: PreguntaEntrevista;
  respuesta: string;
  retro: Retro;
}

const EVAL_LABEL: Record<string, string> = { bien: 'Bien', mejorable: 'Mejorable', riesgo: 'Riesgo' };

@Component({
  selector: 'app-entrevista',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="container narrow">
      <div class="head">
        <div>
          <p class="eyebrow-line">Ensayo de entrevista consular</p>
          <h1>Practica tu entrevista</h1>
          <p class="muted">Preguntas basadas en tu propio expediente. El cónsul habla con voz y Super Intelligence evalúa cada respuesta.</p>
        </div>
        <a class="btn" [routerLink]="['/resultado', id()]">← DS-160</a>
      </div>

      @switch (fase()) {
        @case ('cargando') { <div class="card"><span class="spinner"></span> Preparando tu entrevista…</div> }
        @case ('error') { <div class="card err">{{ error() }}</div> }
        @case ('intro') {
          <div class="card intro">
            <div class="consul grande"><span>🎙️</span></div>
            <h2>{{ preguntas().length }} preguntas, como en la ventanilla</h2>
            <p class="muted">Responde en voz alta con el micrófono o escribe tu respuesta. Sé breve, claro y consistente con tus documentos.</p>
            <p class="small muted">Voz del cónsul: {{ motorVoz() === 'elevenlabs' ? 'ElevenLabs' : 'voz del navegador' }}
              · Micrófono: {{ hayMicro ? 'disponible' : 'no disponible en este navegador (usa Chrome o escribe)' }}</p>
            <button class="btn primary big" (click)="comenzar()">Comenzar entrevista</button>
          </div>
        }
        @case ('fin') {
          <div class="card intro">
            <h2>Entrevista terminada</h2>
            <div class="marcador">
              <div class="m bien"><strong>{{ conteo().bien }}</strong><span>Bien</span></div>
              <div class="m mejorable"><strong>{{ conteo().mejorable }}</strong><span>Mejorable</span></div>
              <div class="m riesgo"><strong>{{ conteo().riesgo }}</strong><span>Riesgo</span></div>
            </div>
            <p class="muted">{{ conteo().riesgo ? 'Revisa las respuestas marcadas en riesgo: contradicen tu expediente o pueden levantar dudas.' : '¡Buen ensayo! Tus respuestas son consistentes con tu expediente.' }}</p>
            <div class="row">
              <button class="btn primary" (click)="reiniciar()">Ensayar otra vez</button>
              <a class="btn" [routerLink]="['/resultado', id()]">Volver al DS-160</a>
            </div>
          </div>
        }
        @default {
          @if (actual(); as p) {
            <div class="card escena">
              <div class="top">
                <span class="chip">Pregunta {{ indice() + 1 }} de {{ preguntas().length }}</span>
                <div class="barra"><div [style.width.%]="(100 * indice()) / preguntas().length"></div></div>
              </div>
              <div class="consul-row">
                <div class="consul" [class.habla]="fase() === 'hablando'"><span>🎙️</span></div>
                <div class="burbuja">
                  <div class="quien">Cónsul</div>
                  <div class="texto">{{ p.pregunta }}</div>
                  <button class="btn sm ghost" (click)="decir(p.pregunta)" [disabled]="fase() === 'hablando'">🔊 Repetir</button>
                </div>
              </div>

              @if (fase() === 'respondiendo' || fase() === 'evaluando') {
                <div class="respuesta">
                  @if (escuchando()) {
                    <div class="en-vivo"><span class="punto"></span> Escuchando… lo que dices aparece aquí en tiempo real</div>
                  }
                  <textarea [ngModel]="respuesta()" (ngModelChange)="respuesta.set($event)" rows="3" placeholder="Tu respuesta…"
                            [class.dictando]="escuchando()" [disabled]="fase() === 'evaluando'"></textarea>
                  @if (escuchando() && provisional()) {
                    <p class="provisional">… {{ provisional() }}</p>
                  }
                  <div class="row">
                    @if (hayMicro) {
                      <button class="btn" [class.grabando]="escuchando()" (click)="toggleMicro()" [disabled]="fase() === 'evaluando'">
                        {{ escuchando() ? '⏹ Detener' : '🎤 Responder con voz' }}
                      </button>
                    }
                    <button class="btn primary" (click)="enviar()" [disabled]="!respuesta().trim() || fase() === 'evaluando'">
                      @if (fase() === 'evaluando') { <span class="spinner"></span> Evaluando… } @else { Enviar respuesta }
                    </button>
                  </div>
                </div>
              }

              @if (fase() === 'retro' && ultima(); as t) {
                <div class="retro" [class]="t.retro.evaluacion">
                  <div class="row"><span class="chip" [class]="evalClase(t.retro.evaluacion)">{{ EVAL_LABEL[t.retro.evaluacion] }}</span>
                    @if (t.retro.pendiente) {
                      <span class="small analiza"><span class="spinner"></span> Super Intelligence está analizando tu respuesta…</span>
                    } @else {
                      <span class="small muted">{{ t.retro.generado_por === 'Super Intelligence' ? 'Evaluado con Super Intelligence' : 'Evaluación automática' }}</span>
                    }</div>
                  <p><strong>{{ t.retro.comentario }}</strong></p>
                  <p class="small">💡 {{ t.retro.sugerencia }}</p>
                  <p class="small muted">Tu expediente dice: {{ t.pregunta.esperado }}</p>
                  <button class="btn primary" (click)="siguiente()">
                    {{ indice() + 1 < preguntas().length ? 'Siguiente pregunta →' : 'Ver resultado' }}
                  </button>
                </div>
              }
              <p class="small muted motivo">¿Por qué la preguntan? {{ p.motivo }}</p>
            </div>
          }
        }
      }

      @if (turnos().length && fase() !== 'intro') {
        <div class="card historial">
          <h2>Tus respuestas</h2>
          @for (t of turnos(); track $index) {
            <div class="turno">
              <div class="row"><span class="chip" [class]="evalClase(t.retro.evaluacion)">{{ EVAL_LABEL[t.retro.evaluacion] }}</span>
                <strong class="small">{{ t.pregunta.pregunta }}</strong></div>
              <p class="small">“{{ t.respuesta }}”</p>
            </div>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .narrow { max-width: 860px; }
    .head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin: 24px 0 16px; }
    .card { margin-bottom: 16px; }
    .intro { text-align: center; padding: 32px; }
    .intro .muted { max-width: 560px; margin-left: auto; margin-right: auto; }
    .big { padding: 14px 28px; font-size: 1rem; margin-top: 10px; }
    .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .intro .row { justify-content: center; margin-top: 14px; }
    .consul { width: 56px; height: 56px; flex: none; border-radius: 50%; background: var(--ink); display: grid; place-items: center; font-size: 1.5rem; }
    .consul.grande { width: 76px; height: 76px; font-size: 2rem; margin: 0 auto 14px; }
    .consul.habla { animation: pulso 1s ease-in-out infinite; }
    @keyframes pulso { 0%, 100% { box-shadow: 0 0 0 0 rgba(31, 122, 112, .5); } 50% { box-shadow: 0 0 0 12px rgba(31, 122, 112, 0); } }
    .top { display: flex; gap: 12px; align-items: center; margin-bottom: 18px; }
    .barra { flex: 1; height: 6px; background: var(--gray-soft); border-radius: 99px; overflow: hidden; }
    .barra div { height: 100%; background: var(--brand-2); transition: width .3s; }
    .consul-row { display: flex; gap: 14px; align-items: flex-start; }
    .burbuja { background: var(--brand-soft); border-radius: 4px 16px 16px 16px; padding: 14px 16px; flex: 1; }
    .quien { font-size: .75rem; font-weight: 700; color: var(--brand); text-transform: uppercase; letter-spacing: .08em; }
    .texto { font-size: 1.15rem; font-weight: 600; margin: 4px 0 8px; font-family: 'Plus Jakarta Sans', sans-serif; }
    .respuesta { margin-top: 18px; }
    .en-vivo { display: flex; align-items: center; gap: 8px; color: var(--bad); font-weight: 600; font-size: .85rem; margin-bottom: 6px; }
    .punto { width: 9px; height: 9px; border-radius: 50%; background: var(--bad); animation: pulso 1s infinite; }
    textarea.dictando { border-color: var(--bad); box-shadow: 0 0 0 3px var(--bad-soft); }
    .provisional { color: var(--muted); font-style: italic; font-size: .85rem; margin: -4px 0 8px; }
    textarea { width: 100%; padding: 12px 14px; border: 1px solid #d6ddd8; border-radius: 10px; font: inherit; resize: vertical; margin-bottom: 10px; background: #fff; color: var(--ink); }
    .grabando { border-color: var(--bad); color: var(--bad); animation: pulso 1s infinite; }
    .retro { margin-top: 18px; padding: 16px; border-radius: 12px; border-left: 4px solid var(--ok); background: var(--ok-soft); }
    .retro.mejorable { border-left-color: var(--warn); background: var(--warn-soft); }
    .retro.riesgo { border-left-color: var(--bad); background: var(--bad-soft); }
    .retro p { margin: 8px 0; }
    .motivo { margin-top: 16px; margin-bottom: 0; }
    .marcador { display: flex; gap: 12px; justify-content: center; margin: 18px 0; }
    .m { min-width: 100px; padding: 12px; border-radius: 12px; display: flex; flex-direction: column; }
    .m strong { font-size: 1.8rem; }
    .m.bien { background: var(--ok-soft); color: var(--ok); }
    .m.mejorable { background: var(--warn-soft); color: var(--warn); }
    .m.riesgo { background: var(--bad-soft); color: var(--bad); }
    .turno { padding: 10px 0; border-top: 1px solid var(--line); }
    .turno p { margin: 4px 0 0; color: var(--ink-2); }
    .err { color: var(--bad); }
    .analiza { display: inline-flex; gap: 6px; align-items: center; color: var(--brand); font-weight: 600; }
  `,
})
export class Entrevista implements OnInit, OnDestroy {
  private api = inject(ApiService);
  protected readonly EVAL_LABEL = EVAL_LABEL;

  readonly id = input.required<string>();
  readonly fase = signal<Fase>('cargando');
  readonly preguntas = signal<PreguntaEntrevista[]>([]);
  readonly indice = signal(0);
  readonly turnos = signal<Turno[]>([]);
  readonly escuchando = signal(false);
  readonly motorVoz = signal('navegador');
  readonly error = signal('');
  readonly respuesta = signal('');
  /** Texto que el reconocimiento de voz aún no confirma (se muestra en gris mientras hablas) */
  readonly provisional = signal('');

  readonly actual = computed(() => this.preguntas()[this.indice()]);
  readonly ultima = computed(() => this.turnos().at(-1));
  readonly conteo = computed(() => {
    const c = { bien: 0, mejorable: 0, riesgo: 0 };
    this.turnos().forEach((t) => c[t.retro.evaluacion]++);
    return c;
  });

  private audio?: HTMLAudioElement;
  private reconocimiento: any = null;
  protected readonly hayMicro = !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  async ngOnInit() {
    try {
      const r = await this.api.iniciarEntrevista(this.id());
      this.preguntas.set(r.preguntas);
      this.motorVoz.set(r.voz);
      this.fase.set('intro');
    } catch {
      this.error.set('No se pudo preparar la entrevista. Primero genera el DS-160 de este expediente.');
      this.fase.set('error');
    }
  }

  ngOnDestroy() {
    this.audio?.pause();
    speechSynthesis?.cancel();
    this.reconocimiento?.stop();
  }

  evalClase(e: string) {
    return e === 'bien' ? 'ok' : e === 'mejorable' ? 'warn' : 'bad';
  }

  async comenzar() {
    this.indice.set(0);
    this.turnos.set([]);
    await this.preguntar();
  }

  reiniciar() {
    this.comenzar();
  }

  private async preguntar() {
    this.respuesta.set('');
    this.provisional.set('');
    await this.decir(this.actual().pregunta);
  }

  async decir(texto: string) {
    this.fase.set('hablando');
    this.audio?.pause();
    try {
      if (this.motorVoz() !== 'elevenlabs') throw new Error('sin elevenlabs');
      const blob = await this.api.voz(texto);
      const url = URL.createObjectURL(blob);
      this.audio = new Audio(url);
      await new Promise<void>((resolve) => {
        this.audio!.onended = () => resolve();
        this.audio!.onerror = () => resolve();
        this.audio!.play().catch(() => resolve());
      });
      URL.revokeObjectURL(url);
    } catch {
      await this.vozNavegador(texto);
    }
    if (this.fase() === 'hablando') this.fase.set('respondiendo');
  }

  private vozNavegador(texto: string): Promise<void> {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) return resolve();
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = 'es-MX';
      const voz = speechSynthesis.getVoices().find((v) => v.lang.startsWith('es'));
      if (voz) u.voice = voz;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
      setTimeout(resolve, Math.max(3000, texto.length * 90));
    });
  }

  toggleMicro() {
    if (this.escuchando()) {
      this.reconocimiento?.stop();
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'es-MX';
    rec.interimResults = true;
    rec.continuous = true;
    const base = this.respuesta() ? this.respuesta().trim() + ' ' : '';
    rec.onresult = (ev: any) => {
      // Los signals hacen que la transcripción se pinte en vivo (la app no usa zone.js)
      let final = '';
      let interino = '';
      for (let i = 0; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) final += t;
        else interino += t;
      }
      this.respuesta.set((base + final + interino).trimStart());
      this.provisional.set(interino);
    };
    rec.onend = () => {
      this.escuchando.set(false);
      this.provisional.set('');
    };
    rec.onerror = () => this.escuchando.set(false);
    this.reconocimiento = rec;
    this.escuchando.set(true);
    rec.start();
  }

  async enviar() {
    const texto = this.respuesta().trim();
    if (!texto) return;
    this.reconocimiento?.stop();
    this.fase.set('evaluando');
    const p = this.actual();
    try {
      const retro = await this.api.responderEntrevista(this.id(), p.id, texto);
      this.turnos.update((t) => [...t, { pregunta: p, respuesta: texto, retro }]);
      this.fase.set('retro');
      if (retro.pendiente) this.esperarRetro(p.id);
    } catch {
      this.error.set('No se pudo evaluar la respuesta.');
      this.fase.set('respondiendo');
    }
  }

  /** Consulta cada 1.5 s hasta que Super Intelligence termine de evaluar (máximo 60 s). */
  private async esperarRetro(preguntaId: string) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      try {
        const retro = await this.api.retroEntrevista(this.id(), preguntaId);
        if (!retro.pendiente) {
          this.turnos.update((ts) => ts.map((t) => (t.pregunta.id === preguntaId ? { ...t, retro } : t)));
          return;
        }
      } catch {
        return;
      }
    }
  }

  async siguiente() {
    if (this.indice() + 1 >= this.preguntas().length) {
      this.fase.set('fin');
      return;
    }
    this.indice.update((i) => i + 1);
    await this.preguntar();
  }
}
