export type CineMode =
  | "short_film"
  | "advertising"
  | "fashion_film"
  | "documentary"
  | "product_video"
  | "music_video"
  | "brand_story"
  | "social_video";

export type CineAspectRatio = "16:9" | "9:16" | "1:1" | "4:5" | "2.39:1";

export type CineVisualStyle =
  | "naturalistic_realistic"
  | "commercial_cinematic"
  | "black_white_noir"
  | "animation_cartoon"
  | "retro_vintage"
  | "futuristic_sci_fi"
  | "surreal_dreamlike"
  | "raw_documentary";

export type CineColorGrading =
  | "teal_orange"
  | "golden_hour_warm"
  | "cool_blue_desaturated"
  | "pastel_soft_film"
  | "high_contrast_crunchy"
  | "film_emulation_kodak_fuji"
  | "vibrant_commercial_pop"
  | "bleach_bypass"
  | "low_contrast_fade_matte"
  | "monochrome_color_cast";

export type CineLightingStyle = "normal" | "dark" | "bright";

export type CineCameraMovementType =
  | "none"
  | "push_in"
  | "pull_out"
  | "pan"
  | "tilt"
  | "tracking_forward"
  | "tracking_backward"
  | "tracking_side"
  | "handheld"
  | "drone"
  | "static_subtle";

export const CINE_CAMERA_MOVEMENT_LABELS: Record<CineCameraMovementType, string> = {
  none: "Estático",
  push_in: "Push in",
  pull_out: "Pull out",
  pan: "Pan",
  tilt: "Tilt",
  tracking_forward: "Travelling adelante",
  tracking_backward: "Travelling atrás",
  tracking_side: "Travelling lateral",
  handheld: "Cámara en mano",
  drone: "Drone",
  static_subtle: "Estático vivo",
};

export type CineStatus =
  | "empty"
  | "script_received"
  | "analyzed"
  | "characters_ready"
  | "backgrounds_ready"
  | "storyboard_ready"
  | "frames_ready"
  | "ready_for_video";

export type CineProductionMode = "single" | "series";

export type CineLibraryStatus = "draft" | "generated" | "approved" | "locked";

export type CineAssetVersionSource = "generate" | "edit" | "import" | "restore";

/** Una versión concreta de un recurso, fotograma o vídeo. No sustituye a la maestra por sí sola. */
export type CineAssetVersion = {
  id: string;
  assetId?: string;
  s3Key?: string;
  source: CineAssetVersionSource;
  note?: string;
  createdAt?: string;
  /** Duración del clip generado. No es la duración editorial del plano. */
  generatedDurationSeconds?: number;
};

export type CineLibraryReferenceRole =
  | "master"
  | "extra"
  | "style"
  | "lighting"
  | "composition"
  | "storyboard"
  | "saved_frame";

export type CineLibraryReference = {
  id: string;
  assetId?: string;
  s3Key?: string;
  role: CineLibraryReferenceRole;
  /** Cuerpo entero, perfil, planta, luz… Una referencia no es una versión. */
  classification?: string;
  note?: string;
  versionId?: string;
  origin?: {
    chapterId?: string;
    sceneId?: string;
    frameId?: string;
    characterIds?: string[];
    locationId?: string;
  };
  createdAt?: string;
};

export type CinePinnedReference = {
  entityId: string;
  entityKind: "character" | "location" | "prop" | "look" | "reusable" | "frame";
  versionId: string;
};

/** Estado narrativo y espacial de un plano. El final de un plano puede alimentar el inicio del siguiente. */
export type CineContinuityMoment = {
  characterPlacements?: Array<{
    characterId: string;
    position?: string;
    wardrobe?: string;
    expression?: string;
    gaze?: string;
  }>;
  propPlacements?: Array<{
    propId: string;
    position?: string;
    state?: string;
  }>;
  lighting?: string;
  spatialOrientation?: string;
  actionState?: string;
};

export type CineContinuityLink = "direct" | "scene_change" | "time_jump" | "new_action";

/** Viñeta del storyboard original. No es un fotograma generado ni una imagen aprobada. */
export type CineCompositionPanel = {
  assetId: string;
  page: number;
  panel: number;
  shotNumber: string;
  documentName: string;
  proposalTitle?: string;
  chapterTitle?: string;
  width?: number;
  height?: number;
};

export type CineReferencePick = {
  entityId: string;
  entityKind: "character" | "location" | "prop" | "frame" | "look" | "reusable";
  assetId?: string;
  versionId?: string;
  label: string;
  reason: string;
  required: boolean;
  included: boolean;
};

export type CineShotContinuity = {
  start?: CineContinuityMoment;
  end?: CineContinuityMoment;
  link?: CineContinuityLink;
  doubts?: string[];
  /** Propuesta de dirección. No es un dato del guion. */
  proposal?: string;
};

export type CineApprovalState = "pending" | "approved";

/** Planificación, fotogramas y vídeo se aprueban por separado. */
export type CineApprovals = {
  planning?: CineApprovalState;
  frames?: CineApprovalState;
  video?: CineApprovalState;
};

export type CineVisualDirection = {
  mode: CineMode;
  aspectRatio: CineAspectRatio;
  realismLevel: "realistic" | "stylized" | "hybrid";
  visualStyle: CineVisualStyle;
  colorGrading: CineColorGrading;
  lightingStyle: CineLightingStyle;
  globalStylePrompt?: string;
  tone?: string;
  pacing?: string;
  colorPalette?: string[];
  cameraStyle?: string;
  useBrain?: boolean;
  visualCapsuleIds?: string[];
};

export type CineIdentityVariant = {
  id: string;
  name: string;
  wardrobe?: string;
  note?: string;
};

export type CineLocationZone = {
  id: string;
  name: string;
  note?: string;
};

export type CineCharacter = {
  id: string;
  name: string;
  role: "protagonist" | "secondary" | "extra" | "object";
  description: string;
  visualPrompt: string;
  negativePrompt?: string;
  generatedImageAssetId?: string;
  generatedImageS3Key?: string;
  editedImageAssetId?: string;
  editedImageS3Key?: string;
  referenceImageAssetId?: string;
  referenceImageS3Key?: string;
  approvedImageAssetId?: string;
  approvedImageS3Key?: string;
  lockedTraits: string[];
  wardrobe?: string;
  personality?: string;
  appearance?: string;
  emotionalRange?: string[];
  /** Mismo personaje, otro vestuario o estado. No es una ficha nueva. */
  variants?: CineIdentityVariant[];
  notes?: string;
  isLocked?: boolean;
  aliases?: string[];
  references?: CineLibraryReference[];
  versions?: CineAssetVersion[];
  libraryStatus?: CineLibraryStatus;
};

export type CineBackground = {
  id: string;
  name: string;
  type?: "interior" | "exterior" | "natural" | "urban" | "studio" | "abstract" | "other";
  description: string;
  visualPrompt: string;
  negativePrompt?: string;
  generatedImageAssetId?: string;
  generatedImageS3Key?: string;
  editedImageAssetId?: string;
  editedImageS3Key?: string;
  referenceImageAssetId?: string;
  referenceImageS3Key?: string;
  approvedImageAssetId?: string;
  approvedImageS3Key?: string;
  lighting?: string;
  palette?: string[];
  textures?: string[];
  lockedElements?: string[];
  spatialNotes?: string;
  zones?: CineLocationZone[];
  notes?: string;
  isLocked?: boolean;
  aliases?: string[];
  references?: CineLibraryReference[];
  versions?: CineAssetVersion[];
  libraryStatus?: CineLibraryStatus;
};

export type CineProp = {
  id: string;
  name: string;
  description: string;
  visualPrompt: string;
  negativePrompt?: string;
  material?: string;
  color?: string;
  relativeScale?: string;
  characterId?: string;
  locationId?: string;
  referenceImageAssetId?: string;
  referenceImageS3Key?: string;
  approvedImageAssetId?: string;
  approvedImageS3Key?: string;
  aliases?: string[];
  references?: CineLibraryReference[];
  versions?: CineAssetVersion[];
  libraryStatus?: CineLibraryStatus;
  isLocked?: boolean;
  notes?: string;
};

export type CineVoice = {
  id: string;
  name: string;
  characterId?: string;
  description?: string;
  language?: string;
  sampleAssetId?: string;
  sampleS3Key?: string;
  notes?: string;
};

export type CineLookKind = "style" | "lighting" | "photography" | "animation" | "composition" | "texture" | "color" | "framing";

export type CineLookRef = {
  id: string;
  name: string;
  kind: CineLookKind;
  description?: string;
  referenceImageAssetId?: string;
  referenceImageS3Key?: string;
  approvedImageAssetId?: string;
  approvedImageS3Key?: string;
  references?: CineLibraryReference[];
  versions?: CineAssetVersion[];
  libraryStatus?: CineLibraryStatus;
  isLocked?: boolean;
  notes?: string;
};

export type CineGraphicIdentity = {
  logoAssetId?: string;
  logoS3Key?: string;
  lowerThirdNotes?: string;
  titleCardNotes?: string;
};

export type CineUniverseImportKind =
  | "character"
  | "location"
  | "prop"
  | "style"
  | "lighting"
  | "composition"
  | "storyboard";

export type CineUniverseImportDisposition = "new" | "complement" | "discard";

export type CineUniverseImportItem = {
  id: string;
  kind: CineUniverseImportKind;
  name: string;
  description?: string;
  assetId?: string;
  s3Key?: string;
  page?: number;
  /** null = todavía sin revisar. */
  accepted?: boolean | null;
  /** new = ficha nueva. complement = vista de una ficha ya propuesta o existente. discard = no entra. */
  disposition?: CineUniverseImportDisposition;
  /** Ficha del universo a la que se añade la vista. No sustituye su imagen maestra. */
  matchId?: string;
  groupId?: string;
  parentId?: string;
  /** explicit = está escrito junto a la imagen. visual = se deduce de la página. proposal = el usuario aún puede corregirlo. */
  confidence?: "explicit" | "visual" | "proposal";
  /** Cómo se relaciona con una ficha ya existente. No cambia la imagen maestra. */
  relation?: "duplicate" | "complement" | "wardrobe" | "other" | "master_proposal";
  /** Vista observada. Sirve para clasificar la referencia, no para generar otra imagen. */
  view?: string;
  setting?: "interior" | "exterior";
  appearance?: string;
  wardrobe?: string;
  zones?: string[];
  textures?: string[];
  /** La asociación no es bastante fiable y espera al director. */
  review?: boolean;
  /** Ya hay una lectura válida. No se vuelve a enviar salvo un análisis nuevo pedido por el director. */
  analyzed?: boolean;
  provenance?: { document?: string; page?: number; image?: number; x?: number; y?: number; w?: number; h?: number };
};

