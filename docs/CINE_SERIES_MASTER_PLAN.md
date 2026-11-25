# Cine Series Studio — plan maestro

Estado: **aprobado con las decisiones del 24 nov 2026**. Fases 1 a 7 y la fase 6B implementadas en la rama `cine-series-phase-1`. La integración 6B–7 está aprobada de forma provisional. La validación de producción del 25 nov 2026 no cierra el recorrido real: el lienzo sigue exigiendo sesión y el guion técnico original no se interpreta. La exportación de storyboard de la fase 11 queda hecha dentro de la fase 7. Fases 8, 9, 10 y 12 sin empezar. La fase extraordinaria CINE UX REDESIGN está implementada sobre el nodo real y espera la prueba personal.
La Fase 2 añade la elección al crear un nodo, la conversión a serie y la navegación Universo / Capítulos. No añade llamadas de pago. Un proyecto antiguo sigue abriéndose como producción individual.

Cine deja de orbitar un único guion y pasa a poder alojar un universo audiovisual permanente del que salen muchos capítulos. La producción individual que existe hoy se conserva tal cual.

No es otro generador de vídeo. Es un estudio de producción: identidad aprobada primero, planificación después, fotogramas estáticos antes que movimiento, y el montaje fuera de Cine.

---

## 1. Cómo usar este documento

Cada fase posterior se implementa solo cuando se autorice, y solo esa fase. Las fases 1 a 7 y la fase 6B están hechas, y su integración también. La Fase 8 (dirección de movimiento) y la Fase 9 (generar el vídeo con Veo) están en el estudio real. La Fase 10 no empieza sola. El rediseño visual ya está en el estudio de serie.

Las decisiones de producto están cerradas en la sección 12.

Política de APIs de pago (`.cursor/rules/no-paid-api-calls-without-warning.mdc`, `src/lib/paid-api-policy.ts`): ninguna fase añade rutas de pago, lotes, reintentos ni auto-triggers sin decirlo en la fase y sin gesto explícito del usuario más confirmación de wallet.

---

## 2. Qué es Cine hoy

Cine es el studio de preproducción del lienzo. Tipo de nodo `cine`. Chrome `cinematic`. Acento `#de323f`. Atajo `c`.

Convierte un guion en dirección, reparto, fondos, escenas, fotogramas, plan de vídeo y una `media_list`.

### Piezas

| Pieza | Responsabilidad |
|---|---|
| `src/app/spaces/cine/CineNode.tsx` | Nodo en el lienzo, preview, dock, companion de Image Creation |
| `src/app/spaces/CineStudio.tsx` | Studio a pantalla completa, seis pestañas |
| `src/app/spaces/cine-types.ts` | Modelo y `normalizeCineData` |
| `src/app/spaces/cine-engine.ts` | Parser local, prompts, análisis, continuidad, `media_list`, plan de vídeo |
| `src/app/spaces/cine/cine-brandkit.ts` | BrandKit → bloque de análisis y estilo |
| `src/app/spaces/cine/cine-studio-workflow.ts` | Pestañas bloqueadas hasta guion y análisis |
| `src/app/spaces/cine/CineStudioChrome.tsx` | Flush Chrome del studio |
| `src/app/spaces/cine/cine-nano-open-pending.ts` | Ida y vuelta con Image Creation |
| `src/app/spaces/CineCameraMotionIcon.tsx` | Selector de movimiento de cámara |
| `src/app/api/spaces/cine/analyze/route.ts` | Análisis de guion, GPT-4o, una llamada de pago |
| `src/app/spaces/media-list-output.ts` | Contrato `media_list` |
| `src/app/spaces/media-list-consumers.ts` | Lectura por Export Multimedia y Video Editor |

Registro: `nodeRegistry.ts` (`prompt`, `text`, `brain` → `media_list`). Montaje: `spaces-react-flow-config.tsx`.

### Modelo actual

Un nodo = un guion = una dirección = un reparto = unos fondos = una lista plana de escenas.

`CineNodeData` guarda `manualScript`, `sourceScript`, `mode`, `status`, `visualDirection`, `characters[]`, `backgrounds[]`, `scenes[]`, `continuity`, `mediaListOutputConfig`.

Cada escena tiene un plano (`shot`), `framesMode` `single` | `start_end`, y como mucho tres fotogramas: único, inicio, final. El plan de vídeo vive en `scene.video`.

La identidad visual de un recurso es una cadena de un solo sitio: generado → editado → aprobado, más S3. No hay historial de versiones. `isLocked` existe en personaje y fondo, pero solo entra en el prompt como texto; no impide regenerar ni fija qué imagen manda.

### Pipeline actual

1. Dirección visual (modo de pieza, ratio, estilo, grading, luz, notas, BrandKit on/off).
2. Guion manual o cableado (Prompt, Text, Notes, Writer, Guionista).
3. Análisis: IA (`/api/spaces/cine/analyze`) o parser local. Si la IA falla, el studio usa el parser local y lo dice. Eso no es una segunda llamada de pago.
4. Reparto y fondos, con hoja de continuidad opcional.
5. Storyboard: prompts, generación 2K (`/api/gemini/generate-stream`, modelo `flash31`), edición en Image Creation, aprobar fotograma.
6. Vídeo por escena (`/api/gemini/video`, Veo 3.1, 1080p, sin audio).
7. Salida `media_list` hacia Export Multimedia y Video Editor.

El análisis IA **siempre crea** personajes y fondos nuevos. No conoce una biblioteca previa. Fuerza `framesMode: "single"`. El enriquecimiento narrativo de fondos (`enrichBackgroundsAndScenes`) puede inventar localizaciones a partir del texto.

### Integraciones que hay que conservar

- Guionista / Writer / Notes / Prompt → texto de guion por handle.
- BrandKit por handle `brain` (`useCineBrandKitRuntime`). El guion y la dirección explícita ganan si hay conflicto. El logo solo entra en modos comerciales o si la escena lo pide.
- Image Creation companion (`companionFor: "cine-node"`), eventos `foldder-open-nano-studio-from-cine` y `foldder-open-cine-studio`.
- Gemini imagen 2K y Veo, con preflight de wallet (`installAiFetchOverlay` → `runWalletFetchPreflight`).
- `media_list` leída por `readMediaListFromNode`. Video Editor ordena por `sceneOrder` y, si una escena ya tiene vídeo, no mete también sus fotogramas.
- Inventario de proyecto (`project-media-inventory.ts`) recoge frames de Cine.

### Límites reales del proveedor (no negociables en el plan)

- Imagen: el ratio `2.39:1` se normaliza a `21:9` (`normalizeGeminiImageAspectRatio`). Máximo 4 referencias por generación en el cliente de Cine.
- Vídeo: Cine pide 1080p. La ruta Veo **obliga a 8 s** en 1080p y 4K. En 720p admite 4 / 6 / 8. El aspecto de vídeo solo distingue `9:16` y el resto cae a `16:9` (`1:1` que Cine envía hoy no sobrevive en la ruta).
- Veo no combina `referenceImages` con first/last frame. Cine ya deja las referencias extra a 0 cuando hay fotograma (`CINE_GEMINI_VIDEO_EXTRA_REFERENCE_IMAGES = 0`).
- Cine pide `audio: false`. La ruta ignora audio aunque se pidiera. La voz no se genera dentro de Cine.
- No hay importación de PDF, DOCX ni imagen de guion en Cine. PDF Scan del producto extrae layout para Designer, no un guion técnico.
- No hay atrezo, voces, música, ambientes, cabecera ni cierre como entidades.
- No hay capítulos. El estado de producción es del nodo entero.
- Una generación de imagen o de vídeo a la vez. No hay lote.

---

## 3. Qué se reutiliza tal cual

Estas piezas no se reescriben. Como mucho reciben un ámbito (capítulo o universo) en fases posteriores.

- Shell del nodo: `StudioCanvasNodeShell`, handles, dock, preview, aspect lock, resizer, presign S3.
- Apertura de studio y portal (`useStudioNodeController`, `StudioNodePortal`).
- Flush Chrome y componentes de `CineStudioChrome.tsx`.
- Dirección visual y `buildCineVisualDirectionPrompt`. En serie, la dirección del universo es la misma estructura `CineVisualDirection`.
- Hojas de continuidad de reparto y localizaciones, prompts y negativos incluidos.
- Builders de prompt de personaje, fondo, fotograma y vídeo.
- Selectores de plano y de movimiento de cámara.
- `getEffective*` (aprobado > editado > generado). Siguen siendo la lectura de “qué asset manda”.
- Ida y vuelta con Image Creation, incluida la sesión con `kind`, `returnTab` y metadata.
- BrandKit: `mergeCineBrandStylePrompt`, `shouldIncludeCineBrandLogo`, `appendCineBrandStyleImages`.
- Wallet preflight, reserva, captura y liberación. Sin reintento automático.
- Parser local como vía gratuita cuando el usuario la elige o cuando la IA no responde.
- Contrato `media_list` y el consumidor del Video Editor. Serie añade campos; no cambia el `kind`.
- Producción individual: las seis pestañas y el flujo actual siguen siendo el modo por defecto.

---

## 4. Qué tiene que evolucionar

