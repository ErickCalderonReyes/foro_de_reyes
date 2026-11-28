import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Alerta, Consulta, Documento, Expediente, Health, PersonaDemo, PreguntaEntrevista, Retro } from './models';

export const API_URL = 'http://localhost:8000/api';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  health() {
    return firstValueFrom(this.http.get<Health>(`${API_URL}/health`));
  }

  personasDemo() {
    return firstValueFrom(this.http.get<PersonaDemo[]>(`${API_URL}/demo/personas`));
  }

  crearExpediente(nombre: string, curp: string) {
    return firstValueFrom(this.http.post<Expediente>(`${API_URL}/expedientes`, { nombre, curp }));
  }

  expediente(id: string) {
    return firstValueFrom(this.http.get<Expediente>(`${API_URL}/expedientes/${id}`));
  }

  consultar(id: string, sistema: string) {
    return firstValueFrom(this.http.post<Consulta>(`${API_URL}/expedientes/${id}/consultas/${sistema}`, {}));
  }

  subirDocumentos(id: string, archivos: File[]) {
    const form = new FormData();
    archivos.forEach((a) => form.append('archivos', a, a.name));
    return firstValueFrom(
      this.http.post<{ leidos: Documento[]; no_leidos: { archivo: string; motivo: string }[] }>(
        `${API_URL}/expedientes/${id}/documentos`,
        form,
      ),
    );
  }

  analizar(id: string) {
    return firstValueFrom(this.http.post<Expediente>(`${API_URL}/expedientes/${id}/analisis`, {}));
  }

  revisarAlerta(id: string, alertaId: string, revisada: boolean) {
    return firstValueFrom(
      this.http.post<Alerta>(`${API_URL}/expedientes/${id}/alertas/${alertaId}/revisar?revisada=${revisada}`, {}),
    );
  }

  marcarLista(id: string) {
    return firstValueFrom(this.http.post<Expediente>(`${API_URL}/expedientes/${id}/lista`, {}));
  }

  iniciarEntrevista(id: string) {
    return firstValueFrom(
      this.http.post<{ preguntas: PreguntaEntrevista[]; voz: string }>(`${API_URL}/expedientes/${id}/entrevista`, {}),
    );
  }

  responderEntrevista(id: string, preguntaId: string, respuesta: string) {
    return firstValueFrom(
      this.http.post<Retro>(`${API_URL}/expedientes/${id}/entrevista/responder`, { pregunta_id: preguntaId, respuesta }),
    );
  }

  retroEntrevista(id: string, preguntaId: string) {
    return firstValueFrom(this.http.get<Retro>(`${API_URL}/expedientes/${id}/entrevista/respuestas/${preguntaId}`));
  }

  voz(texto: string) {
    return firstValueFrom(this.http.post(`${API_URL}/voz`, { texto }, { responseType: 'blob' }));
  }

  exportUrl(id: string) {
    return `${API_URL}/expedientes/${id}/export.docx`;
  }
}

/** Etiquetas comunes para la interfaz */
export const ESTADO_LABEL: Record<string, string> = {
  confirmado: 'Confirmado',
  una_fuente: 'Una fuente',
  conflicto: 'Conflicto',
  faltante: 'Faltante',
};

export const FUENTE_CORTA: Record<string, string> = {
  renapo: 'RENAPO',
  sre: 'SRE',
  ine: 'INE',
  sat: 'SAT',
  imss: 'IMSS',
  constancia_laboral: 'Constancia',
  estado_cuenta: 'Edo. cuenta',
  pasaporte: 'Pasaporte',
  curp: 'CURP (doc.)',
  historial_imss: 'IMSS (doc.)',
  comprobante_domicilio: 'Comp. domicilio',
  captura: 'Captura',
  regla: 'Regla DS-160',
  expediente: 'Expediente',
};

export function hora(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