export type CineUniverseImportProposal = {
  id: string;
  sourceName?: string;
  sourceKind?: "pdf" | "image" | "docx" | "other";
  status: "pending_review" | "applied" | "discarded";
  items: CineUniverseImportItem[];
  createdAt?: string;
  /** Texto explícito del documento. No se aplica si la dirección ya tiene notas, salvo directionAccepted. */
  directionPrompt?: string;
  directionNote?: string;
  directionAccepted?: boolean;
  /** basic = lectura local sin créditos. intelligent = propuesta de visión, todavía sin incorporar. */
  analysis?: "basic" | "intelligent";
  pageNotes?: Array<{ page: number; text: string }>;
  /** Qué entró en la llamada y qué quedó fuera. No dispara otra llamada. */
  visionReport?: {
    analyzed: number;
    omitted: number[];
    characters: string[];
    interiors: string[];
    exteriors: string[];
    props: string[];
    review: number;
    direction?: string;
  };
};

export type CineUniverse = {
  visualDirection?: CineVisualDirection;
  characters: CineCharacter[];
  locations: CineBackground[];
  props: CineProp[];
  voices: CineVoice[];
  lookRefs: CineLookRef[];
  graphicIdentity?: CineGraphicIdentity;
  /** Fotogramas guardados como referencia. No reemplazan la referencia maestra. */
  reusableReferences: CineLibraryReference[];
  continuity?: CineContinuitySettings;
  importProposals?: CineUniverseImportProposal[];
};

export type CineMotionStatus = "pending" | "prepared" | "review" | "confirmed" | "outdated";

export type CineMotionBeat = {
  id: string;
  at: number;
  duration: number;
  action: string;
  gaze?: string;
  gesture?: string;
  objectMotion?: string;
  visualChange?: string;
  /** Imagen de control de este momento. No dispara generación. */
  imageAssetId?: string;
};

export type CineMotionDirection = {
  status: CineMotionStatus;
  instruction: string;
  beats: CineMotionBeat[];
  cameraType?: CineCameraMovementType;
  /** Segundos máximos que el proveedor actual acepta en un clip. La toma sigue siendo un solo plano. */
  segmentLimitSeconds: number;
  segments: Array<{ start: number; end: number }>;
  /** El modelo no ejecuta los tiempos de forma determinista: los interpreta en el prompt. */
  providerNote: string;
  adaptations: string[];
  fingerprint: string;
  confirmedFingerprint?: string;
};

export type CineShot = {
  shotType:
    | "extreme_wide"
    | "wide"
    | "medium"
    | "medium_closeup"
    | "closeup"
    | "extreme_closeup"
    | "detail"
    | "over_shoulder"
    | "pov"
    | "top_shot"
    | "low_angle"
    | "high_angle";
  cameraMovement?: string;
  cameraMovementType?: CineCameraMovementType;
  cameraDescription?: string;
  lensSuggestion?: string;
  lighting?: string;
  mood?: string;
  action?: string;
  durationSeconds?: number;
};

export type CineFrame = {
  id: string;
  role: "single" | "start" | "end";
  prompt: string;
  negativePrompt?: string;
  imageAssetId?: string;
  imageS3Key?: string;
  editedImageAssetId?: string;
  editedImageS3Key?: string;
  approvedImageAssetId?: string;
  approvedImageS3Key?: string;
  status: "draft" | "generating" | "generated" | "edited" | "approved" | "error";
  /** El fotograma del que dependía cambió. La imagen anterior se conserva. */
  outdated?: boolean;
  generatedFromStudio?: boolean;
  versions?: CineAssetVersion[];
  metadata?: {
    generatedFrom: "cine-node";
    cineAssetKind?: "scene-frame";
    cineNodeId: string;
    sceneId: string;
    frameRole: "single" | "start" | "end";
    prompt?: string;
    negativePrompt?: string;
    charactersUsed: string[];
    backgroundUsed?: string;
    brainNodeId?: string;
    visualCapsuleIds?: string[];
    sourceScriptNodeId?: string;
    referenceAssetIds?: string[];
    referenceAssetS3Keys?: string[];
    characterSheetAssetId?: string;
    characterSheetS3Key?: string;
    locationSheetAssetId?: string;
    locationSheetS3Key?: string;
    createdAt?: string;
  };
};