| Hoy | Hacia dónde | Por qué |
|---|---|---|
| Un guion y una lista de escenas en la raíz del nodo | Esas mismas estructuras viven dentro de un capítulo cuando el modo es serie | El universo no puede resetearse al analizar el capítulo 12 |
| `characters[]` y `backgrounds[]` del nodo | Biblioteca del universo, referenciada por id desde cada capítulo | Reutilizar sin regenerar |
| Análisis que siempre crea entidades | Resolución contra la biblioteca: coincidencia, duda, o “no existe” | “No generar sin autorización” |
| `framesMode` solo único o inicio+fin | La IA propone fotogramas de control; el usuario los acepta | La acción larga no cabe en dos fotos, pero Veo solo come inicio y fin |
| `isLocked` cosmético | Bloqueo que impide regenerar la identidad maestra y fija las refs | Continuidad de 100 capítulos |
| Un asset efectivo, sin historial | Versiones append-only; la maestra aprobada no se pisa sola | “Una imagen nueva no sustituye la identidad” |
| Estado global del nodo | Estado por capítulo, más un estado de universo (biblioteca lista o no) | Capítulos en paralelo, en distinto punto |
| `media_list` plana | Misma lista, con `chapterId` / `chapterOrder` y grupos por capítulo | El editor monta en orden de capítulo |
| Pestañas lineales Dirección → … → Salida | En serie: universo (se configura una vez) y capítulo (el flujo de 5 pasos) | El storyboard es el centro de cada capítulo, no una pestaña más del nodo |
| Prompt de análisis único | Dos contratos: literario (la IA planifica) y técnico (la IA obedece el desglose) | Un guion de rodaje no se puede “reinterpretar” |
| Una generación cada vez | Lote explícito, secuencial, con techo de coste confirmado y parada en el primer fallo | 100 vídeos no se disparan en un `useEffect` |
| Duración de escena mandada al modelo y luego aplastada a 8 s | La duración editorial se queda en el plano. La generación se adapta aparte | No reescribir el guion para caber en Veo |

`normalizeCineData` es el único sitio por el que pasa todo proyecto guardado. Cualquier campo nuevo entra ahí con default. Un proyecto viejo sin el campo nuevo debe abrir igual que hoy.

---

## 5. Funcionalidades nuevas imprescindibles

Imprescindible significa: sin esto no se cumple el objetivo de serie. Lo demás queda fuera de este plan.

1. **Modo de producción** `single` | `series` en el nodo. Default `single`. Cambiar a serie es un gesto explícito, reversible solo si no hay capítulos (decisión 12.1).
2. **Universo**: dirección artística (la `visualDirection` actual), personajes, localizaciones, atrezo, voces, identidad gráfica, referencias de luz / foto / animación.
3. **Ficha de recurso**: varias imágenes de referencia, descripción, versiones, estado (borrador / generado / aprobado / bloqueado). Alta por IA o por archivo del usuario.
4. **Capítulo**: título, guion, duración objetivo, tipo de guion (literario | técnico), escenas, storyboard, vídeos, locuciones planificadas, notas de posproducción, estado, versiones aprobadas. N capítulos, sin tope de producto artificial en 20.
5. **Ingesta de guion**: texto (ya), PDF, DOCX, imagen. El resultado de la ingesta es texto (y, si el documento ya trae desglose, estructura). No es un layout de Designer.
6. **Resolución de entidades**: cada mención se une a un id del universo, queda en duda, o queda como “sin recurso”. Crear el recurso nuevo exige confirmación. Lista de no resueltos visible antes de generar una sola imagen.
7. **Storyboard automático** desde el guion del capítulo, usando solo refs aprobadas (y bloqueadas si existen).
8. **Selección de referencias por plano**: un subconjunto pequeño y justificado (personajes en plano, localización del plano, atrezo citado, hoja de continuidad si está activa). Nunca “todas las imágenes del universo”.
9. **Fotogramas de control**: además de inicio y fin, puntos intermedios cuando la acción cambia de posición, luz o encuadre. La IA los propone; el usuario puede quitar o añadir. El vídeo sigue generándose de tramo en tramo (inicio→control, control→fin) porque el modelo no acepta N fotogramas en una sola llamada.
10. **Corrección por lenguaje natural** de un fotograma: reutiliza el camino de edición ya existente (prompt + Image Creation o regeneración 2K), con la imagen actual como fuente. No es un chat nuevo.
11. **Exportación del storyboard** para aprobación externa: secuencia de imágenes + pie de plano (nº, duración, acción, cámara). PDF o ZIP. Sin llamada de generación.
12. **Generación de vídeo por plano, por selección, por capítulo y por lote de capítulos**, secuencial, con confirmación de wallet del lote entero y parada en el primer error.
13. **Duración editorial intacta.** Si el plano dura 20 s y el modelo entrega clips de 8 s, el plan guarda N segmentos con la duración real de cada uno. No se reescribe `durationSeconds` del plano.
14. **Voces del universo** (identidad: nombre, descripción, muestra o nota). Por capítulo, un plan de locución por bloque (texto, voz asignada, duración estimada, si cabe en el plano). Cine no sintetiza la voz en este plan (decisión 12.4).
15. **Paquete de posproducción por capítulo**: rótulos, logos, música, ambientes, cabecera, cierre, como indicaciones y, cuando existan, como ítems `media_list` separados. No se queman en el fotograma ni en el vídeo (esto ya es regla de Cine y se mantiene).
16. **Salida cronológica**: `media_list` ordenada por capítulo y, dentro, por plano. Video Editor no se modifica en su montaje más allá de respetar el orden nuevo.

---

## 6. Qué no se construye dentro de Cine

Para no duplicar nodos que ya existen:

- Montaje, mezcla, subtítulos y render final: Video Editor.
- Diseño de piezas gráficas complejas, cartelería, cabecera animada como composición: Designer. Cine solo guarda la referencia aprobada y la marca como overlay.
- Redacción del guion: Guionista y Writer. Cine importa el resultado.
- Identidad de marca viva (voz de marca, paleta, logo maestro): BrandKit. El universo de serie **puede citar** BrandKit; no lo copia ni lo sustituye.
- DAW, biblioteca musical con licencia, síntesis de voz, foley grabado: fuera. Cine planifica y ordena; no produce la pista.
- Un segundo generador de vídeo al margen de `/api/gemini/video`.
- Reconstrucción del nodo, del chrome, ni de `media_list`.

---

## 7. Modelo de datos propuesto

Aditivo. `normalizeCineData` rellena lo que falte. Un JSON viejo sigue siendo un Cine individual.

```text
CineNodeData
  productionMode: "single" | "series"     // ausente => "single"
  // En "single", characters, backgrounds, scenes, manualScript,
  // visualDirection, continuity y status significan lo de hoy.
  universe?: CineUniverse                 // solo se escribe al pasar a serie
  chapters?: CineChapter[]                // solo en serie
  activeChapterId?: string

CineUniverse
  visualDirection: CineVisualDirection    // misma forma que hoy
  characters: CineLibraryCharacter[]      // extiende CineCharacter
  locations: CineLibraryLocation[]        // extiende CineBackground
  props: CineLibraryProp[]
  voices: CineLibraryVoice[]
  graphicIdentity?: { logoAssetId?, lowerThirdNotes?, titleCardNotes? }
  lookRefs: CineLibraryLookRef[]          // luz, foto, animación
  continuity: CineContinuitySettings      // hojas, ya existentes

CineLibraryAsset (base de personaje, localización, atrezo, look)
  id, name, description, visualPrompt, negativePrompt
  references: { id, assetId, s3Key, role, note }[]   // varias
  versions: { id, assetId, s3Key, source: "generate"|"edit"|"import", createdAt }[]
  // La cadena actual generated/edited/approved se conserva
  // como espejo del asset efectivo, para no romper getEffective*.
  status: "draft" | "generated" | "approved" | "locked"
  isLocked: boolean

CineChapter
  id, order, title
  script: { text, sourceName?, sourceKind: "text"|"pdf"|"docx"|"image"|"connected" }
  scriptMode: "literary" | "technical"
  targetDurationSeconds?: number
  status: mismos estados de producción que hoy tiene la escena, a nivel capítulo
  scenes: CineScene[]                     // misma escena, con campos extra
  voiceTracks: { id, voiceId?, text, sceneId?, startHint?, durationSeconds? }[]
  postNotes: { id, kind, text, sceneId? }[]
  unresolvedMentions: { kind, name, sceneIds[] }[]

CineScene (campos nuevos, opcionales)
  propIds?: string[]
  voiceId?: string
  frames.controls?: CineFrame[]           // puntos intermedios, ordenados
  videoSegments?: CineVideoPlan[]         // un tramo por pareja de fotogramas
```

Reglas de lectura:

- Modo `single`: se ignoran `universe` y `chapters`. Cero migración silenciosa al abrir.
- Pasar a serie copia dirección, personajes y fondos actuales al universo, y el guion + escenas actuales al capítulo 1. Es una acción con confirmación, no un efecto al cargar.
- `buildCineMediaListOutput` sigue leyendo la producción de la raíz (personajes, fondos, escenas del nodo). Así los proyectos actuales no cambian de lista. El alcance de serie (`active_chapter` por defecto, `selected_chapters`, `series`) ya se puede guardar, y se aplicará cuando los capítulos pasen a ser la fuente de la lista. En ese momento cada ítem llevará `chapterId`, `chapterOrder` y `chapterTitle`, y los ids de serie incluirán el capítulo para no chocar con los ids actuales (`cine_frame_${sceneId}_${role}`, `cine_video_${sceneId}`).
- La identidad maestra de un personaje es el asset **aprobado y, si existe, bloqueado**. Aplicar el resultado de una generación de fotograma sigue escribiendo en la escena, nunca en la ficha del universo, salvo que el usuario esté generando explícitamente “en la ficha”.

