import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { ApiService } from './api.service';
import { Health } from './models';

@Component({
  imports: [RouterOutlet, RouterLink],
  selector: 'app-root',
  template: `
    <header class="topbar no-print">
      <div class="container bar">
        <a routerLink="/" class="logo">
          <span class="mark">SI</span>
          <span><strong>SI for Visa</strong><small>DS-160 con Super Intelligence</small></span>
        </a>
        <div class="status">
          @if (health(); as h) {
            <span class="chip ok">● API {{ h.status }}</span>
            <span class="chip" [class.ok]="h.super_intelligence === 'conectada'" [class.warn]="h.super_intelligence !== 'conectada'">
              Super Intelligence: {{ h.super_intelligence }}
            </span>
          } @else if (error()) {
            <span class="chip bad">● Backend sin conexión</span>
          } @else {
            <span class="chip"><span class="spinner"></span> Conectando…</span>
          }
        </div>
      </div>
    </header>
    <main>
      <router-outlet />
    </main>
    <footer class="container muted small no-print">
      Datos 100% ficticios para el Super Intelligence Hackathon · Chihuahua 2026. Los sistemas de gobierno están simulados.
      SI for Visa nunca entra ni envía nada al portal del consulado.
    </footer>
  `,
  styles: `
    .topbar { background: var(--surface); border-bottom: 1px solid var(--line); position: sticky; top: 0; z-index: 10; }
    .bar { display: flex; align-items: center; justify-content: space-between; padding-top: 12px; padding-bottom: 12px; gap: 12px; flex-wrap: wrap; }
    .logo { display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--ink); }
    .logo small { display: block; color: var(--muted); font-size: .75rem; }
    .mark { background: var(--brand); color: #fff; font-weight: 800; border-radius: 9px; width: 38px; height: 38px; display: grid; place-items: center; letter-spacing: .5px; }
    .status { display: flex; gap: 8px; flex-wrap: wrap; }
    footer { padding-top: 8px; padding-bottom: 32px; }
  `,
})
export class App implements OnInit {
  private api = inject(ApiService);
  protected readonly health = signal<Health | null>(null);
  protected readonly error = signal(false);

  async ngOnInit() {
    try {
      this.health.set(await this.api.health());
    } catch {
      this.error.set(true);
    }
  }
}