export type CineCharacterContinuitySheet = {
  id: string;
  cineNodeId: string;
  characterIds: string[];
  assetId?: string;
  assetS3Key?: string;
  status: "draft" | "generating" | "ready" | "edited" | "error";
  layout: "single" | "three_columns" | "three_by_two" | "paginated";
  prompt: string;
  negativePrompt?: string;
  editedAssetId?: string;
  editedAssetS3Key?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type CineLocationContinuitySheet = {
  id: string;
  cineNodeId: string;
  backgroundIds: string[];
  assetId?: string;
  assetS3Key?: string;
  status: "draft" | "generating" | "ready" | "edited" | "error";
  layout: "single" | "grid";
  prompt: string;
  negativePrompt?: string;
  editedAssetId?: string;
  editedAssetS3Key?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type CineContinuitySettings = {
  characterSheet?: CineCharacterContinuitySheet;
  locationSheet?: CineLocationContinuitySheet;
  useCharacterSheetForFrames?: boolean;
  useLocationSheetForFrames?: boolean;
};

export type CineVideoPlan = {
  sceneId: string;
  mode: "image_to_video" | "start_end_frames";
  status: "missing_frames" | "ready" | "prepared" | "generating" | "generated" | "error";
  durationSeconds: number;
  aspectRatio: CineAspectRatio;
  singleFrameAssetId?: string;
  singleFrameS3Key?: string;
  startFrameAssetId?: string;
  startFrameS3Key?: string;
  endFrameAssetId?: string;
  endFrameS3Key?: string;
  prompt: string;
  negativePrompt?: string;
  visualAction?: string;
  emotionalIntent?: string;
  cameraMovementType?: CineCameraMovementType;
  cameraDescription?: string;
  cameraPrompt?: string;
  sceneKind?: CineScene["sceneKind"];
  voiceOver?: string;
  visualNotes?: string;
  overlayTextPlan?: {
    texts: string[];
    timingHint?: string;
    shouldRenderInVideo: false;
  };
  voiceoverPlan?: {
    text?: string;
    timingHint?: string;
  };
  characters: string[];
  backgroundId?: string;
  referenceAssetIds: string[];
  referenceAssetS3Keys?: string[];
  videoAssetId?: string;
  videoS3Key?: string;
  videoUrl?: string;
  generatedVideoAssetId?: string;
  generatedVideoS3Key?: string;
  editedVideoAssetId?: string;
  editedVideoS3Key?: string;
  approvedVideoAssetId?: string;
  approvedVideoS3Key?: string;
  videoProvider?: "gemini" | "seedance";
  generatedAt?: string;
  /** Duración que aceptó el modelo. Distinta de `durationSeconds`, que sigue siendo la editorial. */
  generatedDurationSeconds?: number;
  /** Recorte no destructivo dentro del archivo generado. No reescribe el plano. */
  inPointSeconds?: number;
  outPointSeconds?: number;
  segmentIndex?: number;
  segmentCount?: number;
  versions?: CineAssetVersion[];
  errorMessage?: string;
  missingFrames?: Array<"single" | "start" | "end">;
  warnings?: string[];
  startFramePrompt?: string;
  endFramePrompt?: string;
  cameraMovement?: string;
  action?: string;
  mood?: string;
  metadata?: {
    generatedFrom: "cine-node";
    cineNodeId: string;
    sourceScriptNodeId?: string;
    characterSheetAssetId?: string;
    characterSheetS3Key?: string;
    locationSheetAssetId?: string;
    locationSheetS3Key?: string;
    characterAssetIds?: string[];
    characterS3Keys?: string[];
    backgroundAssetId?: string;
    backgroundS3Key?: string;
    frameAssetIds?: string[];
    frameS3Keys?: string[];
    createdAt?: string;
    updatedAt?: string;
  };
};

export type CineMediaListOutputConfig = {
  includeCharacters?: boolean;
  includeBackgrounds?: boolean;
  includeSheets?: boolean;
  includeFrames?: boolean;
  includeVideos?: boolean;
  includeOnlyApprovedVideos?: boolean;
  includePlaceholders?: boolean;
  /** En serie, qué capítulos salen. Ausente = capítulo activo cuando el modo es serie. */
  scope?: CineMediaListScope;
  /** Filtro de paquete. Ausente = paquete completo. */
  package?: CineMediaListPackage;
  includeAudio?: boolean;
};

export type CineMediaListScope = "active_chapter" | "selected_chapters" | "series";

export type CineMediaListPackage = "approved" | "storyboard" | "videos" | "full";

export type CineImageStudioSession = {
  cineNodeId: string;
  nanoNodeId: string;
  kind: "character" | "background" | "frame" | "character_sheet" | "location_sheet";
  characterId?: string;
  backgroundId?: string;
  sceneId?: string;
  frameRole?: "single" | "start" | "end";
  controlIndex?: number;
  prompt: string;
  negativePrompt?: string;
  sourceAssetId?: string;
  sourceS3Key?: string;
  /** Refs BrandKit (logo/galería) para el Image Studio hospedado desde Cine. */
  brandStyleImageUrls?: string[];
  returnTab: "reparto" | "fondos" | "storyboard";
  returnSceneId?: string;
  /** Capítulo que originó la operación. El resultado vuelve aquí aunque el activo haya cambiado. */
  chapterId?: string;
  /** Imagen activa del fotograma al iniciar la operación. Vacío si no había imagen. */
  baselineAssetId?: string;
  /** Si viene informado, el resultado entra en la biblioteca y no pisa la maestra. */
  libraryTarget?: {
    scope: "universe";
    kind: "character" | "location" | "prop" | "look";
    id: string;
    intent: "version" | "complement";
    classification?: string;
  };
  mode: "generate" | "edit";
  metadata?: {
    generatedFrom: "cine-node";
    cineAssetKind:
      | "character"
      | "background"
      | "scene-frame"
      | "character-sheet"
      | "location-sheet";
    cineNodeId: string;
    characterId?: string;
    backgroundId?: string;
    sceneId?: string;
    frameRole?: "single" | "start" | "end";
    charactersUsed?: string[];
    backgroundUsed?: string;
    sourceScriptNodeId?: string;
    brainNodeId?: string;
    visualCapsuleIds?: string[];
    referenceAssetIds?: string[];
    referenceAssetS3Keys?: string[];
    characterSheetAssetId?: string;
    characterSheetS3Key?: string;
    locationSheetAssetId?: string;
    locationSheetS3Key?: string;
    createdAt?: string;
  };
};

export type CineImageStudioResult = {
  assetId?: string;
  s3Key?: string;
  originalAssetId?: string;
  promptUsed?: string;
  negativePromptUsed?: string;
  mode: "generate" | "edit";
};

export type CineScene = {
  id: string;
  order: number;
  title: string;
  sourceText: string;
  visualSummary: string;
  voiceOver?: string;
  onScreenText?: string[];
  visualNotes?: string;
  durationSeconds?: number;
  sceneKind?: "present" | "flashback" | "memory" | "other";
  visualOverride?: {
    visualStyle?: CineVisualStyle;
    colorGrading?: CineColorGrading;
    lightingStyle?: CineLightingStyle;
  };
  characters: string[];
  backgroundId?: string;
  propIds?: string[];
  voiceId?: string;
  shot: CineShot;
  framesMode: "single" | "start_end";
  frames: {
    single?: CineFrame;
    start?: CineFrame;
    end?: CineFrame;
    /** Puntos de control intermedios. No sustituyen al fotograma único, inicial o final. */
    controls?: CineFrame[];
  };
  continuity?: CineShotContinuity;
  /** Dirección temporal del plano. No genera vídeo. */
  motion?: CineMotionDirection;
  /** Versiones de referencias usadas al producir este plano. No siguen a la maestra si esa cambia. */
  pinnedReferences?: CinePinnedReference[];
  /** Referencias elegidas para generar este plano. El inspector puede quitar las que no son imprescindibles. */
  referencePlan?: CineReferencePick[];
  /** Esquema importado del documento. No sustituye al fotograma. */
  compositionPanel?: CineCompositionPanel;
  /** Fuera del tablero, conservando fotogramas y versiones. */
  archived?: boolean;
  video?: CineVideoPlan;
  /** Tramos generados cuando la duración editorial no cabe en un solo clip. */
  videoSegments?: CineVideoPlan[];
  approvals?: CineApprovals;
  /** El vídeo sigue guardado, pero su fotograma de referencia ya no es el que se aprobó. */
  videoOutdated?: boolean;
  /** Número de plano del documento. No cambia al reordenar la planificación. */
  scriptShotKey?: string;
  document?: CineShotDocument;
  status:
    | "draft"
    | "ready_to_generate"
    | "frame_generated"
    | "frames_generated"
    | "edited"
    | "approved"
    | "ready_for_video";
};

export type CineAnalysisResult = {
  logline?: string;
  summary?: string;
  tone?: string;
  visualStyle?: string;
  suggestedMode?: CineMode;
  characters: Partial<CineCharacter>[];
  backgrounds: Partial<CineBackground>[];
  scenes: Partial<CineScene>[];
};

export type CineScriptSourceKind = "text" | "markdown" | "pdf" | "docx" | "image" | "connected";

export type CineScriptMode = "literary" | "technical" | "mixed";

export type CineFieldProvenance = "original" | "derived" | "proposal";

/** Lo que el documento decía de un plano. El texto original se conserva aunque Cine aún no tenga un control para ello. */
export type CineShotDocument = {
  originalShotNumber?: string;
  page?: number;
  timecodeIn?: string;
  timecodeOut?: string;
  framing?: string;
  angle?: string;
  lens?: string;
  locationZone?: string;
  /** El usuario eligió este decorado. Preparar no lo sustituye. */
  placeLocked?: boolean;
  /** El usuario eligió quién está en cuadro. Preparar no lo reescribe. */
  castLocked?: boolean;
  expression?: string;
  dialogue?: string;
  speaker?: string;
  music?: string;
  soundEffects?: string;
  transition?: string;
  postNotes?: string;
  incompleteFields?: string[];
  provenance?: Partial<Record<string, CineFieldProvenance>>;
};

export type CineAssociationStatus = "resolved" | "doubtful" | "absent";

export type CineAssociation = {
  id: string;
  mention: string;
  kind: "character" | "location" | "zone" | "prop" | "voice" | "reference";
  status: CineAssociationStatus;
  entityId?: string;
  sceneIds: string[];
  indispensable: boolean;
  note?: string;
};

export type CineScriptPage = {
  index: number;
  text: string;
  table?: string[][];
  imageAssetId?: string;
  illegible?: boolean;
};

export type CineScriptDocument = {
  id: string;
  name?: string;
  sourceKind: CineScriptSourceKind;
  origin?: string;
  extractedText: string;
  pages: CineScriptPage[];
  needsVisualAnalysis?: boolean;
  /** PDF ya subido. Sin esta clave no hay lectura visual: el escaneo existente exige un archivo en almacenamiento. */
  stagedS3Key?: string;
  importedAt?: string;
  /** Viñetas recortadas en local. No son fotogramas. */
  compositionPanels?: CineCompositionPanel[];
};

export type CineTimingIssue = {
  kind: "overlap" | "gap" | "duplicate" | "incomplete" | "duration_mismatch" | "declared_total" | "speech";
  shot?: string;
  message: string;
};

export type CineAudioAsset = {
  id: string;
  title?: string;
  assetId?: string;
  s3Key?: string;
  mimeType?: string;
  durationSeconds?: number;
  characterId?: string;
  voiceId?: string;
};

export type CineVoiceTrack = {
  id: string;
  voiceId?: string;
  characterId?: string;
  audioAssetId?: string;
  text?: string;
  language?: string;
  sceneId?: string;
  offsetSeconds?: number;
  durationSeconds?: number;
};

export type CinePostNoteKind = "title" | "logo" | "music" | "ambience" | "sfx" | "opening" | "closing" | "other";

export type CinePostNote = {
  id: string;
  kind: CinePostNoteKind;
  text: string;
  sceneId?: string;
};

export type CineUnresolvedMention = {
  id: string;
  kind: "character" | "location" | "prop";
  name: string;
  sceneIds: string[];
};

export type CineChapter = {
  id: string;
  order: number;
  title: string;
  description?: string;
  /** El guion cambió después del último análisis. No se reanaliza solo. */
  planningStale?: boolean;
  /** Planificación anterior, recuperable si un análisis nuevo no encaja. */
  planArchive?: CineScene[];
  script: {
    text: string;
    sourceName?: string;
    sourceKind: CineScriptSourceKind;
    scriptMode: CineScriptMode;
  };
  targetDurationSeconds?: number;
  status: CineStatus;
  scenes: CineScene[];
  voiceTracks: CineVoiceTrack[];
  audioAssets: CineAudioAsset[];
  postNotes: CinePostNote[];
  unresolvedMentions: CineUnresolvedMention[];
  /** Asociación con el universo: resuelta, dudosa o ausente. No crea recursos. */
  associations?: CineAssociation[];
  documents?: CineScriptDocument[];
  activeDocumentId?: string;
  /** Una importación nueva no sustituye un guion cuya planificación ya está aprobada. */
  pendingDocumentId?: string;
  timing?: CineTimingIssue[];
  /** La correspondencia con la planificación anterior no es fiable. */
  planningReview?: "ready" | "needs_user_match";
  proposedScenes?: CineScene[];
  declaredDurationSeconds?: number;
  approvals: CineApprovals;
  pinnedReferences: CinePinnedReference[];
};

export type CineBatchTarget = {
  id: string;
  kind: "frame" | "video";
  chapterId?: string;
  sceneId: string;
  /** Si ya está aprobado, una reanudación no lo vuelve a generar. */
  approved: boolean;
};

export type CineBatchQueue = {
  status: "idle" | "running" | "paused" | "stopped" | "error";
  targets: CineBatchTarget[];
  cursor: number;
  errorMessage?: string;
};

export type CineNodeData = {
  label?: string;
  productionMode?: CineProductionMode;
  /** Presente solo mientras un nodo nuevo no ha elegido individual o serie. */
  productionChoice?: "pending";
  seriesTitle?: string;
  seriesDescription?: string;
  /** Portada elegida por el usuario. No se genera sola. */
  coverAssetId?: string;
  studioPlace?: {
    screen: "home" | "chapter" | "direction" | "characters" | "locations" | "props" | "voices" | "references" | "import";
    chapterId?: string;
    surface?: "script" | "storyboard" | "video";
  };
  sourceScript?: {
    nodeId?: string;
    text: string;
    title?: string;
  };
  manualScript?: string;
  mode: CineMode;
  status: CineStatus;
  visualDirection: CineVisualDirection;
  detected?: CineAnalysisResult;
  characters: CineCharacter[];
  backgrounds: CineBackground[];
  scenes: CineScene[];
  continuity?: CineContinuitySettings;
  mediaListOutputConfig?: CineMediaListOutputConfig;
  universe?: CineUniverse;
  chapters?: CineChapter[];
  activeChapterId?: string;
  selectedChapterIds?: string[];
  batchQueue?: CineBatchQueue;
  selectedSceneId?: string;
  value?: string;
  metadata?: {
    brainNodeId?: string;
    sourceScriptNodeId?: string;
    createdAt?: string;
    updatedAt?: string;
  };
};

export const CINE_MODE_LABELS: Record<CineMode, string> = {
  short_film: "Cortometraje",
  advertising: "Spot publicitario",
  fashion_film: "Fashion film",
  documentary: "Documental",
  product_video: "Producto",
  music_video: "Videoclip",
  brand_story: "Brand story",
  social_video: "Social video",
};

export const CINE_VISUAL_STYLE_LABELS: Record<CineVisualStyle, string> = {
  naturalistic_realistic: "Naturalista / Realista",
  commercial_cinematic: "Cinemático comercial",
  black_white_noir: "Blanco y negro / Noir",
  animation_cartoon: "Animación / Dibujos",
  retro_vintage: "Retro / Vintage",
  futuristic_sci_fi: "Futurista / Sci-Fi",
  surreal_dreamlike: "Surrealista / Onírico",
  raw_documentary: "Documental crudo",
};

export const CINE_COLOR_GRADING_LABELS: Record<CineColorGrading, string> = {
  teal_orange: "Teal & Orange",
  golden_hour_warm: "Golden Hour / Warm",
  cool_blue_desaturated: "Cool Blue / Desaturated",
  pastel_soft_film: "Pastel / Soft Film",
  high_contrast_crunchy: "High Contrast / Crunchy",
  film_emulation_kodak_fuji: "Film Emulation",
  vibrant_commercial_pop: "Vibrant / Commercial Pop",
  bleach_bypass: "Bleach Bypass",
  low_contrast_fade_matte: "Low Contrast / Matte",
  monochrome_color_cast: "Monochrome Color Cast",
};

export const CINE_LIGHTING_STYLE_LABELS: Record<CineLightingStyle, string> = {
  normal: "Normal",
  dark: "Oscura",
  bright: "Clara",
};

export const CINE_STATUS_LABELS: Record<CineStatus, string> = {
  empty: "Sin guion",
  script_received: "Guion recibido",
  analyzed: "Guion analizado",
  characters_ready: "Reparto listo",
  backgrounds_ready: "Fondos listos",
  storyboard_ready: "Storyboard creado",
  frames_ready: "Frames listos",
  ready_for_video: "Listo para video",
};

export const CINE_SHOT_LABELS: Record<CineShot["shotType"], string> = {
  extreme_wide: "Gran plano general",
  wide: "Plano general",
  medium: "Plano medio",
  medium_closeup: "Plano medio corto",
  closeup: "Primer plano",
  extreme_closeup: "Plano detalle extremo",
  detail: "Detalle",
  over_shoulder: "Sobre hombro",
  pov: "Punto de vista",
  top_shot: "Cenital",
  low_angle: "Contrapicado",
  high_angle: "Picado",
};

export function makeCineId(prefix = "cine"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyCineNodeData(now = new Date().toISOString()): CineNodeData {
  return {
    label: "Cine",
    manualScript: "",
    productionMode: "single",
    mode: "short_film",
    status: "empty",
    visualDirection: {
      mode: "short_film",
      aspectRatio: "16:9",
      realismLevel: "realistic",
      visualStyle: "naturalistic_realistic",
      colorGrading: "film_emulation_kodak_fuji",
      lightingStyle: "normal",
      globalStylePrompt: "",
      tone: "cinematografico, sobrio y visual",
      pacing: "claro y narrativo",
      colorPalette: [],
      cameraStyle: "camara cinematografica natural",
      useBrain: true,
      visualCapsuleIds: [],
    },
    characters: [],
    backgrounds: [],
    scenes: [],
	    continuity: {
	      useCharacterSheetForFrames: true,
	      useLocationSheetForFrames: true,
	    },
	    mediaListOutputConfig: {
	      includeCharacters: false,
	      includeBackgrounds: false,
	      includeSheets: true,
	      includeFrames: true,
	      includeVideos: true,
	      includeOnlyApprovedVideos: false,
	      includePlaceholders: true,
	    },
	    value: "",
    metadata: {
      createdAt: now,
      updatedAt: now,
    },
  };
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
}

function asString(raw: unknown, fallback = ""): string {
  return typeof raw === "string" ? raw : fallback;
}

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean);
}

function isCineCameraMovementType(raw: unknown): raw is CineCameraMovementType {
  return typeof raw === "string" && raw in CINE_CAMERA_MOVEMENT_LABELS;
}

function isCineVisualStyle(raw: unknown): raw is CineVisualStyle {
  return typeof raw === "string" && raw in CINE_VISUAL_STYLE_LABELS;
}

function isCineColorGrading(raw: unknown): raw is CineColorGrading {
  return typeof raw === "string" && raw in CINE_COLOR_GRADING_LABELS;
}

function isCineLightingStyle(raw: unknown): raw is CineLightingStyle {
  return typeof raw === "string" && raw in CINE_LIGHTING_STYLE_LABELS;
}

function normalizeCharacterSheet(raw: unknown): CineCharacterContinuitySheet | undefined {
  const row = asRecord(raw);
  const id = asString(row.id);
  const prompt = asString(row.prompt);
  const assetId = asString(row.assetId) || undefined;
  const assetS3Key = asString(row.assetS3Key) || undefined;
  const editedAssetId = asString(row.editedAssetId) || undefined;
  const editedAssetS3Key = asString(row.editedAssetS3Key) || undefined;
  if (!id && !prompt && !assetId && !editedAssetId) return undefined;
  return {
    id: id || makeCineId("cine_character_sheet"),
    cineNodeId: asString(row.cineNodeId),
    characterIds: asStringArray(row.characterIds),
    assetId,
    assetS3Key,
    status: ["draft", "generating", "ready", "edited", "error"].includes(asString(row.status))
      ? (row.status as CineCharacterContinuitySheet["status"])
      : assetId || editedAssetId ? "ready" : "draft",
    layout: ["single", "three_columns", "three_by_two", "paginated"].includes(asString(row.layout))
      ? (row.layout as CineCharacterContinuitySheet["layout"])
      : "single",
    prompt,
    negativePrompt: asString(row.negativePrompt) || undefined,
    editedAssetId,
    editedAssetS3Key,
    createdAt: asString(row.createdAt) || undefined,
    updatedAt: asString(row.updatedAt) || undefined,
  };
}

function normalizeLocationSheet(raw: unknown): CineLocationContinuitySheet | undefined {
  const row = asRecord(raw);
  const id = asString(row.id);
  const prompt = asString(row.prompt);
  const assetId = asString(row.assetId) || undefined;
  const assetS3Key = asString(row.assetS3Key) || undefined;
  const editedAssetId = asString(row.editedAssetId) || undefined;
  const editedAssetS3Key = asString(row.editedAssetS3Key) || undefined;
  if (!id && !prompt && !assetId && !editedAssetId) return undefined;
  return {
    id: id || makeCineId("cine_location_sheet"),
    cineNodeId: asString(row.cineNodeId),
    backgroundIds: asStringArray(row.backgroundIds),
    assetId,
    assetS3Key,
    status: ["draft", "generating", "ready", "edited", "error"].includes(asString(row.status))
      ? (row.status as CineLocationContinuitySheet["status"])
      : assetId || editedAssetId ? "ready" : "draft",
    layout: ["single", "grid"].includes(asString(row.layout))
      ? (row.layout as CineLocationContinuitySheet["layout"])
      : "grid",
    prompt,
    negativePrompt: asString(row.negativePrompt) || undefined,
    editedAssetId,
    editedAssetS3Key,
    createdAt: asString(row.createdAt) || undefined,
    updatedAt: asString(row.updatedAt) || undefined,
  };
}

function normalizeFrame(raw: unknown, fallbackRole: CineFrame["role"]): CineFrame | undefined {
  const row = asRecord(raw);
  const prompt = asString(row.prompt);
  const id = asString(row.id, makeCineId("cine_frame"));
  const status = ["draft", "generating", "generated", "edited", "approved", "error"].includes(asString(row.status))
    ? (row.status as CineFrame["status"])
    : "draft";
  if (!prompt && !asString(row.imageAssetId) && !asString(row.editedImageAssetId) && !asString(row.approvedImageAssetId) && !(normalizeAssetVersions(row.versions)?.length)) return undefined;
  return {
    id,
    role: (row.role === "single" || row.role === "start" || row.role === "end") ? row.role : fallbackRole,
    prompt,
    negativePrompt: asString(row.negativePrompt),
    imageAssetId: asString(row.imageAssetId) || undefined,
    imageS3Key: asString(row.imageS3Key) || undefined,
    editedImageAssetId: asString(row.editedImageAssetId) || undefined,
    editedImageS3Key: asString(row.editedImageS3Key) || undefined,
    approvedImageAssetId: asString(row.approvedImageAssetId) || undefined,
    approvedImageS3Key: asString(row.approvedImageS3Key) || undefined,
    status,
    ...(row.outdated === true ? { outdated: true } : {}),
    generatedFromStudio: Boolean(row.generatedFromStudio),
    ...libraryVersions(row),
    metadata: asRecord(row.metadata) as CineFrame["metadata"],
  };
}

function libraryVersions(row: Record<string, unknown>): { versions?: CineAssetVersion[] } {
  const versions = normalizeAssetVersions(row.versions);
  return versions ? { versions } : {};
}

function normalizeAssetVersions(raw: unknown): CineAssetVersion[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((item): CineAssetVersion[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    if (!id) return [];
    const source = asString(row.source);
    return [{
      id,
      assetId: asString(row.assetId) || undefined,
      s3Key: asString(row.s3Key) || undefined,
      source: (["generate", "edit", "import", "restore"].includes(source) ? source : "import") as CineAssetVersionSource,
      note: asString(row.note) || undefined,
      createdAt: asString(row.createdAt) || undefined,
      generatedDurationSeconds: typeof row.generatedDurationSeconds === "number" ? row.generatedDurationSeconds : undefined,
    }];
  });
}

const LIBRARY_REFERENCE_ROLES = new Set<CineLibraryReferenceRole>([
  "master", "extra", "style", "lighting", "composition", "storyboard", "saved_frame",
]);

function normalizeLibraryReferences(raw: unknown): CineLibraryReference[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((item): CineLibraryReference[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    if (!id) return [];
    const role = asString(row.role);
    const origin = asRecord(row.origin);
    const originValue = {
      chapterId: asString(origin.chapterId) || undefined,
      sceneId: asString(origin.sceneId) || undefined,
      frameId: asString(origin.frameId) || undefined,
      characterIds: asStringArray(origin.characterIds),
      locationId: asString(origin.locationId) || undefined,
    };
    return [{
      id,
      assetId: asString(row.assetId) || undefined,
      s3Key: asString(row.s3Key) || undefined,
      role: LIBRARY_REFERENCE_ROLES.has(role as CineLibraryReferenceRole) ? role as CineLibraryReferenceRole : "extra",
      note: asString(row.note) || undefined,
      classification: asString(row.classification) || undefined,
      versionId: asString(row.versionId) || undefined,
      origin: originValue.chapterId || originValue.sceneId || originValue.frameId || originValue.locationId || originValue.characterIds.length
        ? originValue
        : undefined,
      createdAt: asString(row.createdAt) || undefined,
    }];
  });
}

function libraryIdentity(row: Record<string, unknown>): Pick<CineCharacter, "aliases" | "references" | "versions" | "libraryStatus"> {
  const libraryStatus = asString(row.libraryStatus);
  const identity: Pick<CineCharacter, "aliases" | "references" | "versions" | "libraryStatus"> = {};
  if (row.aliases !== undefined) identity.aliases = asStringArray(row.aliases);
  if (row.references !== undefined) identity.references = normalizeLibraryReferences(row.references) ?? [];
  if (row.versions !== undefined) identity.versions = normalizeAssetVersions(row.versions) ?? [];
  if (libraryStatus === "draft" || libraryStatus === "generated" || libraryStatus === "approved" || libraryStatus === "locked") {
    identity.libraryStatus = libraryStatus;
  }
  return identity;
}

function normalizeContinuityMoment(raw: unknown): CineContinuityMoment | undefined {
  const row = asRecord(raw);
  if (!Object.keys(row).length) return undefined;
  const characterPlacements = Array.isArray(row.characterPlacements)
    ? row.characterPlacements.flatMap((item) => {
        const placement = asRecord(item);
        const characterId = asString(placement.characterId);
        if (!characterId) return [];
        return [{
          characterId,
          position: asString(placement.position) || undefined,
          wardrobe: asString(placement.wardrobe) || undefined,
          expression: asString(placement.expression) || undefined,
          gaze: asString(placement.gaze) || undefined,
        }];
      })
    : undefined;
  const propPlacements = Array.isArray(row.propPlacements)
    ? row.propPlacements.flatMap((item) => {
        const placement = asRecord(item);
        const propId = asString(placement.propId);
        if (!propId) return [];
        return [{
          propId,
          position: asString(placement.position) || undefined,
          state: asString(placement.state) || undefined,
        }];
      })
    : undefined;
  const moment: CineContinuityMoment = {
    characterPlacements,
    propPlacements,
    lighting: asString(row.lighting) || undefined,
    spatialOrientation: asString(row.spatialOrientation) || undefined,
    actionState: asString(row.actionState) || undefined,
  };
  if (!moment.characterPlacements?.length && !moment.propPlacements?.length && !moment.lighting && !moment.spatialOrientation && !moment.actionState) {
    return undefined;
  }
  return moment;
}

function normalizeShotContinuity(raw: unknown): CineShotContinuity | undefined {
  const row = asRecord(raw);
  const start = normalizeContinuityMoment(row.start);
  const end = normalizeContinuityMoment(row.end);
  const link = asString(row.link);
  const doubts = asStringArray(row.doubts);
  const proposal = asString(row.proposal) || undefined;
  const known = link === "direct" || link === "scene_change" || link === "time_jump" || link === "new_action";
  if (!start && !end && !known && !doubts.length && !proposal) return undefined;
  return {
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
    ...(known ? { link: link as CineShotContinuity["link"] } : {}),
    ...(doubts.length ? { doubts } : {}),
    ...(proposal ? { proposal } : {}),
  };
}

function normalizeMotion(raw: unknown): CineMotionDirection | undefined {
  const row = asRecord(raw);
  const instruction = asString(row.instruction);
  const beats = Array.isArray(row.beats) ? row.beats.flatMap((item): CineMotionBeat[] => {
    const beat = asRecord(item);
    const action = asString(beat.action);
    if (!action || typeof beat.at !== "number" || typeof beat.duration !== "number") return [];
    return [{
      id: asString(beat.id, makeCineId("cine_motion")),
      at: beat.at,
      duration: beat.duration,
      action,
      ...(asString(beat.gaze) ? { gaze: asString(beat.gaze) } : {}),
      ...(asString(beat.gesture) ? { gesture: asString(beat.gesture) } : {}),
      ...(asString(beat.objectMotion) ? { objectMotion: asString(beat.objectMotion) } : {}),
      ...(asString(beat.visualChange) ? { visualChange: asString(beat.visualChange) } : {}),
      ...(asString(beat.imageAssetId) ? { imageAssetId: asString(beat.imageAssetId) } : {}),
    }];
  }) : [];
  if (!instruction && !beats.length) return undefined;
  const status = asString(row.status);
  const known = status === "pending" || status === "prepared" || status === "review" || status === "confirmed" || status === "outdated";
  const segments = Array.isArray(row.segments) ? row.segments.flatMap((item) => {
    const segment = asRecord(item);
    return typeof segment.start === "number" && typeof segment.end === "number" ? [{ start: segment.start, end: segment.end }] : [];
  }) : [];
  return {
    status: known ? status as CineMotionStatus : "prepared",
    instruction,
    beats,
    ...(isCineCameraMovementType(row.cameraType) ? { cameraType: row.cameraType } : {}),
    segmentLimitSeconds: typeof row.segmentLimitSeconds === "number" ? row.segmentLimitSeconds : 8,
    segments,
    providerNote: asString(row.providerNote),
    adaptations: asStringArray(row.adaptations),
    fingerprint: asString(row.fingerprint),
    ...(asString(row.confirmedFingerprint) ? { confirmedFingerprint: asString(row.confirmedFingerprint) } : {}),
  };
}

function normalizeReferencePlan(raw: unknown): CineReferencePick[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const picks = raw.flatMap((item): CineReferencePick[] => {
    const row = asRecord(item);
    const entityId = asString(row.entityId);
    const label = asString(row.label);
    const entityKind = asString(row.entityKind);
    if (!entityId || !label) return [];
    if (!["character", "location", "prop", "frame", "look", "reusable"].includes(entityKind)) return [];
    return [{
      entityId,
      entityKind: entityKind as CineReferencePick["entityKind"],
      assetId: asString(row.assetId) || undefined,
      versionId: asString(row.versionId) || undefined,
      label,
      reason: asString(row.reason),
      required: row.required === true,
      included: row.included !== false,
    }];
  });
  return picks.length ? picks : undefined;
}

function normalizeApprovals(raw: unknown): CineApprovals | undefined {
  const row = asRecord(raw);
  const read = (key: "planning" | "frames" | "video"): CineApprovalState | undefined => {
    const value = asString(row[key]);
    return value === "pending" || value === "approved" ? value : undefined;
  };
  const approvals = { planning: read("planning"), frames: read("frames"), video: read("video") };
  if (!approvals.planning && !approvals.frames && !approvals.video) return undefined;
  return approvals;
}

function normalizePinnedReferences(raw: unknown): CinePinnedReference[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((item): CinePinnedReference[] => {
    const row = asRecord(item);
    const entityId = asString(row.entityId);
    const versionId = asString(row.versionId);
    const entityKind = asString(row.entityKind);
    if (!entityId || !versionId) return [];
    if (!["character", "location", "prop", "look", "reusable", "frame"].includes(entityKind)) return [];
    return [{ entityId, versionId, entityKind: entityKind as CinePinnedReference["entityKind"] }];
  });
}

function normalizeVideoPlan(raw: unknown): CineVideoPlan {
  const row = asRecord(raw);
  const versions = normalizeAssetVersions(row.versions);
  const generatedDurationSeconds = typeof row.generatedDurationSeconds === "number" ? row.generatedDurationSeconds : undefined;
  return {
    ...(row as CineVideoPlan),
    ...(versions ? { versions } : {}),
    ...(generatedDurationSeconds !== undefined ? { generatedDurationSeconds } : {}),
    ...(typeof row.inPointSeconds === "number" ? { inPointSeconds: row.inPointSeconds } : {}),
    ...(typeof row.outPointSeconds === "number" ? { outPointSeconds: row.outPointSeconds } : {}),
    ...(typeof row.segmentIndex === "number" ? { segmentIndex: row.segmentIndex } : {}),
    ...(typeof row.segmentCount === "number" ? { segmentCount: row.segmentCount } : {}),
  };
}

function normalizeIdentityVariants(raw: unknown): CineIdentityVariant[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): CineIdentityVariant[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    const name = asString(row.name);
    if (!id || !name) return [];
    return [{ id, name, wardrobe: asString(row.wardrobe) || undefined, note: asString(row.note) || undefined }];
  });
}