`CineImageStudioSession.kind` suma, cuando haga falta, `prop` y `look_ref`. Los kinds actuales no cambian.

---

## 8. Riesgos de compatibilidad

| Riesgo | Qué lo protege |
|---|---|
| Proyectos guardados sin `productionMode` | Default `single` en `normalizeCineData`. Tests de fixture con un nodo real antiguo |
| `value` / `media_list` ya cableados a un editor | En `single`, el builder actual no cambia de forma. En serie, solo añade metadata |
| Companion Image Creation buscando `characterId` / `sceneId` | Sesiones viejas siguen aplicando por los mismos ids |
| `applyCineImageStudioResult` desconoce kinds nuevos | Kinds desconocidos hacen `return data`, como hoy el fallback |
| Hojas de continuidad y flags `useCharacterSheetForFrames` | Siguen en `continuity`; en serie cuelgan del universo |
| Análisis IA pisa personajes al re-analizar | En serie el análisis escribe en el capítulo y en `unresolvedMentions`, no reemplaza la biblioteca. En `single` el reemplazo actual se mantiene |
| Veo aplasta duración y aspecto | El plano guarda la duración editorial. El segmento guarda la duración generada. Aviso visible si difieren |
| Lote que reintenta solo | Prohibido. Un fallo para el lote, muestra el plano, el usuario pulsa Reintentar (otra reserva) |
| Ingesta PDF que dispara visión de pago al soltar archivo | La extracción de texto de PDF con capa de texto es local. OCR o visión de una imagen de guion es pago y pide confirmación |
| BrandKit + universo diciendo cosas distintas | Misma regla de hoy: guion y dirección explícita ganan. BrandKit condiciona |
| Tests de `cine-engine.test.ts`, `media-list-consumers`, inventario | La fase de modelo los extiende antes de tocar UI |
| Tamaño del nodo en el documento del proyecto | Universo con decenas de refs. Guardar ids y S3 keys, no binarios. Límite de refs por ficha (decisión 12.6) |

No hay migración masiva de base de datos. El nodo es JSON dentro del space, como ahora.

---

## 9. Organización de Cine Studio

### Al crear el nodo

Un nodo nuevo pregunta, antes de entrar al studio, si la producción es **individual** o **en serie**. No hace falta crear una individual para convertirla después. Los proyectos ya guardados no ven esa pregunta: abren como hasta ahora.

En una individual existente, Dirección conserva la acción secundaria **“Convertir en serie”**. Explica que el reparto y los fondos pasan a la biblioteca y que este guion será el capítulo 1.

### Modo individual

Igual que hoy: Dirección, Guion, Reparto, Fondos, Storyboard, Salida. Misma barra de workflow. Ningún rail de capítulos.

### Modo serie

Dos zonas, no doce pestañas.

**Universo** (se configura una vez, se reabre para aprobar o bloquear):

- Dirección — el panel actual.
- Biblioteca — una sola superficie con filtro: Personajes, Localizaciones, Atrezo, Voces, Look. Misma card de asset que hoy (imagen grande, estado, generar, editar, aprobar, bloquear). Voces no tienen “generar imagen”; tienen nombre, descripción y muestra importada.
- Hojas de continuidad — las de hoy, colgando de Personajes y Localizaciones, no una sección nueva.

**Capítulo** (el trabajo diario):

Cabecera: capítulo activo, estado, duración, tipo de guion. Lista de capítulos en un rail estrecho (añadir, reordenar, importar uno o varios).

Dentro del capítulo, seis pasos y nada más. El paso en el que estás ocupa la pantalla. Los otros son una tira, no un segundo sistema de tabs paralelo al universo.

1. **Guion** — adjuntar o pegar. Selector literario / técnico. Lista de menciones: resueltas, dudosas, sin recurso. Confirmar altas antes de seguir.
2. **Storyboard** — centro. Rejilla de planos con fotogramas. La dirección de cámara, el override y los detalles viven donde ya viven (debajo de la imagen, en detalles). Aquí aparecen los fotogramas de control propuestos.
3. **Aprobación** — tres estados distintos, visibles por separado: planificación, fotogramas y vídeo. La rejilla de fotogramas se filtra a “pendiente”. Corregir en lenguaje natural, regenerar, editar en Image Creation, aprobar, bloquear. En un fotograma aprobado: **“Guardar como referencia reutilizable”** (entra en la biblioteca sin pisar la maestra). Exportar storyboard en PDF compacto, PDF de un plano por página, o ZIP.
4. **Animatic** — reproduce los fotogramas en orden, con la duración editorial de cada plano. Si hay locuciones importadas, suenan en su sitio. Sirve para juzgar ritmo antes de gastar créditos en vídeo. No es un timeline: no se corta, no se mezcla, no se renderiza.
5. **Vídeo** — la salida actual, más selección, capítulo y lote. La duración editorial queda a un lado; la del clip generado, al otro. Se puede parar la cola y reanudarla. Lo ya aprobado no se regenera al reanudar.
6. **Entrega** — por defecto sale el capítulo activo. Se puede cambiar a capítulos seleccionados o a la serie completa, y filtrar aprobados, storyboard, vídeos o paquete completo. Las locuciones importadas viajan con su posición temporal. El cable a Video Editor sigue siendo el de hoy; el studio no abre el editor.

El usuario que ya aprobó el universo no vuelve a ver fichas de personaje para hacer el capítulo 14. Las ve solo si una mención no resuelve.

Complejidad que no se muestra hasta que hace falta: segmentos de vídeo, ids, negative prompts, metadata de `media_list`, hojas técnicas del prompt. Siguen en “Ver prompt” / “Ver detalles”, como ahora.

### Lienzo

El nodo sigue siendo uno. En serie, el dock enseña: “Serie · N capítulos · M aprobados”, y la preview sigue siendo el último fotograma efectivo del capítulo activo. No se crea un nodo por capítulo.

---

## 10. Fases

Cada fase es entregable, verificable y no deja el modo individual peor de lo que está. Ninguna fase a partir de la 2 empieza sin autorización expresa.

Los requisitos añadidos el 24 nov 2026 están repartidos así:

| Requisito | Fase |
|---|---|
| Elegir individual o serie al crear el nodo, y poder convertir una individual | 2 |
| Importar un documento de universo, clasificarlo y aprobarlo antes de incorporarlo | 6 |
| Estado inicial y final del plano, y continuidad con el plano anterior | 7 |
| Fotogramas de otros planos o capítulos como referencia, y “Guardar como referencia reutilizable” | 3 (guardar) y 7 (usar en el plano) |
| Historial de versiones, recuperar una versión, pins por capítulo | 1 (datos) y 3 (uso en fichas y fotogramas) |
| Aprobación distinta de planificación, fotogramas y vídeo | 4 |
| Regenerar un plano no toca el resto ni el universo | 4, y se mantiene en 9 |
| Animatic con duración editorial y locución importada | 8 |
| Importar audio, asociar voz y locución, duración real, enviar al editor | 10 |
| Síntesis de voz | fuera de estas fases; la ficha de voz queda preparada para engancharla después |
| Salida por capítulo activo, selección o serie, con filtros | 12 |
| Duración editorial separada del clip, segmentos, vídeo desde un solo fotograma | 9 |
| PDF compacto, PDF detallado y ZIP del storyboard | 11 |
| Parar y reanudar un lote sin regenerar lo aprobado | 9 |
| Caso Lara, Brais y Xosé | prueba de aceptación, sección 11. No gasta créditos sin autorización |

### Fase 0 — Este documento

Cerrado. El archivo vive en `docs/CINE_SERIES_MASTER_PLAN.md`.

### Fase 1 — Modelo y compatibilidad, sin UI nueva

**Hecha** en `cine-series-phase-1`. Detalle en la sección 14.

Tipos, `normalizeCineData`, `readCineProductionMode`, `readActiveCineChapter`. Sin pestañas nuevas y sin fetch.

### Fase 2 — Crear en individual o en serie, y cáscara de navegación

**Hecha** en `cine-series-phase-1`. Detalle en la sección 15.

Al soltar un nodo Cine nuevo, el usuario elige producción individual o serie. La elección escribe `productionMode` y, si es serie, un universo vacío y cero capítulos. Convertir una individual existente copia dirección, reparto y fondos al universo y el guion con sus escenas al capítulo 1, con confirmación. Cancelar no escribe. Un proyecto antiguo no muestra el selector.

Navegación Universo / Capítulo solo si `productionMode` es `series`. El modo individual se ve como hoy.

Sin llamadas de pago.

### Fase 3 — Biblioteca, versiones y referencias reutilizables

**Hecha** en `cine-series-phase-1`. Detalle en la sección 16.

La biblioteca vive en el universo: personajes, localizaciones, atrezo, voces y referencias. Cada ficha visual distingue imagen maestra, referencias complementarias y versiones. Importar archivos no llama a ningún modelo. Generar reutiliza Image Creation y el resultado no sustituye la maestra.

### Fase 4 — Capítulos con el pipeline actual

**Hecha** en `cine-series-phase-1`. Detalle en la sección 17.

