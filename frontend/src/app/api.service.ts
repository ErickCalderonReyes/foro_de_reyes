import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Alerta, Consulta, Documento, Expediente, Health, PersonaDemo, PreguntaEntrevista, Retro } from './models';

// En desarrollo (ng serve en 4200) el backend vive en 8000; publicado, el backend sirve la app en el mismo origen
export const API_URL = location.port === '4200' ? 'http://localhost:8000/api' : '/api';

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

  async subirDocumentos(id: string, archivos: File[]) {
    const form = new FormData();
    for (const a of archivos) {
      const listo = await reducirFoto(a);
      form.append('archivos', listo, listo.name);
    }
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

  guardarCapturas(id: string, valores: Record<string, string>) {
    return firstValueFrom(this.http.post<Expediente>(`${API_URL}/expedientes/${id}/capturas`, { valores }));
  }

  pdfUrl(id: string) {
    return `${API_URL}/expedientes/${id}/export.pdf`;
  }

  exportUrl(id: string) {
    return `${API_URL}/expedientes/${id}/export.docx`;
  }
}

/**
 * Las fotos del celular suelen pesar varios MB; la API de Claude acepta imágenes de hasta 5 MB.
 * Se reducen a 2000 px de lado mayor en JPEG antes de subirlas. Los PDF se suben tal cual.
 */
export async function reducirFoto(archivo: File): Promise<File> {
  if (!archivo.type.startsWith('image/') || archivo.size < 1_500_000) return archivo;
  try {
    const bitmap = await createImageBitmap(archivo);
    const escala = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) return archivo;
    return new File([blob], archivo.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return archivo; // formato que el navegador no puede abrir (p. ej. HEIC): se sube tal cual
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
  acta_nacimiento: 'Acta nac.',
  credencial_ine: 'INE (doc.)',
  constancia_fiscal: 'Const. fiscal',
  captura: 'Captura',
  regla: 'Regla DS-160',
  captura_persona: 'Tu respuesta',
  expediente: 'Expediente',
};

export function hora(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