function normalizeLocationZones(raw: unknown): CineLocationZone[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): CineLocationZone[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    const name = asString(row.name);
    if (!id || !name) return [];
    return [{ id, name, note: asString(row.note) || undefined }];
  });
}

function normalizeProps(raw: unknown): CineProp[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    const row = asRecord(item);
    return {
      id: asString(row.id, makeCineId("cine_prop")),
      name: asString(row.name, `Atrezo ${index + 1}`),
      description: asString(row.description),
      visualPrompt: asString(row.visualPrompt),
      negativePrompt: asString(row.negativePrompt) || undefined,
      notes: asString(row.notes) || undefined,
      material: asString(row.material) || undefined,
      color: asString(row.color) || undefined,
      relativeScale: asString(row.relativeScale) || undefined,
      characterId: asString(row.characterId) || undefined,
      locationId: asString(row.locationId) || undefined,
      referenceImageAssetId: asString(row.referenceImageAssetId) || undefined,
      referenceImageS3Key: asString(row.referenceImageS3Key) || undefined,
      approvedImageAssetId: asString(row.approvedImageAssetId) || undefined,
      approvedImageS3Key: asString(row.approvedImageS3Key) || undefined,
      isLocked: Boolean(row.isLocked),
      ...libraryIdentity(row),
    };
  });
}