CRUD de capítulos. Analizar un capítulo (IA o parser local, las rutas de hoy) escribe escenas solo en ese capítulo. Storyboard, aprobar y vídeo operan sobre `chapter.scenes`.

Tres aprobaciones independientes: planificación, fotogramas, vídeo. Regenerar el plano 4 no modifica otros planos ni fichas del universo.

En individual, analizar sigue reemplazando las escenas del nodo.

### Fase 5 — Guion literario y guion técnico

**Hecha** en `cine-series-phase-1`. Detalle en la sección 18.

Texto, PDF con capa de texto y DOCX sin modelo. Una imagen de guion no dispara visión al importarse. El técnico conserva número de planos, orden, duración, encuadre, movimiento, acción, diálogo y notas. Si no puede leer un campo, lo marca incompleto. El literario planifica como hoy.

Las menciones se resuelven contra la biblioteca: resuelta, dudosa o ausente. Crear el recurso ausente es un botón, no un efecto del análisis. La modalidad mixta está en el modelo y su interpretación queda para más adelante.

### Fase 6 — Importación inteligente del universo

Implementada en local, sin créditos. Desde el resumen y la biblioteca, «Importar universo» lee PDF, DOCX e imágenes. Separa las imágenes del archivo, propone personajes, localizaciones y referencias, y no incorpora nada hasta que el usuario aprueba. Un storyboard antiguo entra como referencia de composición, no como capítulo. Una identidad bloqueada no se sustituye. Una vista nueva de un personaje existente se añade como referencia y no sustituye la imagen maestra. La dirección escrita no se reemplaza.

Esa lectura es la modalidad básica. No llama a un modelo. La interpretación visual de las imágenes es la fase 6B.

### Fase 7 — Continuidad de plano a plano

Implementada en local. Antes de generar, Cine lee el capítulo entero y propone, sin modelo y sin créditos, los fotogramas de cada plano, la continuidad con el anterior y como máximo cuatro referencias. Un primer plano prioriza el rostro; un plano entero, el cuerpo y el vestuario. Un personaje indispensable no se omite en silencio. El estado del plano anterior entra en el prompt solo cuando la continuidad es directa. Una duda del guion se muestra y no se resuelve inventando una acción.

«Generar storyboard» enseña el número de planos, los fotogramas, las referencias que faltan y el coste estimado. Cada imagen sigue confirmando créditos por la ruta que ya existía. Si una falla, la cola se detiene y no se reintenta. No regenera un fotograma aprobado. Una corrección de un fotograma aprobado se guarda como versión. Si cambia un fotograma, solo se marcan desactualizados los que dependen de él.

La exportación (PDF compacto, PDF de un plano por página y ZIP) sale del navegador y no gasta créditos. No hay animatic, ni segmentos de vídeo, ni análisis visual de pago de los fotogramas, ni aprobación automática.

### Fase 8 — Dirección de movimiento

Implementada. Dentro de la dirección de cada plano hay un secuenciador proporcional a la duración editorial. Preparar movimiento lee el guion localmente, parte la acción en momentos y no inventa hechos nuevos. Si el texto trae tiempos `00:00–00:04`, se respetan. Confirmar guarda esa dirección. Si cambian la duración o los fotogramas, queda desactualizada y no se pisa una dirección ya confirmada.

La previsualización recorre los momentos. No es un montaje: no hay pistas, cortes ni posproducción. Un plano de más de 8 s queda anotado en segmentos para la Fase 9; el plano sigue siendo uno. El proveedor solo puede interpretar esos tiempos en el prompt, y la interfaz lo dice. No se genera vídeo ni se gastan créditos. El montaje sigue en Video Editor.

### Fase 9 — Vídeo fiel al plan, y lotes que se pueden parar

Implementada sobre Gemini Veo 3.1, que es el proveedor que el motor de Cine ya llamaba. 720p admite 4, 6 y 8 s. 1080p y 4K solo admiten 8 s. La duración editorial no se reescribe. Si un plano de 5 s no cabe en una duración admitida, el archivo sale a 6 s y el punto de salida queda en 5 s, sin recortar ni acelerar el archivo. Un plano de 12 s a 720p sale en dos segmentos cuya suma coincide con 12 s. Un plano de 10 s sale en 6 s + 4 s.

Veo no combina referencias extra con el fotograma inicial, no acepta los fotogramas intermedios como control, no prolonga un vídeo y no genera audio en esta ruta. El minutado se escribe en el prompt y la pantalla lo dice. Seedance sigue en el nodo de vídeo del lienzo; Cine no lo usa.

La galería muestra las tomas del capítulo. Generar un lote de más de un vídeo pide una sola confirmación de wallet por el máximo estimado. Cada vídeo se reserva al empezar en el servidor. Si uno falla, el lote se detiene y no se reintenta. Una toma aprobada no se regenera. Cerrar el estudio no continúa la cola: lo que aún no se ha enviado no se envía, y un resultado que llegue después no se escribe en otro plano.

No se ha lanzado ninguna generación de pago en las pruebas. La `media_list` existente no se ha rehecho; el inventario del capítulo queda preparado en la ficha de la toma. El montaje sigue en Video Editor.

### Fase 10 — Audio importado y entrega de locuciones

Sin síntesis. Se importa audio, se asocia una voz a un personaje y una locución a un plano o al capítulo, se lee la duración real del archivo y el animatic la usa. La `media_list` lleva el audio con su offset. La ficha de voz deja un sitio claro para una fase posterior de síntesis, que no forma parte de este plan y exigirá su propia decisión de API de pago.

### Fase 11 — Exportar el storyboard

Hecha junto con la fase 7, porque esa autorización la pedía. Tres salidas en cliente, sin API: PDF compacto (varios planos por página), PDF detallado (un plano por página, con dirección, texto original del guion, locución y minutado) y ZIP de imágenes.

### Fase 12 — Alcance de la media_list

La salida de una serie es el capítulo activo, salvo que el usuario elija capítulos seleccionados o la serie completa. Filtros: aprobados, storyboard, vídeos, paquete completo. Un nodo individual produce la misma lista que antes de la serie. Video Editor y Export Multimedia siguen consumiendo `kind: "media_list"`.

---

## 11. Pruebas que cruzan fases

Además de los criterios de cada fase:

- Fixture de nodo Cine anterior al cambio, abierto en UI: mismas pestañas, mismos counts, generar sigue pidiendo wallet.
- `normalizeCineData` idempotente.
- Ningún `useEffect` nuevo dispara `/api/spaces/cine/analyze`, `/api/gemini/generate-stream` ni `/api/gemini/video`.
- Buscar en el diff de cada fase: un solo `fetch` de pago por gesto, sin `catch` que vuelva a llamar.
- Video Editor y Export Multimedia con un nodo single no cambian de resultado (test de `media-list-consumers` y del builder).
- Companion Nano: editar un personaje de la biblioteca vuelve a la ficha; editar un fotograma vuelve al storyboard del capítulo.

Verificación de UI (cuando la fase toque studio): recorrer el flujo en el navegador, modo single y modo serie, incluido el estado vacío y el capítulo sin análisis. No basta una captura.

### Caso de aceptación: serie de plastilina

No se ejecuta en la Fase 1. Cuando el flujo de serie esté usable, se prueba a mano, y **no se gastan créditos sin autorización explícita**.

- Tres personajes recurrentes: Lara, Brais y Xosé. Una biblioteca de localizaciones. Atrezo que se repite.
- Guiones técnicos importados desde documentos.
- Capítulos de unos 60 segundos.
- El primero tiene exactamente ocho planos, de 6, 6, 6, 12, 10, 8, 5 y 7 segundos.
- Locución original en gallego, importada, no sintetizada.
- Storyboard estático, aprobación de cada imagen, vídeos solo desde esas imágenes.
- Un segundo capítulo reutiliza los mismos personajes y localizaciones sin regenerar sus identidades.
- Cada capítulo se entrega por separado a Video Editor.

Si en algún paso hiciera falta una llamada de pago, se para y se pide permiso.

---

## 12. Decisiones

Aprobadas el 24 nov 2026, con estas modificaciones ya incorporadas al plan:

1. **Crear en serie directamente**, además de convertir una individual. Los proyectos antiguos no cambian de experiencia.
2. **Sin tope de capítulos.** Tope blando de 80 planos por capítulo en el análisis técnico: si el documento trae más, se avisa y se pide confirmación. No se corta en silencio.
3. **Fotogramas de control en el storyboard.** El vídeo se parte en segmentos. No se espera un modelo que acepte N keyframes en una sola llamada.
4. **Sin síntesis de voz en estas fases.** Sí importación de audio, asociación a personaje y plano, duración real, animatic y envío al editor. La síntesis queda preparada como fase posterior, no autorizada.
5. **Guion técnico imposible de obedecer:** no se inventa el plano. Se marca incompleto.
6. **Hasta 12 referencias por ficha y 4 por generación.** Prioridad: bloqueadas del plano, aprobadas del plano, hoja de continuidad.
7. **La dirección del universo manda.** El distinto de una escena sigue siendo `visualOverride`.
8. **Tres exportaciones de storyboard:** PDF compacto, PDF detallado (guion, locución y minutado) y ZIP.
9. **El lote se confirma una vez, se puede parar y se reanuda con otro gesto.** No regenera lo aprobado. Un fallo de saldo para la cola. No hay reintento automático.
10. **Atrezo en la biblioteca en la fase 3.** El look se guarda entonces y entra en el prompt en la fase 7, como mucho una referencia si el plano no ha llenado las 4.
11. **El nodo sigue llamándose Cine.** “Serie” es un modo, no un nodo nuevo.
12. **La media_list de una serie sale del capítulo activo** salvo elección contraria.
13. **Cambiar la maestra no reescribe capítulos ya pineados** a una versión concreta.
14. **La importación de un documento de universo no genera recursos** si ya hay referencias válidas, y no incorpora nada hasta que el usuario aprueba la clasificación.

