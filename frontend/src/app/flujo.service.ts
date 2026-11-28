import { Injectable, signal } from '@angular/core';

/** Estado compartido entre pantallas: los archivos elegidos en la captura se suben durante la consulta. */
@Injectable({ providedIn: 'root' })
export class FlujoService {
  readonly archivosPendientes = signal<File[]>([]);
}