function normalizeVoices(raw: unknown): CineVoice[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    const row = asRecord(item);
    return {
      id: asString(row.id, makeCineId("cine_voice")),
      name: asString(row.name, `Voz ${index + 1}`),
      characterId: asString(row.characterId) || undefined,
      description: asString(row.description) || undefined,
      language: asString(row.language) || undefined,
      sampleAssetId: asString(row.sampleAssetId) || undefined,
      sampleS3Key: asString(row.sampleS3Key) || undefined,
      notes: asString(row.notes) || undefined,
    };
  });
}

function normalizeLookRefs(raw: unknown): CineLookRef[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set<CineLookKind>(["style", "lighting", "photography", "animation", "composition", "texture", "color", "framing"]);
  return raw.map((item, index) => {
    const row = asRecord(item);
    const kind = asString(row.kind);
    return {
      id: asString(row.id, makeCineId("cine_look")),
      name: asString(row.name, `Referencia ${index + 1}`),
      kind: kinds.has(kind as CineLookKind) ? kind as CineLookKind : "style",
      description: asString(row.description) || undefined,
      referenceImageAssetId: asString(row.referenceImageAssetId) || undefined,
      referenceImageS3Key: asString(row.referenceImageS3Key) || undefined,
      approvedImageAssetId: asString(row.approvedImageAssetId) || undefined,
      approvedImageS3Key: asString(row.approvedImageS3Key) || undefined,
      notes: asString(row.notes) || undefined,
      isLocked: Boolean(row.isLocked),
      ...libraryIdentity(row),
    };
  });
}

function normalizeGraphicIdentity(raw: unknown): CineGraphicIdentity | undefined {
  const row = asRecord(raw);
  const identity: CineGraphicIdentity = {
    logoAssetId: asString(row.logoAssetId) || undefined,
    logoS3Key: asString(row.logoS3Key) || undefined,
    lowerThirdNotes: asString(row.lowerThirdNotes) || undefined,
    titleCardNotes: asString(row.titleCardNotes) || undefined,
  };
  if (!identity.logoAssetId && !identity.logoS3Key && !identity.lowerThirdNotes && !identity.titleCardNotes) return undefined;
  return identity;
}