---

## 13. Qué sigue

Las fases 1 a 7 y la fase 6B están hechas, con la integración entre el universo visual y el storyboard. La validación de producción del 25 nov 2026 está abierta: falta la sesión en el lienzo y el guion técnico original todavía no produce los ocho planos. La Fase 8 (animatic) espera autorización expresa. No empieza sola.

La Fase 6 lee el documento en local y propone el universo. No crea capítulos, no regenera imágenes que ya están en el archivo y no gasta créditos. La visión de un lote de imágenes queda fuera porque la ruta de pago actual no sabe valorar ese lote.

La corrección de concurrencia de la fase 4 va en el mismo cierre: un resultado de fotograma o de vídeo escribe solo el plano que lo originó. Si ese fotograma cambió mientras se generaba, el resultado queda como alternativa. Si el plano ya no existe, no se recrea.

Después de la fase 5 se pidió CINE UX REDESIGN. El prototipo V2 quedó aprobado y el estudio de serie ya usa ese lenguaje. El motor, la persistencia y las fases 1 a 5 se conservan. La comprobación personal y el lienzo autenticado siguen pendientes.

---

## 14. Estado real de la Fase 1

Implementada. Sin interfaz nueva y sin rutas de pago nuevas.

Qué persiste, solo si el JSON lo trae (un proyecto viejo no gana universo ni capítulos al abrirse):

- `productionMode` (`single` si falta).
- Universo: personajes, localizaciones, atrezo, voces, look, identidad gráfica, referencias reutilizables, propuestas de importación todavía sin aplicar.
- Capítulos: guion (origen y modo literario o técnico), escenas, locuciones, audios, notas de posproducción, menciones sin resolver, aprobaciones y pins de versión.
- En cada ficha y fotograma, referencias y versiones. En el vídeo, duración generada distinta de la editorial, versiones y segmentos.
- Estado inicial y final del plano.
- Cola de lote (`idle`, `running`, `paused`, `stopped`, `error`) para poder pararla y reanudarla más adelante.
- Alcance de `media_list` (`scope`, `package`, `includeAudio`) guardado y todavía **sin efecto** sobre los ítems. La lista sigue saliendo de la producción raíz.

`readActiveCineChapter` devuelve `null` en individual aunque hubiera capítulos guardados.

### Criterios de aceptación

| Criterio | Estado |
|---|---|
| Un nodo fixture anterior normaliza a `single` y conserva personajes, fondos, fotogramas, vídeo y duración | Cumplido |
| `buildCineMediaListOutput` de un nodo individual no cambia porque existan capítulos al lado | Cumplido |
| Normalizar dos veces un nodo de serie no cambia ids, versiones ni pins | Cumplido |
| Cambiar las versiones de la ficha maestra no modifica el pin del capítulo | Cumplido |
| Un nodo vacío nuevo sigue siendo individual y su `media_list` está vacía | Cumplido |
| Sin UI nueva y sin fetch de pago en el diff de esta fase | Cumplido |

### Límites conocidos

La `media_list` aún no emite los capítulos. La serie, ya con interfaz, sigue exportando las escenas de la raíz hasta la fase 12. El alcance elegido ya queda guardado.

Los fotogramas de control se guardan en `frames.controls`. El rol del fotograma sigue siendo único, inicio o final, para no romper el studio actual.

La cola de lote solo se normaliza. No ejecuta nada.

---

## 15. Estado real de la Fase 2

Implementada. Sin llamadas de pago y sin reconstruir el studio individual.

Qué hace:

- Un nodo soltado en el lienzo lleva `productionChoice: "pending"` y se queda en el canvas como el resto (tile + Empezar). El selector solo aparece al abrir Studio. Individual escribe `productionMode: "single"` y quita la marca. Serie escribe el modo, un nombre y un universo vacío, con cero capítulos.
- Cancelar cierra el selector y deja el nodo en el lienzo, todavía pendiente. No se escribe un universo a medias. Los demás nodos no se tocan.
- Un proyecto sin esa marca abre como individual. Tras elegir, guardar y recargar, el selector no vuelve.
- En serie, el studio tiene dos zonas: Universo (dirección, personajes, localizaciones, atrezo, voces, referencias) y Capítulos (lista con scroll y capítulo activo). Los estados vacíos no tienen botones de generar, importar ni añadir capítulo.
- El nombre de la serie y el del capítulo activo se editan y se guardan.
- «Convertir en serie» pide confirmación. Copia dirección, reparto, fondos, hojas de continuidad, guion y planos al universo y al capítulo 1, con los mismos ids de asset. La producción de la raíz no se mueve, así que `media_list` sigue igual. Una segunda conversión no duplica el capítulo.
- «Volver a individual» existe mientras haya como mucho un capítulo y no haya fichas que solo viven en la serie (atrezo, voces, look, referencias reutilizables). Cancelar la confirmación no escribe.
- El nodo sigue siendo uno. En serie, el dock muestra nombre, número de capítulos, capítulo activo y estado. Preview, handles y conexiones se mantienen.
- El modo individual conserva sus seis pasos. El único control nuevo es «Serie».

### Criterios de aceptación

| Criterio | Estado |
|---|---|
| Crear una producción individual nueva | Cumplido |
| Crear una serie nueva, con universo vacío y cero capítulos | Cumplido |
| Cancelar no deja una serie a medias; el nodo permanece en el lienzo pendiente | Cumplido |
| Guardar y recargar conserva el modo elegido y no reabre el selector | Cumplido en el modelo (`productionChoice` solo si sigue pendiente) |
| Un proyecto anterior abre como individual, sin selector | Cumplido |
| Convertir conserva personajes, localizaciones, continuidad, planos, imágenes, vídeo, aprobaciones y duraciones, sin duplicar assets | Cumplido |
| Cancelar la conversión no modifica la producción | Cumplido |
| La conversión repetida no duplica el capítulo | Cumplido |
| Navegación Universo / Capítulos y estados vacíos | Cumplido |
| `media_list` de la producción convertida coincide con la anterior | Cumplido |
| Regresión de la Fase 1 | Cumplido |

### Límites de esta fase

La `media_list` de una serie sigue saliendo de la producción raíz, no del capítulo activo. No hay botón de entrega episódica. La salida por capítulo es la fase 12.

La dirección del universo se edita desde la fase 3. Crear capítulos nuevos llega en la fase 4. Una serie recién creada no tiene capítulo hasta que se convierta una individual que ya tenía guion, o hasta esa fase.

El guion que solo está conectado por un cable, y todavía no está guardado en el nodo, no entra solo en el capítulo 1. La conexión permanece.

«Volver a individual» desaparece cuando hay un segundo capítulo o una ficha exclusiva de la serie. Si la vuelta sigue permitida, personajes, localizaciones, dirección y continuidad del universo se copian a la producción individual.

---

## 16. Estado real de la Fase 3

Implementada. La biblioteca se puede construir solo con imágenes importadas. Las pruebas no llaman a APIs de pago.

Qué hace:

- La dirección del universo se edita con los controles de Cine (pieza, formato, estilo, color, luz, cámara y notas) y puede recibir referencias de aspecto. Se guarda en el universo y se refleja en la dirección de la raíz.
- Personajes, localizaciones, atrezo, voces y referencias se crean, importan, renombran, duplican y eliminan desde una rejilla. La ficha detallada deja la imagen delante y esconde el texto hasta que se abre.
- La primera imagen importada es la maestra de trabajo. Las siguientes son referencias, no versiones. Una generación entra como versión y, si se pide una vista complementaria, también como referencia. No sustituye una maestra aprobada.
- Sustituir una maestra aprobada pide confirmación. Una ficha bloqueada no acepta ese cambio ni una regeneración de la maestra. Sí acepta una vista complementaria.
- Las referencias se clasifican (cuerpo, perfil, planta, luz, etc.). Un personaje puede tener variantes de vestuario. Una localización puede nombrar zonas internas. No hay motor de continuidad espacial.
- Una voz guarda idioma, descripción, personaje asociado y una muestra importada que se puede reproducir. No hay síntesis.
- «Guardar referencia» en un fotograma ya visible del capítulo escribe `reusableReferences` con el origen. No toca maestras ni pins. Desde la fase 4 el botón está en el storyboard del capítulo, sobre un fotograma aprobado.
- Eliminar una ficha con planos, pins, voces o atrezo que dependen de ella se rechaza y se nombran esas dependencias.
- El regreso desde Image Creation abre la ficha de la serie, el recurso y la versión. El resultado se escribe en esa ficha.
- Si la serie todavía puede volver a individual, los personajes, las localizaciones, la dirección y la continuidad editados en el universo vuelven a la raíz. Atrezo, voces, look y referencias reutilizables siguen impidiendo esa vuelta.
- `media_list` sigue saliendo de la producción raíz.

### Criterios de aceptación

