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

Una confirmación puede autorizar hasta 4 lotes. Lo ya leído no se reenvía. «Completar análisis del universo» cubre solo lo pendiente. Cada imagen se amplía, se descarga, se sustituye o se edita con Image Creation. No hay un recorte propio: si no está en Image Creation, el botón no aparece. Un guion fotografiado sigue pidiéndose pegar; la transcripción automática queda propuesta y sin llamada.

## Refinamiento de maquetación — 25 nov 2026

El inspector deja de forzar una caja 3:4: la imagen usa su proporción, con 240 px de alto máximo. Las acciones son Ver, Editar, Cambiar, Bajar y Más; el texto largo ya no se parte en tres líneas. Abrir el inspector no convierte las localizaciones en una sola columna. Las tarjetas de capítulo tienen un ancho máximo de 240 px, así que una serie de un capítulo no muestra un bloque vacío a pantalla completa. Los plurales del resumen salen en singular cuando hay uno.

Cada biblioteca tiene un solo botón principal. Importar imágenes, importar documento, crear con IA y crear a mano viven en ese menú. Cancelar el selector de archivos no crea una ficha.

Las referencias de composición ya no ofrecen cuerpo entero, rostro ni vestuario. El atrezo ofrece vista general, detalle, perspectiva, material y referencia contextual. Una foto apaisada importada como objeto se marca como referencia contextual. Una hoja ancha con varios personajes nuevos en la misma página avisa de que no debe ser la imagen principal.

La dirección muestra descripción, estética, formato, iluminación y color antes del moodboard. Cámara y modo quedan en configuración avanzada. Si el texto aceptado describe plastilina o animación y los presets siguen siendo Naturalista y Film Emulation, pasan a animación y un acabado mate, y el prompt de generación no envía la instrucción realista.

El guion no enseña la interpretación ni Preparar planos hasta que hay texto o un documento. Doble clic amplía la imagen. Escape cierra el visor y, si no hay visor, el inspector.

Pendiente, sin controles ficticios: selección múltiple con aprobación conjunta, centro de pendientes como vista propia, indicador de guardado, portada editable, menú en cada tarjeta de capítulo sin abrirlo, atajos de flechas dentro del visor y recorte local de un objeto dentro de una escena. La Fase 8 no empieza. El lienzo autenticado no se ha recorrido en esta pasada.

## Lectura de guiones — 25 nov 2026

El PDF real no fallaba por falta de texto. El extractor anterior buscaba cadenas `(texto) Tj` en el archivo en crudo. En un PDF comprimido eso devuelve restos y pies de página, y `0–6 s` se leía como 0 segundos. La cabecera mostraba 5 segundos porque es la duración de relleno del motor cuando el plano no tiene una duración válida. Con esa lectura se podía marcar el guion como analizado.

Ahora el PDF se lee con la capa de texto y la posición de cada fragmento. Se descartan los pies de página. Una tabla de planos se reconstruye por columnas. Un rango `0–6 s` dura 6 segundos. Si no hay planos utilizables, no se crea una escena y no se abre la generación.

Un documento con varios capítulos y propuestas alternativas se enseña antes de crear nada. Nadie elige una alternativa por el usuario. La prueba con `Documento_de_produccion_Capitulos_1-3.pdf` obtiene 3 capítulos y 7 propuestas. Primer día de Brais, La máquina de cartas y Lo que guarda el archivo suman 22 planos y 180 segundos. Las duraciones de Brais son 6, 6, 6, 12, 10, 8, 5 y 7. Xosé no entra en ese capítulo. El storyboard esquemático queda asociado por página y no se convierte en fotograma.

Sigue pendiente: recortar cada viñeta del storyboard, resolver los recursos que faltan desde el capítulo, la transcripción de un guion fotografiado y el centro de pendientes. No hay llamada de pago en esta lectura.