function normalizeImportProposals(raw: unknown): CineUniverseImportProposal[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const kinds = new Set<CineUniverseImportKind>(["character", "location", "prop", "style", "lighting", "composition", "storyboard"]);
  return raw.map((item, index) => {
    const row = asRecord(item);
    const status = asString(row.status);
    const sourceKind = asString(row.sourceKind);
    const items = Array.isArray(row.items) ? row.items.flatMap((entry, entryIndex): CineUniverseImportItem[] => {
      const proposal = asRecord(entry);
      const id = asString(proposal.id);
      const kind = asString(proposal.kind);
      if (!id || !kinds.has(kind as CineUniverseImportKind)) return [];
      const disposition = asString(proposal.disposition);
      const confidence = asString(proposal.confidence);
      const provenance = asRecord(proposal.provenance);
      return [{
        id,
        kind: kind as CineUniverseImportKind,
        name: asString(proposal.name, `Recurso ${entryIndex + 1}`),
        description: asString(proposal.description) || undefined,
        assetId: asString(proposal.assetId) || undefined,
        s3Key: asString(proposal.s3Key) || undefined,
        page: typeof proposal.page === "number" ? proposal.page : undefined,
        accepted: typeof proposal.accepted === "boolean" ? proposal.accepted : null,
        ...(disposition === "new" || disposition === "complement" || disposition === "discard" ? { disposition } : {}),
        ...(asString(proposal.matchId) ? { matchId: asString(proposal.matchId) } : {}),
        ...(asString(proposal.groupId) ? { groupId: asString(proposal.groupId) } : {}),
        ...(asString(proposal.parentId) ? { parentId: asString(proposal.parentId) } : {}),
        ...(confidence === "explicit" || confidence === "visual" || confidence === "proposal" ? { confidence } : {}),
        ...(asString(proposal.relation) === "duplicate" || asString(proposal.relation) === "complement" || asString(proposal.relation) === "wardrobe" || asString(proposal.relation) === "other" || asString(proposal.relation) === "master_proposal" ? { relation: asString(proposal.relation) as CineUniverseImportItem["relation"] } : {}),
        ...(asString(proposal.view) ? { view: asString(proposal.view) } : {}),
        ...(asString(proposal.setting) === "interior" || asString(proposal.setting) === "exterior" ? { setting: asString(proposal.setting) as CineUniverseImportItem["setting"] } : {}),
        ...(asString(proposal.appearance) ? { appearance: asString(proposal.appearance) } : {}),
        ...(asString(proposal.wardrobe) ? { wardrobe: asString(proposal.wardrobe) } : {}),
        ...(asStringArray(proposal.zones).length ? { zones: asStringArray(proposal.zones) } : {}),
        ...(asStringArray(proposal.textures).length ? { textures: asStringArray(proposal.textures) } : {}),
        ...(proposal.review === true ? { review: true } : {}),
        ...(proposal.analyzed === true ? { analyzed: true } : {}),
        ...(Object.keys(provenance).length ? {
          provenance: {
            document: asString(provenance.document) || undefined,
            page: typeof provenance.page === "number" ? provenance.page : undefined,
            image: typeof provenance.image === "number" ? provenance.image : undefined,
            x: typeof provenance.x === "number" ? provenance.x : undefined,
            y: typeof provenance.y === "number" ? provenance.y : undefined,
            w: typeof provenance.w === "number" ? provenance.w : undefined,
            h: typeof provenance.h === "number" ? provenance.h : undefined,
          },
        } : {}),
      }];
    }) : [];
    return {
      id: asString(row.id, makeCineId("cine_import")),
      sourceName: asString(row.sourceName) || undefined,
      sourceKind: sourceKind === "pdf" || sourceKind === "image" || sourceKind === "docx" || sourceKind === "other" ? sourceKind : undefined,
      status: status === "applied" || status === "discarded" || status === "pending_review" ? status : "pending_review",
      items,
      createdAt: asString(row.createdAt) || undefined,
      ...(asString(row.directionPrompt) ? { directionPrompt: asString(row.directionPrompt) } : {}),
      ...(asString(row.directionNote) ? { directionNote: asString(row.directionNote) } : {}),
      ...(typeof row.directionAccepted === "boolean" ? { directionAccepted: row.directionAccepted } : {}),
      ...(asString(row.analysis) === "basic" || asString(row.analysis) === "intelligent" ? { analysis: asString(row.analysis) as CineUniverseImportProposal["analysis"] } : {}),
      ...(row.visionReport && typeof row.visionReport === "object" ? {
        visionReport: {
          analyzed: typeof asRecord(row.visionReport).analyzed === "number" ? asRecord(row.visionReport).analyzed as number : 0,
          omitted: Array.isArray(asRecord(row.visionReport).omitted) ? (asRecord(row.visionReport).omitted as unknown[]).filter((item): item is number => typeof item === "number") : [],
          characters: asStringArray(asRecord(row.visionReport).characters),
          interiors: asStringArray(asRecord(row.visionReport).interiors),
          exteriors: asStringArray(asRecord(row.visionReport).exteriors),
          props: asStringArray(asRecord(row.visionReport).props),
          review: typeof asRecord(row.visionReport).review === "number" ? asRecord(row.visionReport).review as number : 0,
          ...(asString(asRecord(row.visionReport).direction) ? { direction: asString(asRecord(row.visionReport).direction) } : {}),
        },
      } : {}),
      ...(Array.isArray(row.pageNotes) ? {
        pageNotes: row.pageNotes.flatMap((entry) => {
          const note = asRecord(entry);
          const text = asString(note.text);
          return typeof note.page === "number" && text ? [{ page: note.page, text }] : [];
        }),
      } : {}),
    };
  });
}

function normalizeUniverse(raw: unknown): CineUniverse | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = asRecord(raw);
  const nested = normalizeCineData({
    characters: row.characters,
    backgrounds: row.locations,
    visualDirection: row.visualDirection,
  });
  const continuityRaw = asRecord(row.continuity);
  const hasContinuity = row.continuity !== undefined && row.continuity !== null;
  return {
    visualDirection: row.visualDirection ? nested.visualDirection : undefined,
    characters: nested.characters,
    locations: nested.backgrounds,
    props: normalizeProps(row.props),
    voices: normalizeVoices(row.voices),
    lookRefs: normalizeLookRefs(row.lookRefs),
    graphicIdentity: normalizeGraphicIdentity(row.graphicIdentity),
    reusableReferences: normalizeLibraryReferences(row.reusableReferences) ?? [],
    continuity: hasContinuity ? {
      characterSheet: normalizeCharacterSheet(continuityRaw.characterSheet),
      locationSheet: normalizeLocationSheet(continuityRaw.locationSheet),
      useCharacterSheetForFrames: typeof continuityRaw.useCharacterSheetForFrames === "boolean" ? continuityRaw.useCharacterSheetForFrames : undefined,
      useLocationSheetForFrames: typeof continuityRaw.useLocationSheetForFrames === "boolean" ? continuityRaw.useLocationSheetForFrames : undefined,
    } : undefined,
    importProposals: normalizeImportProposals(row.importProposals),
  };
}

function normalizeAudioAssets(raw: unknown): CineAudioAsset[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): CineAudioAsset[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    if (!id) return [];
    return [{
      id,
      title: asString(row.title) || undefined,
      assetId: asString(row.assetId) || undefined,
      s3Key: asString(row.s3Key) || undefined,
      mimeType: asString(row.mimeType) || undefined,
      durationSeconds: typeof row.durationSeconds === "number" ? row.durationSeconds : undefined,
      characterId: asString(row.characterId) || undefined,
      voiceId: asString(row.voiceId) || undefined,
    }];
  });
}

function normalizeVoiceTracks(raw: unknown): CineVoiceTrack[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): CineVoiceTrack[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    if (!id) return [];
    return [{
      id,
      voiceId: asString(row.voiceId) || undefined,
      characterId: asString(row.characterId) || undefined,
      audioAssetId: asString(row.audioAssetId) || undefined,
      text: asString(row.text) || undefined,
      language: asString(row.language) || undefined,
      sceneId: asString(row.sceneId) || undefined,
      offsetSeconds: typeof row.offsetSeconds === "number" ? row.offsetSeconds : undefined,
      durationSeconds: typeof row.durationSeconds === "number" ? row.durationSeconds : undefined,
    }];
  });
}

function normalizePostNotes(raw: unknown): CinePostNote[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set<CinePostNoteKind>(["title", "logo", "music", "ambience", "sfx", "opening", "closing", "other"]);
  return raw.flatMap((item): CinePostNote[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    const kind = asString(row.kind);
    if (!id || !kinds.has(kind as CinePostNoteKind)) return [];
    return [{ id, kind: kind as CinePostNoteKind, text: asString(row.text), sceneId: asString(row.sceneId) || undefined }];
  });
}

function normalizeUnresolvedMentions(raw: unknown): CineUnresolvedMention[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): CineUnresolvedMention[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    const kind = asString(row.kind);
    const name = asString(row.name);
    if (!id || !name || !["character", "location", "prop"].includes(kind)) return [];
    return [{ id, kind: kind as CineUnresolvedMention["kind"], name, sceneIds: asStringArray(row.sceneIds) }];
  });
}

function normalizeShotDocument(raw: unknown): CineShotDocument {
  const row = asRecord(raw);
  const provenance = asRecord(row.provenance);
  const kept: CineShotDocument["provenance"] = {};
  for (const key of Object.keys(provenance)) {
    const value = provenance[key];
    if (value === "original" || value === "derived" || value === "proposal") kept[key] = value;
  }
  const text = (key: string) => asString(row[key]) || undefined;
  return {
    originalShotNumber: text("originalShotNumber"),
    page: typeof row.page === "number" ? row.page : undefined,
    timecodeIn: text("timecodeIn"),
    timecodeOut: text("timecodeOut"),
    framing: text("framing"),
    angle: text("angle"),
    lens: text("lens"),
    locationZone: text("locationZone"),
    placeLocked: row.placeLocked === true ? true : undefined,
    castLocked: row.castLocked === true ? true : undefined,
    expression: text("expression"),
    dialogue: text("dialogue"),
    speaker: text("speaker"),
    music: text("music"),
    soundEffects: text("soundEffects"),
    transition: text("transition"),
    postNotes: text("postNotes"),
    ...(Array.isArray(row.incompleteFields) ? { incompleteFields: asStringArray(row.incompleteFields) } : {}),
    ...(Object.keys(kept).length ? { provenance: kept } : {}),
  };
}

function normalizeStudioPlace(raw: unknown): CineNodeData["studioPlace"] | undefined {
  const row = asRecord(raw);
  const screen = asString(row.screen);
  const screens = new Set(["home", "chapter", "direction", "characters", "locations", "props", "voices", "references", "import"]);
  if (!screens.has(screen)) return undefined;
  const surface = asString(row.surface);
  return {
    screen: screen as NonNullable<CineNodeData["studioPlace"]>["screen"],
    ...(asString(row.chapterId) ? { chapterId: asString(row.chapterId) } : {}),
    ...(surface === "script" || surface === "storyboard" || surface === "video" ? { surface } : {}),
  };
}

function normalizeCompositionPanel(raw: unknown): CineCompositionPanel | undefined {
  const row = asRecord(raw);
  const assetId = asString(row.assetId);
  if (!assetId || typeof row.page !== "number" || typeof row.panel !== "number") return undefined;
  return {
    assetId,
    page: row.page,
    panel: row.panel,
    shotNumber: asString(row.shotNumber),
    documentName: asString(row.documentName),
    ...(asString(row.proposalTitle) ? { proposalTitle: asString(row.proposalTitle) } : {}),
    ...(asString(row.chapterTitle) ? { chapterTitle: asString(row.chapterTitle) } : {}),
    ...(typeof row.width === "number" ? { width: row.width } : {}),
    ...(typeof row.height === "number" ? { height: row.height } : {}),
  };
}

function normalizeAssociations(raw: unknown): CineAssociation[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set(["character", "location", "zone", "prop", "voice", "reference"]);
  const statuses = new Set(["resolved", "doubtful", "absent"]);
  return raw.flatMap((item): CineAssociation[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    const mention = asString(row.mention);
    const kind = asString(row.kind);
    const status = asString(row.status);
    if (!id || !mention || !kinds.has(kind) || !statuses.has(status)) return [];
    return [{
      id,
      mention,
      kind: kind as CineAssociation["kind"],
      status: status as CineAssociation["status"],
      entityId: asString(row.entityId) || undefined,
      sceneIds: asStringArray(row.sceneIds),
      indispensable: Boolean(row.indispensable),
      note: asString(row.note) || undefined,
    }];
  });
}

