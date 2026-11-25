# CINE UX REDESIGN

Fase extraordinaria tras la Fase 5 (`4b3a615`). No es la Fase 6.
Estado: diseño V2 aprobado e implementado en el estudio de serie. Espera la prueba personal dentro de Foldder. La Fase 6 no ha empezado.

## Prototipo

URL: [http://localhost:3000/cine-ux-prototype](http://localhost:3000/cine-ux-prototype)

- `src/app/cine-ux-prototype/page.tsx`
- `src/app/cine-ux-prototype/Prototype.tsx`
- Fixtures: `public/cine-ux-prototype/`

El prototipo se conserva como referencia visual. La interfaz de producción no lo incrusta: el estudio de serie usa los mismos tokens, la misma composición y los componentes reales.

Recorrido del prototipo: botón «Recorrido». Vistas directas con `?view=home|direction|characters|locations|props|voices|references|script-empty|plan|storyboard|shot|video`. Inspector: `&inspector=1`. Prueba de escala: `&chapters=20` y `&shots=24&density=compact`.

## V2 — Cinematic Editorial

La arquitectura de V1 se conserva: barra superior, navegación lateral, área central e inspector. Cambia el lenguaje visual.

- Fondo `#080808`, paneles `#111111`, auxiliares `#171717`, divisores `#252525`.
- Texto `#F5F5F5` / secundario `#A0A0A0`. Acento `#DE323F` solo en la acción principal y en el indicador de selección.
- Sin sombras, sin pastillas y sin esquinas redondeadas en imagen, miniatura o contenedor.
- Títulos con Passion One, la tipografía de identidad de Foldder. Cuerpo, navegación, tablas y controles en Helvetica.
- Barra de 50 px. Navegación de 204 px, plegable, con icono fino y marca roja de 2 px. La lista de capítulos tiene scroll propio.
- Inspector de 320 px, cerrado al entrar en una galería, abierto al seleccionar, con scroll propio.
- La imagen ocupa la superficie. Los metadatos van en una línea bajo el fotograma, sin tapar el encuadre.

### Pantallas

1. Resumen: portada a sangre con degradado, título grande y «Continuar producción». Capítulos como miniaturas, no como tarjetas.
2. Dirección: moodboard de proporciones distintas y selectores compactos. Avanzada plegada.
3. Personajes: retratos 3:4. El inspector prioriza las referencias (frontal, perfil, espalda, tres cuartos, rostro, expresión, vestuario, textura).
4. Localizaciones: galería horizontal. El inspector muestra zonas, no repite un decorado enorme.
5. Atrezo: rejilla densa. Sin foto suelta en el documento, el hueco queda vacío.
6. Voces: filas de 84 px. Idioma «Gallego». Sin onda inventada y sin síntesis.
7. Referencias: contact sheet y filtros de texto. La hoja de modelos se identifica como lámina del documento, no como fotograma del guion de 8 planos.
8. Capítulo sin guion: un bloque de importación, no una página vacía. El escaneado sigue pendiente de transcripción.
9. Planificación: tabla técnica del guion de 60 s. La locución larga del plano 7 se señala y no se reescribe.
10. Storyboard: hoja de contactos 16:9, densidades 2 / 3 / 4 / compacta. Ocho planos caben en 1440×900 con el inspector cerrado.
11. Plano ampliado: doble clic o «Abrir plano».
12. Vídeo: misma rejilla. La única toma marcada es un ejemplo sobre el fotograma de referencia.

## Imágenes del prototipo

Salen del documento de producción y de los stills de plastilina ya existentes en local (Lara, Brais, el tercer personaje de la hoja de modelos, entrada, oficina, archivo, biblioteca, mesa). Se redimensionaron en local. No se generó ninguna imagen de pago.

No se usan las láminas antiguas de storyboard (7 planos / 4 planos) como fotogramas del guion técnico actual. Donde un still acompaña un plano, la interfaz lo llama «Referencia». Los planos sin imagen equivalente (taza, carpetas, teléfono, interrogantes) quedan en negro.

## Implementación

El estudio de serie monta este lenguaje sobre el modelo existente.

- `CineSeriesStudio` es la estructura: barra, navegación, resumen, capítulo y menú de acciones.
- `CineUniverseDirection` es el moodboard y los selectores de `updateUniverseVisualDirection`.
- `CineLibraryBoard` mantiene importación, maestra, complementos, versiones, aprobación, bloqueo, duplicado y borrado. La galería permanece visible y la ficha se abre en el inspector.
- `CineChapterScriptPanel` conserva importación, modos, interpretación, documento pendiente, asociaciones y tiempos, y muestra la planificación en tabla.
- El capítulo en storyboard o vídeo sigue siendo el `CineStudio` embebido. Con `cinematicTab` usa `CinematicStoryboard` y `CinematicVideo`, que llaman a generar, aprobar, editar y preparar toma. La producción individual conserva las pestañas anteriores.
- Punto de restauración: etiqueta `cine-ux-restore-4b3a615`.

No hay rutas de pago nuevas. Generar imagen o vídeo sigue el gesto y la confirmación que ya existían. Las pruebas no llaman al proveedor.

## Capturas

Prototipo aprobado: `docs/cine-ux-screenshots/v2/`

Estudio real, con componentes de producción y stills locales, sin llamadas de pago: `docs/cine-ux-screenshots/live/`

1440×900: serie vacía, inicio, dirección, reparto, localizaciones, atrezo, voces, referencias, capítulo sin guion, planificación, storyboard, plano y vídeo.

1920×1080: inicio, reparto, storyboard, plano y vídeo.

La comparación con el prototipo coincide en composición, tipo, color y densidad. El estudio real no tiene el botón «Recorrido» del prototipo. El lienzo autenticado no se ha podido recorrer en esta sesión.

## Auditoría de uso — 25 nov 2026

Corrección sobre el estudio real, no un prototipo nuevo. La Fase 8 no empieza.

El inspector de biblioteca ya no usa una rejilla de dos columnas dentro de los 320 px: la ficha es vertical, la imagen cabe entera, hay «Cerrar» y el tipo interior/exterior está a la vista. Los títulos de tarjeta se cortan a dos líneas. «Importar referencias», «Organizar con IA» y «Guardar universo» sustituyen a los nombres internos. El guion empieza por adjuntar o pegar; después se elige si Cine propone los planos o si se respetan los del documento.

La llamada ya hecha sobre el PDF de la Diputación no se repite. El resultado visible explica personajes, espacios, lo que no entró en las 16 imágenes y que la dirección artística no se propuso.
