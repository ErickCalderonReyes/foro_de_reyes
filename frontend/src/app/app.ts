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
          <img class="mark" src="icono-180.png" alt="SI for Visa" width="40" height="40" />
          <span><strong>SI for Visa</strong><small>Organiza tu información</small></span>
        </a>
        <nav class="status">
          <a routerLink="/" class="nav">Formulario</a>
          @if (health(); as h) {
            <span class="pill" [class.off]="h.super_intelligence !== 'conectada'">
              <span class="dot"></span> {{ h.super_intelligence === 'conectada' ? 'Super Intelligence activa' : 'Modo respaldo' }}
            </span>
          } @else if (error()) {
            <span class="pill bad"><span class="dot"></span> Backend sin conexión</span>
          } @else {
            <span class="pill"><span class="spinner"></span> Conectando…</span>
          }
        </nav>
      </div>
    </header>
    <main>
      <router-outlet />
    </main>
    <footer class="no-print">
      <div class="container foot">
        <span>© 2026 SI for Visa · Prototipo demostrativo · Datos ficticios</span>
        <span>No es un sitio gubernamental.</span>
      </div>
    </footer>
  `,
  styles: `
    .topbar { background: var(--surface); border-bottom: 1px solid var(--line); position: sticky; top: 0; z-index: 10; }
    .bar { display: flex; align-items: center; justify-content: space-between; padding-top: 14px; padding-bottom: 14px; gap: 12px; flex-wrap: wrap; }
    .logo { display: flex; align-items: center; gap: 12px; text-decoration: none; color: var(--ink); }
    .logo strong { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 1.05rem; }
    .logo small { display: block; color: var(--muted); font-size: .75rem; }
    .mark { width: 42px; height: 42px; border-radius: 10px; background: #fff; border: 1px solid var(--line); padding: 3px; object-fit: contain; }
    .status { display: flex; gap: 20px; align-items: center; flex-wrap: wrap; }
    .nav { color: var(--ink); font-weight: 600; text-decoration: none; }
    .pill { display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px; border-radius: 999px; background: var(--brand-soft); border: 1px solid #cfe3dd; color: var(--brand); font-weight: 600; font-size: .8rem; }
    .pill .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ok); }
    .pill.off { background: var(--warn-soft); border-color: #f3dcb5; color: var(--warn); }
    .pill.off .dot { background: var(--warn); }
    .pill.bad { background: var(--bad-soft); border-color: #f5c9c4; color: var(--bad); }
    .pill.bad .dot { background: var(--bad); }
    footer { border-top: 1px solid var(--line); margin-top: 40px; }
    .foot { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; color: var(--muted); font-size: .8rem; padding-top: 22px; padding-bottom: 28px; }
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