function normalizeScriptDocuments(raw: unknown): CineScriptDocument[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set(["text", "markdown", "pdf", "docx", "image", "connected"]);
  return raw.flatMap((item): CineScriptDocument[] => {
    const row = asRecord(item);
    const id = asString(row.id);
    const sourceKind = asString(row.sourceKind);
    if (!id || !kinds.has(sourceKind)) return [];
    const pages = Array.isArray(row.pages) ? row.pages.flatMap((page, index): CineScriptPage[] => {
      const entry = asRecord(page);
      const table = Array.isArray(entry.table)
        ? entry.table.flatMap((line) => Array.isArray(line) ? [line.map((cell) => asString(cell))] : [])
        : undefined;
      return [{
        index: typeof entry.index === "number" ? entry.index : index + 1,
        text: asString(entry.text),
        ...(table?.length ? { table } : {}),
        ...(asString(entry.imageAssetId) ? { imageAssetId: asString(entry.imageAssetId) } : {}),
        ...(entry.illegible ? { illegible: true } : {}),
      }];
    }) : [];
    return [{
      id,
      name: asString(row.name) || undefined,
      sourceKind: sourceKind as CineScriptSourceKind,
      origin: asString(row.origin) || undefined,
      extractedText: asString(row.extractedText),
      pages,
      ...(row.needsVisualAnalysis ? { needsVisualAnalysis: true } : {}),
      ...(asString(row.stagedS3Key) ? { stagedS3Key: asString(row.stagedS3Key) } : {}),
      importedAt: asString(row.importedAt) || undefined,
      ...(Array.isArray(row.compositionPanels)
        ? { compositionPanels: row.compositionPanels.flatMap((item) => { const panel = normalizeCompositionPanel(item); return panel ? [panel] : []; }) }
        : {}),
    }];
  });
}

function normalizeTiming(raw: unknown): CineTimingIssue[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set(["overlap", "gap", "duplicate", "incomplete", "duration_mismatch", "declared_total", "speech"]);
  return raw.flatMap((item): CineTimingIssue[] => {
    const row = asRecord(item);
    const kind = asString(row.kind);
    const message = asString(row.message);
    if (!kinds.has(kind) || !message) return [];
    return [{ kind: kind as CineTimingIssue["kind"], shot: asString(row.shot) || undefined, message }];
  });
}

function normalizeChapters(raw: unknown): CineChapter[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    const row = asRecord(item);
    const script = asRecord(row.script);
    const sourceKind = asString(script.sourceKind);
    const scriptMode = asString(script.scriptMode);
    const status = asString(row.status);
    return {
      id: asString(row.id, makeCineId("cine_chapter")),
      order: typeof row.order === "number" ? row.order : index + 1,
      title: asString(row.title, `Capítulo ${index + 1}`),
      ...(asString(row.description) ? { description: asString(row.description) } : {}),
      ...(row.planningStale ? { planningStale: true } : {}),
      ...(Array.isArray(row.planArchive) ? { planArchive: normalizeCineData({ scenes: row.planArchive }).scenes } : {}),
      script: {
        text: asString(script.text),
        sourceName: asString(script.sourceName) || undefined,
        sourceKind: (["text", "markdown", "pdf", "docx", "image", "connected"].includes(sourceKind) ? sourceKind : "text") as CineScriptSourceKind,
        scriptMode: (scriptMode === "technical" || scriptMode === "mixed" ? scriptMode : "literary") as CineScriptMode,
      },
      targetDurationSeconds: typeof row.targetDurationSeconds === "number" ? row.targetDurationSeconds : undefined,
      status: Object.keys(CINE_STATUS_LABELS).includes(status) ? status as CineStatus : "empty",
      scenes: normalizeCineData({ scenes: row.scenes }).scenes,
      voiceTracks: normalizeVoiceTracks(row.voiceTracks),
      audioAssets: normalizeAudioAssets(row.audioAssets),
      postNotes: normalizePostNotes(row.postNotes),
      unresolvedMentions: normalizeUnresolvedMentions(row.unresolvedMentions),
      ...(Array.isArray(row.associations) ? { associations: normalizeAssociations(row.associations) } : {}),
      ...(Array.isArray(row.documents) ? { documents: normalizeScriptDocuments(row.documents) } : {}),
      ...(asString(row.activeDocumentId) ? { activeDocumentId: asString(row.activeDocumentId) } : {}),
      ...(asString(row.pendingDocumentId) ? { pendingDocumentId: asString(row.pendingDocumentId) } : {}),
      ...(Array.isArray(row.timing) ? { timing: normalizeTiming(row.timing) } : {}),
      ...(row.planningReview === "needs_user_match" ? { planningReview: "needs_user_match" as const } : row.planningReview === "ready" ? { planningReview: "ready" as const } : {}),
      ...(Array.isArray(row.proposedScenes) ? { proposedScenes: normalizeCineData({ scenes: row.proposedScenes }).scenes } : {}),
      ...(typeof row.declaredDurationSeconds === "number" ? { declaredDurationSeconds: row.declaredDurationSeconds } : {}),
      approvals: normalizeApprovals(row.approvals) ?? {},
      pinnedReferences: normalizePinnedReferences(row.pinnedReferences) ?? [],
    };
  }).sort((a, b) => a.order - b.order);
}

function normalizeBatchQueue(raw: unknown): CineBatchQueue | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = asRecord(raw);
  const status = asString(row.status);
  const targets = Array.isArray(row.targets) ? row.targets.flatMap((item): CineBatchTarget[] => {
    const target = asRecord(item);
    const id = asString(target.id);
    const sceneId = asString(target.sceneId);
    const kind = asString(target.kind);
    if (!id || !sceneId || (kind !== "frame" && kind !== "video")) return [];
    return [{
      id,
      kind,
      sceneId,
      chapterId: asString(target.chapterId) || undefined,
      approved: Boolean(target.approved),
    }];
  }) : [];
  return {
    status: status === "running" || status === "paused" || status === "stopped" || status === "error" ? status : "idle",
    targets,
    cursor: typeof row.cursor === "number" ? row.cursor : 0,
    errorMessage: asString(row.errorMessage) || undefined,
  };
}

export function readCineProductionMode(data: CineNodeData): CineProductionMode {
  return data.productionMode === "series" ? "series" : "single";
}

/** En producción individual no hay capítulo activo. En serie, el marcado o el primero. */
export function readActiveCineChapter(data: CineNodeData): CineChapter | null {
  if (readCineProductionMode(data) !== "series") return null;
  const chapters = data.chapters ?? [];
  return chapters.find((chapter) => chapter.id === data.activeChapterId) ?? chapters[0] ?? null;
}