| Criterio | Estado |
|---|---|
| Editar y guardar la dirección visual del universo | Cumplido |
| Crear personajes, localizaciones y objetos a mano | Cumplido |
| Importar varias referencias por recurso | Cumplido |
| Diferenciar maestra, referencias y versiones | Cumplido |
| Clasificar referencias | Cumplido |
| Aprobar y bloquear una identidad | Cumplido |
| Conservar la maestra al añadir referencias | Cumplido |
| Recuperar una versión anterior | Cumplido, con confirmación si la maestra está aprobada |
| No eliminar un recurso con dependencias sin resolverlas | Cumplido |
| Conservar los pins de los capítulos | Cumplido |
| Conservar los recursos tras normalizar dos veces | Cumplido |
| Compatibilidad con Image Creation | Cumplido en el modelo: `libraryTarget` escribe en la ficha y el regreso guarda serie, recurso y versión |
| `media_list` sigue igual en esta fase | Cumplido |
| Importar archivos sin llamadas generativas | Cumplido |
| El modo individual sigue funcionando | Cumplido |
| Regresión de las fases 1 y 2 | Cumplido |
| Ver la biblioteca y las fichas en el navegador | Cumplido en una vista de la biblioteca con fixtures |
| Editar la serie y volver a individual sin perder el trabajo | Cumplido cuando la vuelta sigue permitida |
| Arrastrar el nodo al lienzo autenticado y comprobar que permanece visible | Pendiente. Sigue en el plan de pruebas. No se da por hecho |

### Límites de esta fase

No hay extracción desde PDF, análisis de guion, CRUD de capítulos, storyboard episódico, animatic, vídeo nuevo ni síntesis de voz. Las zonas de una localización son nombres, no un motor espacial. El look se guarda y entra en el prompt de una ficha; entra en los planos en la fase 7.

La comprobación del nodo sobre el lienzo autenticado sigue pendiente.

### Propuesta de Fase 4

Hecha. El detalle está en la sección 17.

---

## 17. Estado real de la Fase 4

Implementada. Cada capítulo es una producción independiente que usa el universo compartido. Las pruebas no llaman a APIs de pago.

Qué hace:

- Crear, renombrar, describir, duplicar, reordenar y eliminar capítulos. El identificador no depende del orden. Eliminar un capítulo deja el universo y el material de los demás. Duplicar crea escenas nuevas; por defecto copia guion y planificación en borrador, sin aprobaciones ni vídeo. Copiar medios es un botón aparte y tampoco copia aprobaciones.
- El capítulo activo se conserva en `activeChapterId` y sobrevive a `normalizeCineData`. El rail busca por título.
- El estudio del capítulo es el pipeline individual ya existente, proyectado sobre el universo: personajes, localizaciones y dirección se leen de ahí. El análisis y la edición escriben solo en ese capítulo. La dirección del universo no se bifurca; un plano puede seguir teniendo su excepción visual.
- El análisis asocia por nombre, alias y, en localizaciones y atrezo, por la primera palabra larga. Lara del guion es la Lara del universo. Un nombre que no existe queda como mención pendiente. Se puede asociar a mano. No entra en el universo y no se genera solo. Un plano con una mención sin resolver, o con un personaje o localización sin imagen maestra, no llama a generación.
- Cambiar el texto del guion marca la planificación como desactualizada. No reanaliza solo. Si el capítulo ya tiene fotogramas o vídeo, o el número de escenas cambia, la planificación anterior queda en `planArchive` y se puede recuperar. El fotograma aprobado y el vídeo se conservan; el vídeo queda marcado como desactualizado.
- Aprobar planificación, fotogramas o vídeo es independiente y se ata a las versiones concretas. Sustituir un fotograma aprobado deja su vídeo y no borra el archivo. Regenerar un plano no regenera fichas del universo.
- El resultado de Image Creation de un fotograma vuelve al capítulo y al plano que abrieron la sesión, aunque el capítulo activo haya cambiado. La generación dentro del estudio usa el mismo capítulo de origen.
- Un fotograma aprobado puede guardarse como referencia reutilizable con capítulo, plano, versión, personajes y localización. No sustituye ninguna maestra.
- `media_list` sigue leyendo personajes, fondos y escenas de la raíz. El trabajo de los capítulos no se escribe en esa lista ni se concatena. Video Editor y Export Multimedia reciben, en esta fase, la producción individual de la raíz de un nodo convertido. Los fotogramas y vídeos de los capítulos no salen todavía por ese cable. La entrega del capítulo activo es la fase 12.

### Criterios de aceptación

| Criterio | Estado |
|---|---|
| Crear varios capítulos independientes | Cumplido |
| Renombrarlos y reordenarlos | Cumplido |
| Duplicarlos sin colisiones de identificadores | Cumplido |
| Eliminar un capítulo sin perder recursos compartidos | Cumplido |
| Conservar el capítulo activo tras normalizar | Cumplido |
| Editar y conservar guiones independientes | Cumplido |
| Analizar un capítulo sin modificar los demás | Cumplido |
| Asociar personajes y localizaciones existentes | Cumplido |
| Detectar recursos inexistentes sin incorporarlos al universo | Cumplido |
| Generar fotogramas con el pipeline existente | Cumplido en el modelo, con bloqueo si faltan referencias. La llamada de pago no se ejecutó en las pruebas |
| Conservar la identidad maestra | Cumplido |
| Editar y regenerar un plano | Cumplido en el modelo |
| Mantener versiones anteriores | Cumplido |
| Aprobar planificación, fotogramas y vídeo por separado | Cumplido |
| Detectar estados desactualizados sin borrar material aprobado | Cumplido |
| Devolver Image Creation y vídeo al capítulo de origen | Cumplido para Image Creation mediante `session.chapterId`. El vídeo del estudio vuelve por el cierre del capítulo que inició la generación |
| Guardar fotogramas como referencias reutilizables | Cumplido |
| Estabilidad de `media_list` | Cumplido: sigue saliendo de la raíz |
| El modo individual sigue intacto | Cumplido |
| Regresión de las fases anteriores | Cumplido: 62 pruebas de Cine |
| Ver varios capítulos en el navegador | Cumplido en una vista de serie con dos capítulos, rail, estado y cambio de capítulo |
| Arrastrar el nodo al lienzo autenticado y comprobar que permanece visible | Pendiente. Sigue en el plan de pruebas. No se da por hecho |

### Límites de esta fase

La ingesta de guion técnico llega en la fase 5. No hay motor de continuidad, animatic, segmentación de vídeo, síntesis de voz ni entrega episódica. La corrección de concurrencia, en el cierre de la fase 5, hace que el resultado de un fotograma o de un vídeo escriba solo su plano de origen.

La comprobación del nodo sobre el lienzo autenticado sigue pendiente.

### Propuesta de Fase 5

Hecha. El detalle está en la sección 18.

---

## 18. Estado real de la Fase 5

Implementada, junto con la corrección de concurrencia que quedaba abierta en la fase 4. Las pruebas no llaman a APIs de pago.

Qué hace:

- Un resultado de fotograma o de vídeo se aplica sobre el estado más reciente y solo en el plano que originó la operación. El resto de planos conserva las ediciones hechas mientras la generación seguía en curso.
- Si ese mismo fotograma cambió durante la espera, el archivo nuevo entra como versión alternativa y no sustituye la imagen activa ni la aprobada. Si el plano ya no está, no se vuelve a crear. Lo mismo vale para el vídeo.
- El capítulo importa texto, Markdown, PDF con capa de texto y DOCX. Las tablas se leen por celdas, también si continúan en otra página. El original guarda nombre, procedencia y texto extraído.
- Una imagen o un PDF sin capa de texto se conserva y queda pendiente de lectura. Importarlo no gasta créditos y no lanza visión. El texto leído se puede pegar después. El escaneo de pago que ya existe no devuelve un guion interpretable, así que Cine no lo llama desde el capítulo.
- El modo literario sigue usando el analizador actual. El modo técnico no compacta, no fusiona planos, no traduce y no recorta duraciones. Un campo que no está queda pendiente. La modalidad mixta existe en el modelo y no interpreta: no hay un botón que finja hacerlo.
- Cada plano puede guardar número original, página, timecodes, encuadre, cámara, óptica, zona, diálogo, locución, música, efectos, transición y notas. Lo que viene del documento queda marcado como original. Los timecodes que Cine calcula, cuando no había, quedan como derivados.
- Las menciones de personajes, zonas, atrezo y localizaciones se comparan con el universo antes de planificar. El resultado es resuelta, dudosa o ausente. Una coincidencia ambigua no elige sola. Una institución citada solo en una locución no se convierte en recurso. Crear el recurso ausente es un botón.
- La planificación se revisa antes de generar: número de planos, duración, timecodes, acciones, locuciones, asociaciones y avisos. No hay generación automática. En un guion técnico, el fotograma espera a que la planificación esté aprobada.
- Una revisión conserva el identificador y el material de los planos que no cambiaron, y marca desactualizado solo el plano tocado. Si la correspondencia no es fiable, la planificación anterior sigue hasta que el usuario acepta la nueva. Un documento nuevo no sustituye un guion cuya planificación ya está aprobada.
- `media_list` sigue saliendo de la raíz. El modo individual no cambia de camino.

### Caso de aceptación

