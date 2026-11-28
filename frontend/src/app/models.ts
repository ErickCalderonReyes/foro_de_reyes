export type EstadoCampo = 'confirmado' | 'una_fuente' | 'conflicto' | 'faltante';
export type Severidad = 'alta' | 'media' | 'info';

export interface Health {
  status: string;
  servicio: string;
  super_intelligence: string;
  voz?: string;
  sistemas: { clave: string; nombre: string }[];
}

export interface PersonaDemo {
  curp: string;
  etiqueta: string;
  nombre: string;
}

export interface Sistema {
  clave: string;
  nombre: string;
  descripcion: string;
}

export interface Consulta {
  sistema: string;
  nombre: string;
  descripcion: string;
  consultado_en: string;
  estatus: 'encontrado' | 'sin_registro';
  datos: Record<string, unknown>;
  simulado: boolean;
}

export interface Fuente {
  fuente: string;
  fuente_nombre: string;
  valor: string;
  fecha: string | null;
}

export interface Campo {
  id: string;
  seccion: string;
  etiqueta: string;
  etiqueta_ds160: string;
  valor: string;
  estado: EstadoCampo;
  fuentes: Fuente[];
  nota: string;
}

export interface Alerta {
  id: string;
  severidad: Severidad;
  titulo: string;
  detalle: string;
  fuentes: string[];
  campo_id: string | null;
  revisada: boolean;
  enlace?: { texto: string; url: string } | null;
  documento_sugerido?: string | null;
}

export interface Documento {
  tipo: string;
  titulo: string;
  fecha_documento: string | null;
  datos: Record<string, string>;
  leido_con?: string;
}

export interface Analisis {
  campos: Campo[];
  alertas: Alerta[];
  resumen_estados: Record<EstadoCampo, number>;
  documentos: Documento[];
  origen_documentos: string;
  resumen: {
    resumen: string;
    recomendaciones: string[];
    listo_para_enviar: boolean;
    generado_por: string;
  };
  generado_en: string;
  resumen_pendiente?: boolean;
}

export interface Expediente {
  id: string;
  nombre: string;
  curp: string;
  consultas: Record<string, Consulta>;
  documentos: Documento[];
  analisis: Analisis | null;
  lista: boolean;
  sistemas: Sistema[];
}

export interface PreguntaEntrevista {
  id: string;
  pregunta: string;
  motivo: string;
  esperado: string;
  campo_id: string | null;
  conflicto?: boolean;
}

export interface Retro {
  evaluacion: 'bien' | 'mejorable' | 'riesgo';
  comentario: string;
  sugerencia: string;
  generado_por: string;
  pendiente?: boolean;
}