export function normalizeCineData(raw: unknown): CineNodeData {
  const base = createEmptyCineNodeData();
  const row = asRecord(raw);
  const visual = asRecord(row.visualDirection);
  const metadata = asRecord(row.metadata);
	  const continuityRaw = asRecord(row.continuity);
	  const mediaListOutputConfigRaw = asRecord(row.mediaListOutputConfig);
  const sourceScript = asRecord(row.sourceScript);
  const mode = Object.keys(CINE_MODE_LABELS).includes(asString(row.mode)) ? (row.mode as CineMode) : base.mode;
  const status = Object.keys(CINE_STATUS_LABELS).includes(asString(row.status)) ? (row.status as CineStatus) : base.status;
  const aspectRatio = ["16:9", "9:16", "1:1", "4:5", "2.39:1"].includes(asString(visual.aspectRatio))
    ? (visual.aspectRatio as CineAspectRatio)
    : base.visualDirection.aspectRatio;
  const realismLevel = ["realistic", "stylized", "hybrid"].includes(asString(visual.realismLevel))
    ? (visual.realismLevel as CineVisualDirection["realismLevel"])
    : base.visualDirection.realismLevel;
  const visualMode = Object.keys(CINE_MODE_LABELS).includes(asString(visual.mode)) ? (visual.mode as CineMode) : mode;
  const visualStyle = isCineVisualStyle(visual.visualStyle) ? visual.visualStyle : base.visualDirection.visualStyle;
  const colorGrading = isCineColorGrading(visual.colorGrading) ? visual.colorGrading : base.visualDirection.colorGrading;
  const lightingStyle = isCineLightingStyle(visual.lightingStyle) ? visual.lightingStyle : base.visualDirection.lightingStyle;

  const characters = Array.isArray(row.characters)
    ? row.characters.map((item, index): CineCharacter => {
        const character = asRecord(item);
        return {
          id: asString(character.id, makeCineId("cine_character")),
          name: asString(character.name, `Personaje ${index + 1}`),
          role: ["protagonist", "secondary", "extra", "object"].includes(asString(character.role))
            ? (character.role as CineCharacter["role"])
            : index === 0 ? "protagonist" : "secondary",
          description: asString(character.description),
          visualPrompt: asString(character.visualPrompt),
          negativePrompt: asString(character.negativePrompt),
          generatedImageAssetId: asString(character.generatedImageAssetId) || undefined,
          generatedImageS3Key: asString(character.generatedImageS3Key) || undefined,
          editedImageAssetId: asString(character.editedImageAssetId) || undefined,
          editedImageS3Key: asString(character.editedImageS3Key) || undefined,
          referenceImageAssetId: asString(character.referenceImageAssetId) || undefined,
          referenceImageS3Key: asString(character.referenceImageS3Key) || undefined,
          approvedImageAssetId: asString(character.approvedImageAssetId) || undefined,
          approvedImageS3Key: asString(character.approvedImageS3Key) || undefined,
          lockedTraits: asStringArray(character.lockedTraits),
          wardrobe: asString(character.wardrobe),
          ...(asString(character.personality) ? { personality: asString(character.personality) } : {}),
          ...(asString(character.appearance) ? { appearance: asString(character.appearance) } : {}),
          emotionalRange: asStringArray(character.emotionalRange),
          ...(Array.isArray(character.variants) ? { variants: normalizeIdentityVariants(character.variants) } : {}),
          notes: asString(character.notes),
          isLocked: Boolean(character.isLocked),
          ...libraryIdentity(character),
        };
      })
    : [];

  const backgrounds = Array.isArray(row.backgrounds)
    ? row.backgrounds.map((item, index): CineBackground => {
        const background = asRecord(item);
        const type = asString(background.type);
        return {
          id: asString(background.id, makeCineId("cine_background")),
          name: asString(background.name, `Fondo ${index + 1}`),
          type: ["interior", "exterior", "natural", "urban", "studio", "abstract", "other"].includes(type)
            ? (type as CineBackground["type"])
            : "other",
          description: asString(background.description),
          visualPrompt: asString(background.visualPrompt),
          negativePrompt: asString(background.negativePrompt),
          generatedImageAssetId: asString(background.generatedImageAssetId) || undefined,
          generatedImageS3Key: asString(background.generatedImageS3Key) || undefined,
          editedImageAssetId: asString(background.editedImageAssetId) || undefined,
          editedImageS3Key: asString(background.editedImageS3Key) || undefined,
          referenceImageAssetId: asString(background.referenceImageAssetId) || undefined,
          referenceImageS3Key: asString(background.referenceImageS3Key) || undefined,
          approvedImageAssetId: asString(background.approvedImageAssetId) || undefined,
          approvedImageS3Key: asString(background.approvedImageS3Key) || undefined,
          lighting: asString(background.lighting),
          palette: asStringArray(background.palette),
          textures: asStringArray(background.textures),
          lockedElements: asStringArray(background.lockedElements),
          ...(asString(background.spatialNotes) ? { spatialNotes: asString(background.spatialNotes) } : {}),
          ...(Array.isArray(background.zones) ? { zones: normalizeLocationZones(background.zones) } : {}),
          notes: asString(background.notes),
          isLocked: Boolean(background.isLocked),
          ...libraryIdentity(background),
        };
      })
    : [];

  const scenes = Array.isArray(row.scenes)
    ? row.scenes.map((item, index): CineScene => {
        const scene = asRecord(item);
        const shot = asRecord(scene.shot);
        const frames = asRecord(scene.frames);
        const shotType = Object.keys(CINE_SHOT_LABELS).includes(asString(shot.shotType))
          ? (shot.shotType as CineShot["shotType"])
          : "medium";
        const sceneStatus = ["draft", "ready_to_generate", "frame_generated", "frames_generated", "edited", "approved", "ready_for_video"].includes(asString(scene.status))
          ? (scene.status as CineScene["status"])
          : "draft";
        return {
          id: asString(scene.id, makeCineId("cine_scene")),
          order: typeof scene.order === "number" ? scene.order : index + 1,
          title: asString(scene.title, `Escena ${index + 1}`),
          sourceText: asString(scene.sourceText),
          visualSummary: asString(scene.visualSummary),
          voiceOver: asString(scene.voiceOver) || undefined,
          onScreenText: asStringArray(scene.onScreenText),
          visualNotes: asString(scene.visualNotes) || undefined,
          durationSeconds: typeof scene.durationSeconds === "number" ? scene.durationSeconds : undefined,
          sceneKind: ["present", "flashback", "memory", "other"].includes(asString(scene.sceneKind))
            ? (scene.sceneKind as CineScene["sceneKind"])
            : undefined,
          visualOverride: (() => {
            const override = asRecord(scene.visualOverride);
            const next = {
              visualStyle: isCineVisualStyle(override.visualStyle) ? override.visualStyle : undefined,
              colorGrading: isCineColorGrading(override.colorGrading) ? override.colorGrading : undefined,
              lightingStyle: isCineLightingStyle(override.lightingStyle) ? override.lightingStyle : undefined,
            };
            return next.visualStyle || next.colorGrading || next.lightingStyle ? next : undefined;
          })(),
          characters: asStringArray(scene.characters),
          backgroundId: asString(scene.backgroundId) || undefined,
          ...(scene.propIds === undefined ? {} : { propIds: asStringArray(scene.propIds) }),
          ...(scene.voiceId === undefined ? {} : { voiceId: asString(scene.voiceId) || undefined }),
          shot: {
            shotType,
            cameraMovement: asString(shot.cameraMovement),
            cameraMovementType: isCineCameraMovementType(shot.cameraMovementType) ? shot.cameraMovementType : undefined,
            cameraDescription: asString(shot.cameraDescription),
            lensSuggestion: asString(shot.lensSuggestion),
            lighting: asString(shot.lighting),
            mood: asString(shot.mood),
            action: asString(shot.action),
            durationSeconds: typeof shot.durationSeconds === "number" ? shot.durationSeconds : 5,
          },
          framesMode: scene.framesMode === "start_end" ? "start_end" : "single",
          frames: {
            single: normalizeFrame(frames.single, "single"),
            start: normalizeFrame(frames.start, "start"),
            end: normalizeFrame(frames.end, "end"),
            ...(Array.isArray(frames.controls)
              ? { controls: frames.controls.map((item) => normalizeFrame(item, "single")).filter((item): item is CineFrame => Boolean(item)) }
              : {}),
          },
          ...(normalizeShotContinuity(scene.continuity) ? { continuity: normalizeShotContinuity(scene.continuity) } : {}),
          ...(normalizeMotion(scene.motion) ? { motion: normalizeMotion(scene.motion) } : {}),
          ...(normalizePinnedReferences(scene.pinnedReferences) ? { pinnedReferences: normalizePinnedReferences(scene.pinnedReferences) } : {}),
          ...(normalizeReferencePlan(scene.referencePlan) ? { referencePlan: normalizeReferencePlan(scene.referencePlan) } : {}),
          ...(normalizeCompositionPanel(scene.compositionPanel) ? { compositionPanel: normalizeCompositionPanel(scene.compositionPanel) } : {}),
          ...(scene.archived === true ? { archived: true } : {}),
          video: normalizeVideoPlan(scene.video),
          ...(Array.isArray(scene.videoSegments) ? { videoSegments: scene.videoSegments.map((item) => normalizeVideoPlan(item)) } : {}),
          ...(normalizeApprovals(scene.approvals) ? { approvals: normalizeApprovals(scene.approvals) } : {}),
          ...(scene.videoOutdated ? { videoOutdated: true } : {}),
          ...(asString(scene.scriptShotKey) ? { scriptShotKey: asString(scene.scriptShotKey) } : {}),
          ...(scene.document && typeof scene.document === "object" ? { document: normalizeShotDocument(scene.document) } : {}),
          status: sceneStatus,
        };
      }).sort((a, b) => a.order - b.order)
    : [];

  return {
    ...base,
    label: asString(row.label, base.label),
    productionMode: row.productionMode === "series" ? "series" : "single",
    ...(row.productionChoice === "pending" ? { productionChoice: "pending" as const } : {}),
    ...(asString(row.seriesTitle).trim() ? { seriesTitle: asString(row.seriesTitle).trim() } : {}),
    ...(asString(row.seriesDescription).trim() ? { seriesDescription: asString(row.seriesDescription).trim() } : {}),
    ...(asString(row.coverAssetId) ? { coverAssetId: asString(row.coverAssetId) } : {}),
    ...(normalizeStudioPlace(row.studioPlace) ? { studioPlace: normalizeStudioPlace(row.studioPlace) } : {}),
    manualScript: asString(row.manualScript),
    sourceScript: sourceScript.text
      ? {
          nodeId: asString(sourceScript.nodeId) || undefined,
          text: asString(sourceScript.text),
          title: asString(sourceScript.title) || undefined,
        }
      : undefined,
    mode,
    status,
    visualDirection: {
      ...base.visualDirection,
      mode: visualMode,
      aspectRatio,
      realismLevel,
      visualStyle,
      colorGrading,
      lightingStyle,
      globalStylePrompt: asString(visual.globalStylePrompt),
      tone: asString(visual.tone, base.visualDirection.tone),
      pacing: asString(visual.pacing, base.visualDirection.pacing),
      colorPalette: asStringArray(visual.colorPalette),
      cameraStyle: asString(visual.cameraStyle, base.visualDirection.cameraStyle),
      useBrain: typeof visual.useBrain === "boolean" ? visual.useBrain : base.visualDirection.useBrain,
      visualCapsuleIds: asStringArray(visual.visualCapsuleIds),
    },
    detected: row.detected && typeof row.detected === "object" ? (row.detected as CineAnalysisResult) : undefined,
    characters,
    backgrounds,
    scenes,
	    continuity: {
      characterSheet: normalizeCharacterSheet(continuityRaw.characterSheet),
      locationSheet: normalizeLocationSheet(continuityRaw.locationSheet),
      useCharacterSheetForFrames: typeof continuityRaw.useCharacterSheetForFrames === "boolean"
        ? continuityRaw.useCharacterSheetForFrames
        : base.continuity?.useCharacterSheetForFrames,
	      useLocationSheetForFrames: typeof continuityRaw.useLocationSheetForFrames === "boolean"
	        ? continuityRaw.useLocationSheetForFrames
	        : base.continuity?.useLocationSheetForFrames,
	    },
	    mediaListOutputConfig: {
	      includeCharacters: typeof mediaListOutputConfigRaw.includeCharacters === "boolean" ? mediaListOutputConfigRaw.includeCharacters : base.mediaListOutputConfig?.includeCharacters,
	      includeBackgrounds: typeof mediaListOutputConfigRaw.includeBackgrounds === "boolean" ? mediaListOutputConfigRaw.includeBackgrounds : base.mediaListOutputConfig?.includeBackgrounds,
	      includeSheets: typeof mediaListOutputConfigRaw.includeSheets === "boolean" ? mediaListOutputConfigRaw.includeSheets : base.mediaListOutputConfig?.includeSheets,
	      includeFrames: typeof mediaListOutputConfigRaw.includeFrames === "boolean" ? mediaListOutputConfigRaw.includeFrames : base.mediaListOutputConfig?.includeFrames,
	      includeVideos: typeof mediaListOutputConfigRaw.includeVideos === "boolean" ? mediaListOutputConfigRaw.includeVideos : base.mediaListOutputConfig?.includeVideos,
	      includeOnlyApprovedVideos: typeof mediaListOutputConfigRaw.includeOnlyApprovedVideos === "boolean" ? mediaListOutputConfigRaw.includeOnlyApprovedVideos : base.mediaListOutputConfig?.includeOnlyApprovedVideos,
	      includePlaceholders: typeof mediaListOutputConfigRaw.includePlaceholders === "boolean" ? mediaListOutputConfigRaw.includePlaceholders : base.mediaListOutputConfig?.includePlaceholders,
	      ...(mediaListOutputConfigRaw.scope === "active_chapter" || mediaListOutputConfigRaw.scope === "selected_chapters" || mediaListOutputConfigRaw.scope === "series"
	        ? { scope: mediaListOutputConfigRaw.scope }
	        : {}),
	      ...(mediaListOutputConfigRaw.package === "approved" || mediaListOutputConfigRaw.package === "storyboard" || mediaListOutputConfigRaw.package === "videos" || mediaListOutputConfigRaw.package === "full"
	        ? { package: mediaListOutputConfigRaw.package }
	        : {}),
	      ...(typeof mediaListOutputConfigRaw.includeAudio === "boolean" ? { includeAudio: mediaListOutputConfigRaw.includeAudio } : {}),
	    },
    ...(row.universe && typeof row.universe === "object" ? { universe: normalizeUniverse(row.universe) } : {}),
    ...(Array.isArray(row.chapters) ? { chapters: normalizeChapters(row.chapters) } : {}),
    ...(asString(row.activeChapterId) ? { activeChapterId: asString(row.activeChapterId) } : {}),
    ...(Array.isArray(row.selectedChapterIds) ? { selectedChapterIds: asStringArray(row.selectedChapterIds) } : {}),
    ...(row.batchQueue && typeof row.batchQueue === "object" ? { batchQueue: normalizeBatchQueue(row.batchQueue) } : {}),
    selectedSceneId: asString(row.selectedSceneId) || scenes[0]?.id,
    value: asString(row.value),
    metadata: {
      brainNodeId: asString(metadata.brainNodeId) || undefined,
      sourceScriptNodeId: asString(metadata.sourceScriptNodeId) || undefined,
      createdAt: asString(metadata.createdAt, base.metadata?.createdAt),
      updatedAt: asString(metadata.updatedAt, base.metadata?.updatedAt),
    },
  };
}