«Primeiro día de Brais», en gallego, con Lara, Brais, Xosé, la oficina, el puesto de Brais, la tableta, la taza, las carpetas, el teléfono y los interrogantes. Ocho planos, 6+6+6+12+10+8+5+7 segundos. El mismo desglose entra por texto, PDF, DOCX de dos páginas y por la transcripción de una imagen. No aparece otra Lara. Las locuciones siguen en gallego. Los planos de 10 y 12 segundos no bajan a 8. Un segundo capítulo reutiliza las mismas identidades.

### Criterios

| Criterio | Estado |
|---|---|
| La generación no pisa otros planos ni una versión activa cambiada durante la espera | Cumplido |
| Un plano borrado no reaparece al llegar el resultado | Cumplido |
| Importar texto, Markdown, PDF con capa de texto y DOCX en local | Cumplido |
| Conservar tablas y el orden de las páginas | Cumplido |
| No gastar créditos al importar | Cumplido |
| No lanzar visión al importar una imagen o un PDF sin texto | Cumplido |
| Guion técnico con los ocho planos, el orden y las duraciones del documento | Cumplido |
| Guion literario con el analizador actual | Cumplido |
| Modalidad mixta preparada y sin interpretación fingida | Cumplido |
| Asociar Lara, Brais, la oficina, el puesto y la tableta a las identidades existentes | Cumplido |
| Dejar dudosa una coincidencia ambigua y ausente un nombre nuevo | Cumplido |
| No crear recursos al analizar | Cumplido |
| Avisar de tiempos contradictorios sin corregir el original | Cumplido |
| Conservar imagen y vídeo de los planos que no cambiaron | Cumplido |
| Pedir confirmación si dos versiones del guion no se pueden emparejar | Cumplido |
| El modo individual sigue igual | Cumplido |
| Ver el guion técnico en el navegador | Cumplido: la serie muestra los dos capítulos y la planificación de ocho planos, con 12 s, 10 s y la locución en gallego |
| Arrastrar el nodo al lienzo autenticado | Pendiente. Sigue en el plan de pruebas |

### Límites

La lectura visual de un guion fotografiado no está conectada a una llamada de pago: el escaneo PDF existente no devuelve el texto del guion, y llamarlo cobraría sin producir la planificación. El usuario pega esa lectura. La modalidad mixta no interpreta. No hay continuidad, animatic, segmentación, voz ni entrega del capítulo a Video Editor.

La comprobación del nodo sobre el lienzo autenticado sigue pendiente.

### Qué sigue

La fase 7 ya prepara el storyboard del capítulo sin un prompt por plano. Conserva el guion, muestra las dudas y no gasta créditos hasta que el director genera una imagen. La exportación del storyboard va en esa misma fase.

La fase 8 reproduciría los fotogramas en el orden del capítulo, cada uno durante su duración editorial, con la locución importada si existe. No está empezada.

La lectura visual de un guion fotografiado sigue sin estar terminada: una imagen o un PDF sin capa de texto se guarda y el usuario pega la transcripción. El lienzo autenticado y la prueba personal del rediseño siguen pendientes.

---

## 15. Estado real de la Fase 7

Implementada. La planificación del storyboard es local y no llama a un modelo. La generación de cada imagen usa la ruta que ya existía, con su confirmación de créditos. No hay ruta de pago nueva.

| Criterio | Estado |
| --- | --- |
| Ocho planos del guion original, con duraciones 6, 6, 6, 12, 10, 8, 5 y 7 | Cumplido en prueba con mocks. El storyboard real no se ha generado |
| Locuciones en gallego y acciones sin reescribir | Cumplido |
| Xosé permanece en el universo y no entra en este capítulo | Cumplido |
| Primer plano usa el rostro; plano entero usa el cuerpo | Cumplido |
| Duda de tres interrogantes frente a seis desvanecimientos, y duda de la taza, visibles y sin solución inventada | Cumplido |
| Fotograma único, inicio y final, o inicio, control y final según la acción | Cumplido. El plano 4 propone un control |
| No regenerar un fotograma aprobado; una corrección queda como versión | Cumplido |
| Un cambio marca desactualizada solo la continuación directa | Cumplido |
| PDF compacto, PDF por plano y ZIP, sin créditos | Cumplido. Las cajas de imagen quedan vacías hasta que existan fotogramas |
| Segundo capítulo reutiliza una referencia sin duplicar la identidad maestra | Cumplido |
| Generar el storyboard real con la API de pago | Pendiente de autorización |
| Lectura de un guion fotografiado | Pendiente. Sigue exigiendo pegar la transcripción |
| Lienzo autenticado | Pendiente |

La fase 8, el animatic, no está empezada.

---

## 16. Estado real de la Fase 6B

Implementada. La importación básica de la fase 6 sigue siendo gratuita y no llama a un modelo. La importación inteligente es un gesto aparte.

El análisis reutiliza Gemini 2.5 Flash, el mismo modelo multimodal que ya usa la visión de Foldder. No se usa el analizador de guion, que solo lee texto. Una confirmación en Cine enseña el número de imágenes y la estimación antes de la única llamada. El servidor reserva el crédito con el servicio `gemini-vision-analysis`, ya existente. No se ha modificado `wallet-cost-estimates.ts`. No hay reintento. No se generan imágenes.

La estimación usa la tarifa de texto multimodal de `pricing-config`: 1200 tokens de instrucción más 1100 por imagen, y 2800 de respuesta. Con 8 imágenes son unas milésimas de dólar. El documento real puede subir de coste si entran las 16 imágenes del tope, porque cada fotografía cuenta como tokens de entrada. Sigue siendo una sola llamada, no una por recorte.

| Criterio | Estado |
| --- | --- |
| Conservar la importación básica sin créditos | Cumplido |
| No analizar al adjuntar el documento | Cumplido. El botón abre la confirmación |
| Agrupar vistas de Lara, Brais y Xosé | Cumplido con una lectura simulada del documento |
| Tres exteriores y seis interiores | Cumplido en esa lectura simulada |
| Proponer plastilina y separar lo que una imagen fija no demuestra | Cumplido |
| Páginas 7 y 8 como referencias de composición, sin capítulo | Cumplido |
| Una vista nueva de una ficha bloqueada no sustituye la maestra ni el pin | Cumplido |
| No sustituir una dirección ya escrita | Cumplido |
| Ejecutar Gemini sobre DIP_CO_CAP1.pdf | Pendiente de autorización. Las pruebas usan mocks |

La lectura de un guion fotografiado y el lienzo autenticado siguen pendientes.

---

## 17. Integración de la Fase 7 con la Fase 6B

Hecha. Las dos fases se construyeron en orden inverso y el storyboard no leía todavía lo que la importación visual había escrito.

El plan de referencias ya usaba las fichas del universo. El prompt del fotograma, en cambio, leía los personajes y las localizaciones de la raíz. En una serie esas listas están vacías, así que la descripción, el vestuario y la dirección aprobada no llegaban al modelo. Ahora el prompt usa las fichas del universo cuando existen y, si no, las de la raíz. La producción individual no cambia de fuente.

La vista de perfil se clasifica como perfil y la de espalda como espalda. Un plano entero busca el cuerpo y no el vestuario, el perfil ni la textura. Si la acción pide perfil o espalda, se usa esa referencia. Una perspectiva de localización cuya imagen corresponde a una sola zona entra clasificada con el nombre de esa zona, y el plano la elige. Las zonas se guardan en `location.zones`, que ya existía: no hay un segundo almacén. Las texturas observadas se guardan en `textures` solo si la ficha aún no las tiene.

Completar una ficha rellena el texto vacío y añade las zonas que faltan. No reescribe una ficha bloqueada, no sustituye la imagen maestra, no toca los pins y no modifica un fotograma ya aprobado.

| Criterio | Estado |
| --- | --- |
| El storyboard usa la descripción, el vestuario, los materiales y la dirección aceptada | Cumplido en el flujo simulado de la Diputación |
| La selección usa rostro, cuerpo, perfil, vestuario y la perspectiva de una zona | Cumplido |
| La continuidad nombra la zona del plano y las zonas conocidas de la localización | Cumplido |
| Enriquecer una ficha no cambia la maestra, el pin ni el fotograma aprobado | Cumplido |
| El documento de dirección no abre un capítulo | Cumplido |
| Generar las imágenes del storyboard | No forma parte de esta auditoría. Sigue exigiendo un gesto y créditos |
| Enviar DIP_CO_CAP1.pdf a Gemini | Pendiente de autorización. La prueba usa la lectura simulada |
| Lectura de un guion fotografiado y lienzo autenticado | Siguen pendientes |

La fase 8, el animatic, no está empezada.

---

## 18. Validación de producción — 25 nov 2026

Aprobación provisional de la integración. La Fase 8 no empieza. Esta comprobación usa el documento real `DIP_CO_CAP1.pdf` y el guion técnico de «Primer día de Brais» dentro de `Documento_de_produccion_Capitulos_1-3`. No se ha llamado a Gemini ni a la generación de imágenes.

### Lienzo autenticado

En este navegador `/api/auth/session` responde `null`. La portada muestra «Empieza a crear». `/spaces` llega a dibujar un lienzo vacío y vuelve a la portada. No se ha creado un nodo Cine, no se ha abierto el estudio, no se ha guardado ni reabierto una producción, y no se ha comparado el diseño sobre el nodo real. Las páginas de demostración no cuentan como esta prueba.

### Lectura local de los originales

`DIP_CO_CAP1.pdf` tiene 9 páginas y 25 imágenes colocadas: 3 en la página 1, 4 en la 3 (Lara, Brais, Xosé), 9 en la 5 (interiores) y el avance en las páginas 7 y 8. La importación inteligente envía como máximo 16. Con ese tope entran las hojas de personajes y la mayoría de interiores. Quedan fuera dos recortes de interiores y los recortes de las páginas 7 y 8; de esas páginas entra la hoja completa. La estimación de esa llamada es **0,0023 USD**.

El guion de Brais está en las páginas 10 y 11 del documento de producción. Son ocho planos, de 0 a 60 segundos: 6, 6, 6, 12, 10, 8, 5 y 7. El importador de guion de Cine no usa el lector que sí extrae ese texto. Sobre el PDF real solo recupera los pies de página y el intérprete técnico devuelve **0 planos**. El mismo texto, ya leído página a página, tampoco entra: no es una tabla con columnas separadas por `|` ni un bloque «Plano N» con campos. Pegarlo tal cual no reconstruye el capítulo.

### Primeros tres planos, sin generar

Si la planificación se construye con esas acciones, los tres primeros planos piden inicio y final cada uno: **6 fotogramas**. La estimación que muestra el diálogo es **0,61 USD** (0,101 USD por imagen a 2K). Cada imagen sigue pidiendo confirmación de wallet. La reserva aplica un margen del 15 % sobre esa estimación.

- Plano 1, puesto de Lara, plano medio. Lara sentada con la tableta, mira fuera de cuadro y luego a cámara. Continuidad: acción nueva.
- Plano 2, puesto de Brais, plano entero. Brais detrás de las carpetas; aparecen tres interrogantes. Continuidad: acción nueva.
- Plano 3, puesto de Brais, plano medio. Lara llega con la taza; Brais está de perfil y Lara de frente; los interrogantes siguen. Continuidad: directa con el plano 2.

Hasta que el análisis visual clasifique las zonas, el plano avisará de que falta la perspectiva del puesto y usará la vista general. En el plano 3 la palabra «perfil» está en la acción completa, así que la selección puede pedir el perfil también para Lara. Hay que mirarlo en el inspector antes de generar.

### Qué está en la interfaz y qué no

| Funcionalidad | Estado real |
| --- | --- |
| Análisis multimodal del documento de dirección | Implementado y conectado al botón, con confirmación de coste. Probado con lectura simulada. El PDF real no se ha enviado. |
| Estimación y confirmación de coste | Implementado en los dos diálogos. Cifras de arriba calculadas con las mismas funciones, sin llamar al proveedor. |
| Asociación de referencias al importar | Implementado en la galería de revisión. Probado con mocks. |
| Selección de referencias por plano | Implementado. El inspector muestra la referencia, el motivo y el aviso de perspectiva. Probado con mocks. |
| Continuidad narrativa y espacial | Implementado en la planificación local y en el prompt. Probado con el guion de prueba, no con el PDF original. |
| Fotogramas inicial, final e intermedio | Implementado. Los tres primeros planos piden inicio y final. El intermedio aparece en el plano 4, de 12 s. |
| Generación individual y conjunta | Implementada: este fotograma, este plano, selección y pendientes. No ejecutada. |
| Pausa y reanudación | La cola se detiene si el indicador de pausa está activo y «Pendientes» vuelve a lanzar lo no aprobado. El botón Pausar está dentro del diálogo que se cierra al empezar, así que durante la generación no se puede pulsar. No hay un botón Reanudar. |
| Corrección en lenguaje natural | Implementada sobre un fotograma que ya tiene imagen. Añade una versión. No hay una imagen real sobre la que probarla. |
| Aprobaciones y versiones | Implementadas: incorporar universo, nota de dirección, planificación, fotograma y capítulo. Probadas en el modelo. |
| PDF y ZIP | Los botones descargan el archivo. El PDF deja el recuadro de imagen vacío y el ZIP solo lleva el texto. Las imágenes generadas no se empaquetan. |

La evaluación visual de rostros, vestuario, plastilina, decorados y continuidad queda pendiente de la generación que autorice el director. Las pruebas automáticas no la sustituyen.

---

## 19. Prueba real del director — 25 nov 2026

El director importó `DIP_CO_CAP1.pdf` desde Foldder y confirmó la llamada. No se ha repetido. La Fase 8 no empieza.

La llamada respondió 200. El monedero se capturó solo después de interpretar el JSON. Lara, Brais y Xosé quedaron agrupados, con vestuario. Cuatro espacios de la página 5 (imágenes 17 a 20) no se enviaron: el cupo de 16 reservaba un hueco por página y el storyboard ocupó dos plazas. Esas fotos se guardaron con el nombre de la lectura básica, «Interior», y el tipo por defecto interior. Gemini no devolvió `direction`, así que Naturalista / Realista y Film Emulation siguieron siendo los valores iniciales. La dirección solo se escribe si el director pulsa «Usar esta dirección» y la descripción artística está vacía.

A partir de aquí, personajes y espacios entran antes que el storyboard. Al terminar, un resultado dice qué se reconoció, qué quedó fuera y si hay dirección. Guardar el universo sigue siendo un gesto aparte. El inspector cabe en 320 px, los títulos largos se cortan a dos líneas y el guion se adjunta o se pega sin elegir antes «literario» o «técnico».

Una confirmación puede cubrir varios lotes de 16, hasta 4 llamadas y 64 imágenes. El diálogo muestra el número de llamadas y el coste total. Si un lote falla, no se repite y los anteriores se conservan. Lo que pase de 64 queda pendiente, con el nombre a la vista. «Completar análisis del universo» envía solo las imágenes sin lectura válida. Las ya leídas no se vuelven a cobrar.

Un espacio sin rótulo no se llama Interior. Se llama «Localización pendiente de identificar» hasta que la visión o el director le den nombre. Naturalista / Realista y Film Emulation se muestran como valores iniciales. Una propuesta de dirección se acepta con «Usar esta dirección» y no pisa una descripción ya escrita.

Un guion fotografiado sigue sin transcribirse solo. La visión por lotes del universo sirve de base para leerlo más adelante, en una llamada que el director tendría que confirmar. Hoy se pega el texto. No se ha añadido esa llamada.

La revisión de maquetación posterior no cambia el motor ni vuelve a llamar a Gemini. El inspector usa la proporción real de la imagen. Cada biblioteca tiene un único botón de alta. Una foto apaisada usada como objeto se etiqueta referencia contextual. Una hoja ancha con varios personajes avisa antes de servir de imagen principal. Si la descripción artística habla de plastilina o animación, deja de enviarse Naturalista / Realista y Film Emulation al prompt. Siguen pendientes la selección múltiple, el centro de pendientes como vista propia, la portada editable y el menú de capítulo sin entrar en él. La Fase 8 no empieza.

El fallo al importar el documento de producción de los capítulos 1 a 3 era de extracción, no del guion. El lector antiguo no descomprime el PDF y se quedaba con el pie de página. La duración `0–6 s` se interpretaba como 0 y el plano vacío heredaba 5 segundos. La lectura nueva usa la capa de texto, separa 3 capítulos y 7 propuestas, y no crea una escena si el texto no es una planificación. Confirmar las propuestas Primer día de Brais, La máquina de cartas y Lo que guarda el archivo produce 22 planos y 180 segundos. La generación sigue cerrada hasta confirmar esa planificación. No se ha gastado ningún crédito.

El cierre previo a la Fase 8 recorta en local las viñetas de cada hoja de storyboard y las asocia al plano cuando el número de celdas coincide. No son fotogramas ni imágenes aprobadas. Un nombre que solo aparece como punto de vista («desde la posición de Lara») no entra en el plano. Al confirmar la planificación se preparan referencias y prompts, sin generar. Las excepciones se resuelven en el capítulo. El Resumen lista bloqueos y avisos. La selección múltiple aprueba solo fichas o fotogramas que ya tienen imagen. Un guion fotografiado se adjunta en orden y lo ilegible queda pendiente: transcribirlo con visión sería una llamada de pago y no está activada. La Fase 8 no empieza.

La primera generación real de un fotograma de Lara salió como fotografía de una persona porque el prompt enviaba el preset inicial Naturalista / Realista y no exigía las imágenes del universo. Ese preset ya no se manda al modelo. Una imagen visible en Cine cuenta como archivo cuando se puede firmar su clave de almacenamiento; si no se puede, la generación se detiene antes de la llamada de pago. Un personaje que solo es el punto de vista no entra en cuadro. Una fachada no se usa como decorado de una oficina. Un fotograma no aprobado no sirve de continuidad. Preparar el storyboard no genera imágenes.

La capa de presentación del 25 nov 2026 deja de mostrar Individual como acción suelta, unifica el arranque vacío en tres caminos y presenta las propuestas de guion como tarjetas. Los recursos pendientes se abren con Resolver. La tira de planos reserva altura dentro de la vista de dirección. No es una validación del lienzo autenticado. La Fase 8 no empieza.

La Fase 8 autorizada después de ese cierre no es el animatic de montaje. Es la dirección de movimiento dentro del plano: secuenciador, instrucción en lenguaje natural, cámara ya leída del guion, segmentos de más de 8 s anotados para más adelante y una previsualización de los momentos. Preparar movimiento no llama al proveedor. Confirmar no genera vídeo.

La Fase 9 genera las tomas con Veo a partir de esa dirección. La duración editorial se conserva. El lote confirma una vez el máximo y se detiene en el primer error. No se ha gastado crédito en la validación. La Fase 10 no está empezada.
