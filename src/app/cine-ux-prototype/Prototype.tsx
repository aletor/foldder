"use client";

import React, { useEffect, useState } from "react";

const M = "/cine-ux-prototype";

type View =
  | "home" | "direction" | "characters" | "locations" | "props" | "voices" | "references"
  | "script-empty" | "plan" | "storyboard" | "video" | "shot";

type Density = "2" | "3" | "4" | "compact";

type Shot = {
  n: number;
  seconds: number;
  tc: string;
  title: string;
  action: string;
  framing: string;
  camera: string;
  people: string;
  place: string;
  prop: string;
  line: string;
  image?: string;
  video?: boolean;
  warn?: string;
};

const SHOTS: Shot[] = [
  { n: 1, seconds: 6, tc: "00:00:00", title: "Lara abre a porta", action: "Lara abre a porta.", framing: "Plano medio", camera: "Estático", people: "Lara, Brais", place: "Oficina compartida · Posto de Brais", prop: "Tableta gris", line: "Benvido, Brais. Texto de proba.", image: `${M}/cover.jpg` },
  { n: 2, seconds: 6, tc: "00:00:06", title: "A tableta", action: "Brais mira a tableta.", framing: "Plano medio", camera: "Estático", people: "Brais", place: "Oficina compartida", prop: "Tableta gris", line: "A tableta está acesa. Texto de proba.", image: `${M}/still-tableta.jpg`, video: true },
  { n: 3, seconds: 6, tc: "00:00:12", title: "A taza", action: "Xosé colle a taza.", framing: "Primeiro plano", camera: "Estático", people: "Xosé", place: "Oficina compartida", prop: "Taza", line: "A taza fumega. Texto de proba." },
  { n: 4, seconds: 12, tc: "00:00:18", title: "A explicación", action: "Lara explica o día.", framing: "Plano medio", camera: "Estático", people: "Lara", place: "Oficina compartida", prop: "—", line: "Lara mantén a explicación completa. Texto de proba.", image: `${M}/loc-biblioteca.jpg` },
  { n: 5, seconds: 10, tc: "00:00:30", title: "A resposta", action: "Brais responde.", framing: "Plano medio", camera: "Estático", people: "Brais", place: "Oficina compartida", prop: "—", line: "Brais responde sen recortar o plano. Texto de proba.", image: `${M}/still-archivo-sol.jpg` },
  { n: 6, seconds: 8, tc: "00:00:40", title: "As carpetas", action: "As carpetas ocupan a mesa.", framing: "Detalle", camera: "Estático", people: "Lara", place: "Oficina compartida", prop: "Carpetas de colores", line: "Texto de proba das carpetas." },
  { n: 7, seconds: 5, tc: "00:00:48", title: "O teléfono", action: "O teléfono soa.", framing: "Plano medio", camera: "Estático", people: "Brais", place: "Oficina compartida", prop: "Teléfono", line: "Este é un texto de proba longo de máis para a duración deste plano e non debe reescribirse nin traducirse.", warn: "Locución larga para 5 s. El texto se conserva." },
  { n: 8, seconds: 7, tc: "00:00:53", title: "Os interrogantes", action: "Os interrogantes flotan.", framing: "Plano medio", camera: "Estático", people: "Lara", place: "Oficina compartida", prop: "Interrogantes de plastilina", line: "A Constitución e a Real Academia Galega saen só na locución. Texto de proba." },
];

const REFS = [
  { src: `${M}/ref-frontal.jpg`, label: "Frontal" },
  { src: `${M}/ref-tres.jpg`, label: "Tres cuartos" },
  { src: `${M}/ref-perfil.jpg`, label: "Perfil" },
  { src: `${M}/ref-espalda.jpg`, label: "Espalda" },
  { src: `${M}/ref-rostro.jpg`, label: "Rostro" },
  { src: `${M}/ref-expresion.jpg`, label: "Expresión" },
  { src: `${M}/ref-chaqueta.jpg`, label: "Vestuario" },
  { src: `${M}/ref-ojo.jpg`, label: "Textura" },
];

const VIEWS: Array<{ id: View; label: string }> = [
  { id: "home", label: "Inicio" },
  { id: "direction", label: "Dirección" },
  { id: "characters", label: "Reparto" },
  { id: "locations", label: "Localizaciones" },
  { id: "props", label: "Atrezo" },
  { id: "voices", label: "Voces" },
  { id: "references", label: "Referencias" },
  { id: "script-empty", label: "Sin guion" },
  { id: "plan", label: "Planificación" },
  { id: "storyboard", label: "Storyboard" },
  { id: "shot", label: "Plano ampliado" },
  { id: "video", label: "Vídeo" },
];

const VIEW_IDS = new Set<string>(VIEWS.map((item) => item.id));

export function CineUxPrototype() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("home");
  const [navOpen, setNavOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [shotId, setShotId] = useState(1);
  const [person, setPerson] = useState("lara");
  const [place, setPlace] = useState("oficina");
  const [propId, setPropId] = useState("tablet");
  const [tour, setTour] = useState(false);
  const [menu, setMenu] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [identity, setIdentity] = useState(false);
  const [prompt, setPrompt] = useState(false);
  const [side, setSide] = useState<"plan" | "original">("plan");
  const [list, setList] = useState(false);
  const [density, setDensity] = useState<Density>("4");
  const [writing, setWriting] = useState(false);
  const [many, setMany] = useState(false);
  const [extraShots, setExtraShots] = useState(false);
  const [refFilter, setRefFilter] = useState("Todas");
  const shot = SHOTS.find((item) => item.n === shotId) ?? SHOTS[0]!;
  const frames = extraShots ? [...SHOTS, ...Array.from({ length: 16 }, (_, index) => extraShot(index + 9))] : SHOTS;

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const next = query.get("view");
    if (next && VIEW_IDS.has(next)) setView(next as View);
    setInspectorOpen(query.get("inspector") === "1");
    setMany(query.get("chapters") === "20");
    setExtraShots(query.get("shots") === "24");
    const dense = query.get("density");
    if (dense === "2" || dense === "3" || dense === "4" || dense === "compact") setDensity(dense);
    setReady(true);
  }, []);

  const go = (next: View, options?: { inspector?: boolean }) => {
    setView(next);
    setTour(false);
    setMenu(false);
    const open = options?.inspector ?? (next === "shot");
    setInspectorOpen(open);
    const url = new URL(window.location.href);
    url.searchParams.set("view", next);
    if (open) url.searchParams.set("inspector", "1");
    else url.searchParams.delete("inspector");
    window.history.replaceState({}, "", url);
  };

  const showInspector = inspectorOpen && ["characters", "locations", "props", "storyboard", "video", "shot"].includes(view);

  if (!ready) return <div className="ux" />;

  return (
    <div className="ux">
      <style>{css}</style>
      <header className="top">
        <button type="button" className="icon" aria-label={navOpen ? "Plegar navegación" : "Mostrar navegación"} onClick={() => setNavOpen((value) => !value)}>
          <Icon name="menu" />
        </button>
        <span className="mark">Cine</span>
        <input aria-label="Nombre de la producción" defaultValue="Oficina de plastilina" />
        <span className="spacer" />
        <button type="button" className="text" aria-expanded={tour} onClick={() => setTour((value) => !value)}>Recorrido</button>
        <button type="button" className="icon" aria-label="Cerrar estudio"><Icon name="close" /></button>
      </header>
      {tour ? (
        <div className="tour" role="menu">
          {VIEWS.map((item) => (
            <button key={item.id} type="button" role="menuitem" onClick={() => go(item.id, { inspector: item.id === "shot" })}>{item.label}</button>
          ))}
          <button type="button" onClick={() => { setMany(true); go("home"); }}>20 capítulos</button>
          <button type="button" onClick={() => { setExtraShots(true); setDensity("compact"); go("storyboard"); }}>24 planos</button>
        </div>
      ) : null}
      <div className="body">
        {navOpen ? (
          <nav className="nav" aria-label="Cine">
            <div className="nav-fixed">
              <p>Producción</p>
              <button type="button" className={view === "home" ? "on" : ""} onClick={() => go("home")}><Icon name="home" />Resumen</button>
              <p>Universo</p>
              <button type="button" className={view === "direction" ? "on" : ""} onClick={() => go("direction")}><Icon name="eye" />Dirección artística</button>
              <button type="button" className={view === "characters" ? "on" : ""} onClick={() => go("characters")}><Icon name="user" />Personajes</button>
              <button type="button" className={view === "locations" ? "on" : ""} onClick={() => go("locations")}><Icon name="place" />Localizaciones</button>
              <button type="button" className={view === "props" ? "on" : ""} onClick={() => go("props")}><Icon name="box" />Atrezo</button>
              <button type="button" className={view === "voices" ? "on" : ""} onClick={() => go("voices")}><Icon name="wave" />Voces</button>
              <button type="button" className={view === "references" ? "on" : ""} onClick={() => go("references")}><Icon name="grid" />Referencias</button>
              <p>Capítulos</p>
            </div>
            <div className="chapters">
              <button type="button" className={view === "storyboard" || view === "plan" || view === "video" || view === "shot" ? "on" : ""} onClick={() => go("storyboard")}>
                <i>01</i><span>Primeiro día de Brais</span><em>Storyboard</em>
              </button>
              <button type="button" className={view === "script-empty" ? "on" : ""} onClick={() => go("script-empty")}>
                <i>02</i><span>A máquina das cartas</span><em>Sin guion</em>
              </button>
              {many ? Array.from({ length: 18 }, (_, index) => (
                <button type="button" key={index} onClick={() => go("script-empty")}>
                  <i>{String(index + 3).padStart(2, "0")}</i><span>Capítulo {index + 3}</span><em>Sin imagen</em>
                </button>
              )) : null}
              <button type="button" className="add" onClick={() => go("script-empty")}>Nuevo capítulo</button>
            </div>
          </nav>
        ) : null}
        <main>
          {view === "home" ? <Home many={many} onOpen={go} /> : null}
          {view === "direction" ? <Direction advanced={advanced} setAdvanced={setAdvanced} /> : null}
          {view === "characters" ? <Cast selected={person} onSelect={(id) => { setPerson(id); setInspectorOpen(true); }} /> : null}
          {view === "locations" ? <Places selected={place} onSelect={(id) => { setPlace(id); setInspectorOpen(true); }} /> : null}
          {view === "props" ? <Props selected={propId} onSelect={(id) => { setPropId(id); setInspectorOpen(true); }} /> : null}
          {view === "voices" ? <Voices /> : null}
          {view === "references" ? <References filter={refFilter} setFilter={setRefFilter} /> : null}
          {view === "script-empty" ? <EmptyScript writing={writing} setWriting={setWriting} menu={menu} setMenu={setMenu} /> : null}
          {view === "plan" ? <Plan side={side} setSide={setSide} menu={menu} setMenu={setMenu} onOpen={go} /> : null}
          {view === "storyboard" ? <Board frames={frames} density={density} setDensity={setDensity} list={list} setList={setList} shotId={shotId} menu={menu} setMenu={setMenu} onOpen={go} onSelect={(id) => { setShotId(id); setInspectorOpen(true); }} /> : null}
          {view === "shot" ? <ShotStage shot={shot} onOpen={go} /> : null}
          {view === "video" ? <Video frames={SHOTS} shotId={shotId} menu={menu} setMenu={setMenu} onOpen={go} onSelect={(id) => { setShotId(id); setInspectorOpen(true); }} /> : null}
        </main>
        {showInspector ? (
          <aside className="inspector" aria-label="Inspector">
            <div className="inspector-head">
              <strong>{inspectorTitle(view, person, place, propId, shot)}</strong>
              <button type="button" className="icon" aria-label="Cerrar inspector" onClick={() => setInspectorOpen(false)}><Icon name="close" /></button>
            </div>
            {view === "characters" ? <PersonInspector id={person} advanced={identity} setAdvanced={setIdentity} onOpen={() => go("shot")} /> : null}
            {view === "locations" ? <PlaceInspector id={place} /> : null}
            {view === "props" ? <PropInspector id={propId} /> : null}
            {view === "storyboard" || view === "video" || view === "shot" ? (
              <ShotInspector shot={shot} video={view === "video"} prompt={prompt} setPrompt={setPrompt} onExpand={() => go("shot", { inspector: true })} />
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function extraShot(n: number): Shot {
  return { n, seconds: 4, tc: "—", title: `Plano de densidad ${n}`, action: "Plano de prueba para la rejilla. No pertenece al guion.", framing: "Plano medio", camera: "Estático", people: "—", place: "—", prop: "—", line: "—" };
}

function inspectorTitle(view: View, person: string, place: string, propId: string, shot: Shot) {
  if (view === "storyboard" || view === "video" || view === "shot") return `Plano ${shot.n}`;
  if (view === "locations") return place === "oficina" ? "Oficina compartida" : "Archivo";
  if (view === "props") return propId === "tablet" ? "Tableta gris" : "Taza";
  return person === "brais" ? "Brais" : person === "xose" ? "Xosé" : "Lara";
}

function Home({ many, onOpen }: { many: boolean; onOpen: (view: View) => void }) {
  const extras = many ? Array.from({ length: 18 }, (_, index) => index + 3) : [];
  return (
    <section className="home">
      <button type="button" className="hero" onClick={() => onOpen("storyboard")}>
        <img src={`${M}/cover.jpg`} alt="Lara entra en el concello. Imagen del documento de producción, ejemplo del prototipo." />
        <div className="hero-copy">
          <p className="kicker">Serie · 16:9 · Plastilina</p>
          <h1>Oficina de plastilina</h1>
          <p>Primer día de Brais en la oficina compartida. Imagen del documento de producción, no es un fotograma aprobado.</p>
          <span className="primary">Continuar producción</span>
        </div>
      </button>
      <div className="chapter-row">
        <button type="button" className="tile" onClick={() => onOpen("storyboard")}>
          <img src={`${M}/still-tableta.jpg`} alt="Miniatura del capítulo 1, imagen del documento" />
          <span><b>01</b><strong>Primeiro día de Brais</strong><em>60 s · Storyboard</em></span>
        </button>
        <button type="button" className="tile bare" onClick={() => onOpen("script-empty")}>
          <span className="bare-face">Sin imagen</span>
          <span><b>02</b><strong>A máquina das cartas</strong><em>Sin guion</em></span>
        </button>
        {extras.map((number) => (
          <button type="button" className="tile bare" key={number} onClick={() => onOpen("script-empty")}>
            <span className="bare-face">Sin imagen</span>
            <span><b>{String(number).padStart(2, "0")}</b><strong>Capítulo {number}</strong><em>Sin imagen</em></span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Direction({ advanced, setAdvanced }: { advanced: boolean; setAdvanced: (value: boolean) => void }) {
  return (
    <section>
      <div className="head">
        <h1>Dirección artística</h1>
        <button type="button" className="primary">Importar referencias</button>
      </div>
      <p className="lead" contentEditable suppressContentEditableWarning>Animación de plastilina, luz de oficina y color cálido. Los capítulos heredan esta dirección.</p>
      <div className="mood">
        <figure><img src={`${M}/cover.jpg`} alt="Fotografía de referencia" /><figcaption>Fotografía</figcaption></figure>
        <figure><img src={`${M}/loc-oficina.jpg`} alt="Oficina" /><figcaption>Iluminación</figcaption></figure>
        <figure><img src={`${M}/still-estante.jpg`} alt="Estante" /><figcaption>Textura</figcaption></figure>
        <figure><img src={`${M}/still-libro.jpg`} alt="Diccionario" /><figcaption>Color</figcaption></figure>
        <figure><img src={`${M}/loc-cafeteria.jpg`} alt="Cafetería" /><figcaption>Composición</figcaption></figure>
        <figure><img src={`${M}/still-tableta.jpg`} alt="Mesa de trabajo" /><figcaption>Estilo</figcaption></figure>
      </div>
      <div className="controls">
        <label>Formato<select defaultValue="16:9"><option>16:9</option><option>9:16</option><option>1:1</option></select></label>
        <label>Estilo<select defaultValue="Plastilina"><option>Plastilina</option><option>Dibujo</option></select></label>
        <label>Color<select defaultValue="Cálido mate"><option>Cálido mate</option><option>Frío</option></select></label>
        <label>Luz<select defaultValue="Interior suave"><option>Interior suave</option><option>Día</option></select></label>
        <label>Cámara<select defaultValue="Óptica corta"><option>Óptica corta</option><option>Travelling suave</option></select></label>
      </div>
      <button type="button" className="fold" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>Configuración avanzada</button>
      {advanced ? <p className="note">Ritmo, óptica y excepciones por plano siguen aquí. No ocupan el moodboard.</p> : null}
    </section>
  );
}

function Cast({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const people = [
    { id: "lara", name: "Lara", role: "Protagonista", src: `${M}/lara.jpg`, refs: 8 },
    { id: "brais", name: "Brais", role: "Protagonista", src: `${M}/brais.jpg`, refs: 4 },
    { id: "xose", name: "Xosé", role: "Secundario", src: `${M}/xose.jpg`, refs: 4 },
  ];
  return (
    <section>
      <div className="head"><h1>Personajes</h1><button type="button" className="primary">Importar imágenes</button></div>
      <div className="cast">
        {people.map((item) => (
          <button type="button" key={item.id} className={selected === item.id ? "portrait on" : "portrait"} onClick={() => onSelect(item.id)}>
            <img src={item.src} alt={`${item.name}, retrato del documento de producción`} />
            <span><strong>{item.name}</strong><em>{item.role} · {item.refs} referencias · Maestra de trabajo</em></span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Places({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const places = [
    { id: "oficina", name: "Oficina compartida", meta: "Interior · 4 zonas", src: `${M}/loc-oficina.jpg` },
    { id: "archivo", name: "Archivo", meta: "Interior · 2 vistas", src: `${M}/loc-archivo.jpg` },
    { id: "biblioteca", name: "Biblioteca", meta: "Interior", src: `${M}/loc-biblioteca.jpg` },
    { id: "sala", name: "Sala de reunión", meta: "Interior", src: `${M}/loc-sala.jpg` },
  ];
  return (
    <section>
      <div className="head"><h1>Localizaciones</h1><button type="button" className="primary">Importar imágenes</button></div>
      <div className="places">
        {places.map((item) => (
          <button type="button" key={item.id} className={selected === item.id ? "tile on" : "tile"} onClick={() => onSelect(item.id)}>
            <img src={item.src} alt={`${item.name}, imagen del documento`} />
            <span><strong>{item.name}</strong><em>{item.meta}</em></span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Props({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const props = [
    ["tablet", "Tableta gris"],
    ["mug", "Taza"],
    ["folders", "Carpetas"],
    ["phone", "Teléfono"],
    ["marks", "Interrogantes"],
  ];
  return (
    <section>
      <div className="head"><h1>Atrezo</h1><button type="button" className="primary">Importar imágenes</button></div>
      <p className="note">El documento no incluye fotografías sueltas de estos objetos. El hueco queda vacío.</p>
      <div className="props">
        {props.map(([id, name]) => (
          <button type="button" key={id} className={selected === id ? "prop on" : "prop"} onClick={() => onSelect(id)}>
            <span>Sin imagen</span>
            <strong>{name}</strong>
            <em>Sin imagen</em>
          </button>
        ))}
      </div>
    </section>
  );
}

function Voices() {
  const rows = [
    ["Lara", `${M}/lara.jpg`],
    ["Brais", `${M}/brais.jpg`],
    ["Xosé", `${M}/xose.jpg`],
  ];
  return (
    <section>
      <div className="head"><h1>Voces</h1><button type="button" className="primary">Importar muestra</button></div>
      <div className="voices">
        {rows.map(([name, src]) => (
          <article key={name}>
            <img src={src} alt="" />
            <div><strong>{name}</strong><p>Gallego · Asociada a {name}. Sin muestra de audio en el prototipo.</p></div>
            <button type="button" className="ghost">Importar muestra</button>
            <button type="button" className="icon" aria-label={`Acciones de ${name}`}><Icon name="more" /></button>
          </article>
        ))}
      </div>
    </section>
  );
}

function References({ filter, setFilter }: { filter: string; setFilter: (value: string) => void }) {
  const items = [
    { src: `${M}/cover.jpg`, cat: "Fotografía", from: "Documento · entrada" },
    { src: `${M}/still-tableta.jpg`, cat: "Continuidad", from: "Documento · mesa" },
    { src: `${M}/still-estante.jpg`, cat: "Textura", from: "Documento · archivo" },
    { src: `${M}/still-libro.jpg`, cat: "Color", from: "Documento · diccionario" },
    { src: `${M}/loc-ascensor.jpg`, cat: "Fotografía", from: "Documento · ascensor" },
    { src: `${M}/modelos.jpg`, cat: "Reparto", from: "Hoja de modelos. No es un fotograma del guion de 8 planos." },
  ];
  const visible = items.filter((item) => filter === "Todas" || item.cat === filter);
  return (
    <section>
      <div className="head">
        <h1>Referencias</h1>
        <div className="filters" role="tablist">
          {["Todas", "Fotografía", "Textura", "Continuidad", "Reparto"].map((item) => (
            <button type="button" key={item} aria-current={filter === item ? "page" : undefined} onClick={() => setFilter(item)}>{item}</button>
          ))}
        </div>
      </div>
      <div className="sheet">
        {visible.map((item) => (
          <figure key={item.src}><img src={item.src} alt={item.from} /><figcaption>{item.from}</figcaption></figure>
        ))}
      </div>
    </section>
  );
}

function EmptyScript({ writing, setWriting, menu, setMenu }: { writing: boolean; setWriting: (value: boolean) => void; menu: boolean; setMenu: (value: boolean) => void }) {
  return (
    <section className="script-empty">
      <ChapterHead title="A máquina das cartas" meta="Capítulo 2 · Sin guion" menu={menu} setMenu={setMenu} />
      <div className="drop">
        <h2>Adjuntar guion</h2>
        <p>PDF con texto, DOCX, TXT o Markdown. Arrastra el archivo aquí. Importar no gasta créditos.</p>
        <div className="row">
          <button type="button" className="primary">Adjuntar guion</button>
          <button type="button" className="ghost" onClick={() => setWriting(true)}>Escribir o pegar</button>
        </div>
        <p className="note">Un escaneado o una foto del guion sigue pendiente hasta pegar la transcripción. No hay reconocimiento automático.</p>
        {writing ? <textarea aria-label="Guion" placeholder="Pega el guion…" /> : null}
      </div>
    </section>
  );
}

function Plan({ side, setSide, menu, setMenu, onOpen }: { side: "plan" | "original"; setSide: (value: "plan" | "original") => void; menu: boolean; setMenu: (value: boolean) => void; onOpen: (view: View) => void }) {
  return (
    <section>
      <ChapterHead title="Primeiro día de Brais" meta="8 planos · 60 s · Planificación por revisar" menu={menu} setMenu={setMenu} />
      <ChapterNav current="plan" onOpen={onOpen} />
      <div className="head">
        <div className="filters">
          <button type="button" aria-current={side === "original" ? "page" : undefined} onClick={() => setSide("original")}>Original</button>
          <button type="button" aria-current={side === "plan" ? "page" : undefined} onClick={() => setSide("plan")}>Planificación</button>
        </div>
        <button type="button" className="primary" onClick={() => onOpen("storyboard")}>Aprobar planificación</button>
      </div>
      {side === "original" ? (
        <pre className="original">{`Primeiro día de Brais\nDuración total: 60 segundos\n\nPlano 1 · 6 s · Plano medio · Estático\nLara abre a porta.\nBenvido, Brais. Texto de proba.\nLara, Brais · Oficina compartida · Posto de Brais · Tableta`}</pre>
      ) : (
        <table className="plan">
          <thead>
            <tr><th>#</th><th>TC</th><th>Dur.</th><th>Acción</th><th>Encuadre</th><th>Mov.</th><th>Locución</th><th>Recursos</th></tr>
          </thead>
          <tbody>
            {SHOTS.map((item) => (
              <tr key={item.n}>
                <td>{item.n}</td>
                <td>{item.tc}</td>
                <td>{item.seconds} s</td>
                <td>{item.action}</td>
                <td>{item.framing}</td>
                <td>{item.camera}</td>
                <td>{item.line}{item.warn ? <em className="warn">{item.warn}</em> : null}</td>
                <td>{item.people} · {item.prop}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Board({ frames, density, setDensity, list, setList, shotId, menu, setMenu, onOpen, onSelect }: {
  frames: Shot[]; density: Density; setDensity: (value: Density) => void; list: boolean; setList: (value: boolean) => void;
  shotId: number; menu: boolean; setMenu: (value: boolean) => void; onOpen: (view: View) => void; onSelect: (id: number) => void;
}) {
  return (
    <section>
      <ChapterHead title="Primeiro día de Brais" meta={`${frames.length} planos · 60 s · Storyboard`} menu={menu} setMenu={setMenu} />
      <ChapterNav current="storyboard" onOpen={onOpen} />
      <div className="head">
        <div className="filters">
          <button type="button" aria-current={!list ? "page" : undefined} onClick={() => setList(false)}>Galería</button>
          <button type="button" aria-current={list ? "page" : undefined} onClick={() => setList(true)}>Lista técnica</button>
          {(["2", "3", "4", "compact"] as Density[]).map((item) => (
            <button type="button" key={item} aria-current={density === item ? "page" : undefined} onClick={() => { setDensity(item); setList(false); }}>{item === "compact" ? "Compacta" : item}</button>
          ))}
        </div>
        <button type="button" className="primary">Generar imágenes pendientes</button>
      </div>
      {list ? (
        <table className="plan">
          <tbody>
            {frames.map((item) => <tr key={item.n}><td>{item.n}</td><td>{item.seconds} s</td><td>{item.title}</td><td>{item.action}</td></tr>)}
          </tbody>
        </table>
      ) : (
        <div className={`board d-${density}`}>
          {frames.map((item) => (
            <button type="button" key={item.n} className={shotId === item.n ? "frame on" : "frame"} onClick={() => onSelect(item.n)} onDoubleClick={() => { onSelect(item.n); onOpen("shot"); }}>
              {item.image ? <img src={item.image} alt={`Plano ${item.n}. Referencia del documento, no es el fotograma de este plano.`} /> : <span className="missing">Sin fotograma</span>}
              <span className="meta"><b>{item.n}</b><em>{item.seconds} s · {item.image ? "Referencia" : "Pendiente"}</em><strong>{item.title}</strong></span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function ShotStage({ shot, onOpen }: { shot: Shot; onOpen: (view: View) => void }) {
  return (
    <section className="stage">
      <div className="head">
        <button type="button" className="text" onClick={() => onOpen("storyboard")}>Volver al storyboard</button>
        <h1>Plano {shot.n}</h1>
        <p>{shot.seconds} s · {shot.framing} · {shot.action}</p>
      </div>
      {shot.image ? <img src={shot.image} alt={`Plano ${shot.n} ampliado. Referencia del documento.`} /> : <div className="missing tall">Sin fotograma de este plano</div>}
      <p className="note">Referencia del documento de producción. No es el fotograma aprobado del guion técnico.</p>
    </section>
  );
}

function Video({ frames, shotId, menu, setMenu, onOpen, onSelect }: {
  frames: Shot[]; shotId: number; menu: boolean; setMenu: (value: boolean) => void; onOpen: (view: View) => void; onSelect: (id: number) => void;
}) {
  return (
    <section>
      <ChapterHead title="Primeiro día de Brais" meta="1 toma de ejemplo · 7 pendientes" menu={menu} setMenu={setMenu} />
      <ChapterNav current="video" onOpen={onOpen} />
      <div className="head">
        <p className="note">Las tomas de esta pantalla son el mismo fotograma de referencia. No hay vídeo generado.</p>
        <button type="button" className="primary">Generar vídeos pendientes</button>
      </div>
      <div className="board d-4">
        {frames.map((item) => (
          <button type="button" key={item.n} className={shotId === item.n ? "frame on" : "frame"} onClick={() => onSelect(item.n)}>
            {item.image ? <img src={item.image} alt="" /> : <span className="missing">Sin vídeo</span>}
            {item.video ? <i className="play">Toma ejemplo</i> : null}
            <span className="meta"><b>{item.n}</b><em>{item.seconds} s · {item.video ? "Toma de ejemplo" : "Sin vídeo"}</em><strong>{item.title}</strong></span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ChapterHead({ title, meta, menu, setMenu }: { title: string; meta: string; menu: boolean; setMenu: (value: boolean) => void }) {
  return (
    <div className="chapter-head">
      <div><h1>{title}</h1><p>{meta}</p></div>
      <button type="button" className="icon" aria-label="Acciones del capítulo" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="more" /></button>
      {menu ? (
        <div className="menu" role="menu">
          {["Renombrar", "Duplicar", "Duplicar con medios", "Subir", "Bajar", "Eliminar"].map((item) => <button type="button" key={item} role="menuitem">{item}</button>)}
        </div>
      ) : null}
    </div>
  );
}

function ChapterNav({ current, onOpen }: { current: "plan" | "storyboard" | "video"; onOpen: (view: View) => void }) {
  return (
    <div className="subnav" role="tablist">
      <button type="button" aria-current={current === "plan" ? "page" : undefined} onClick={() => onOpen("plan")}>Guion</button>
      <button type="button" aria-current={current === "storyboard" ? "page" : undefined} onClick={() => onOpen("storyboard")}>Storyboard</button>
      <button type="button" aria-current={current === "video" ? "page" : undefined} onClick={() => onOpen("video")}>Vídeo</button>
    </div>
  );
}

function PersonInspector({ id, advanced, setAdvanced }: { id: string; advanced: boolean; setAdvanced: (value: boolean) => void; onOpen: () => void }) {
  const name = id === "brais" ? "Brais" : id === "xose" ? "Xosé" : "Lara";
  const src = id === "brais" ? `${M}/brais.jpg` : id === "xose" ? `${M}/xose.jpg` : `${M}/lara.jpg`;
  return (
    <div className="sheet-side">
      <p className="status">Maestra de trabajo · ejemplo del documento</p>
      <img className="anchor" src={src} alt="" />
      <h2>{name}</h2>
      <p>Referencias de la hoja de modelos. No sustituyen a la maestra ni son versiones alternativas.</p>
      <div className="thumbs">
        {(id === "lara" ? REFS : REFS.slice(0, 4)).map((item) => (
          <figure key={item.label}><img src={item.src} alt={item.label} /><figcaption>{item.label}</figcaption></figure>
        ))}
      </div>
      <button type="button" className="primary">Añadir referencia</button>
      <button type="button" className="fold" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>Identidad, apariencia y voz</button>
      {advanced ? <p className="note">Personalidad, vestuario escrito, gestualidad y variantes permanecen plegados.</p> : null}
      <button type="button" className="danger">Eliminar personaje</button>
    </div>
  );
}

function PlaceInspector({ id }: { id: string }) {
  const name = id === "archivo" ? "Archivo" : "Oficina compartida";
  return (
    <div className="sheet-side">
      <h2>{name}</h2>
      <p>Interior compartido. Las vistas de abajo son zonas, no otras localizaciones.</p>
      <div className="thumbs wide">
        <figure><img src={`${M}/loc-oficina.jpg`} alt="" /><figcaption>Puesto</figcaption></figure>
        <figure><img src={`${M}/loc-biblioteca.jpg`} alt="" /><figcaption>Biblioteca</figcaption></figure>
        <figure><img src={`${M}/loc-cafeteria.jpg`} alt="" /><figcaption>Cafetería</figcaption></figure>
        <figure><img src={`${M}/loc-ascensor.jpg`} alt="" /><figcaption>Acceso</figcaption></figure>
      </div>
      <button type="button" className="primary">Añadir vista</button>
    </div>
  );
}

function PropInspector({ id }: { id: string }) {
  const name = id === "mug" ? "Taza" : "Tableta gris";
  return (
    <div className="sheet-side">
      <p className="status">Sin imagen</p>
      <h2>{name}</h2>
      <p>No hay fotografía de este objeto en el documento. No se puede aprobar una identidad vacía.</p>
      <button type="button" className="primary">Importar imagen</button>
      <button type="button" className="danger">Eliminar objeto</button>
    </div>
  );
}

function ShotInspector({ shot, video, prompt, setPrompt, onExpand }: { shot: Shot; video: boolean; prompt: boolean; setPrompt: (value: boolean) => void; onExpand: () => void }) {
  return (
    <div className="sheet-side">
      <div className="compare">
        {shot.image ? <img src={shot.image} alt="Referencia" /> : <span className="missing">Sin fotograma</span>}
        <p>{video ? (shot.video ? "Toma de ejemplo" : "Sin toma") : "Referencia del documento"}</p>
      </div>
      {video && shot.image ? <p className="note">La toma de ejemplo usa el mismo fotograma. No hay vídeo generado.</p> : null}
      <h2>{shot.title}</h2>
      <dl>
        <div><dt>Acción</dt><dd>{shot.action}</dd></div>
        <div><dt>Encuadre</dt><dd>{shot.framing}</dd></div>
        <div><dt>Cámara</dt><dd>{shot.camera}</dd></div>
        <div><dt>Personajes</dt><dd>{shot.people}</dd></div>
        <div><dt>Localización</dt><dd>{shot.place}</dd></div>
        <div><dt>Atrezo</dt><dd>{shot.prop}</dd></div>
        <div><dt>Locución</dt><dd>{shot.line}</dd></div>
      </dl>
      {shot.warn ? <p className="warn">{shot.warn}</p> : null}
      <p className="note">Versión A, activa · Versión B, anterior. La aprobación vale solo para la versión elegida.</p>
      <button type="button" className="primary">{video ? (shot.video ? "Aprobar esta versión" : "Generar vídeo") : (shot.image ? "Aprobar fotograma" : "Generar fotograma")}</button>
      <button type="button" className="ghost" onClick={onExpand}>Abrir plano</button>
      <button type="button" className="fold" aria-expanded={prompt} onClick={() => setPrompt(!prompt)}>Prompt y parámetros</button>
      {prompt ? <p className="note">El prompt permanece oculto. Este prototipo no llama a ningún modelo.</p> : null}
    </div>
  );
}

function Icon({ name }: { name: string }) {
  const common = { width: 15, height: 15, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.2 };
  if (name === "menu") return <svg {...common}><path d="M2 4h12M2 8h12M2 12h12" /></svg>;
  if (name === "close") return <svg {...common}><path d="M4 4l8 8M12 4l-8 8" /></svg>;
  if (name === "more") return <svg {...common}><path d="M3 8h.01M8 8h.01M13 8h.01" strokeWidth="2" /></svg>;
  if (name === "home") return <svg {...common}><path d="M2 7l6-4 6 4v6H2z" /></svg>;
  if (name === "eye") return <svg {...common}><path d="M1 8s3-4 7-4 7 4 7 4-3 4-7 4-7-4-7-4z" /><circle cx="8" cy="8" r="2" /></svg>;
  if (name === "user") return <svg {...common}><circle cx="8" cy="6" r="2.2" /><path d="M3.5 13c.6-2 2.2-3 4.5-3s3.9 1 4.5 3" /></svg>;
  if (name === "place") return <svg {...common}><path d="M8 14s4-3.4 4-7a4 4 0 1 0-8 0c0 3.6 4 7 4 7z" /><circle cx="8" cy="7" r="1.2" /></svg>;
  if (name === "box") return <svg {...common}><path d="M2 5l6-3 6 3-6 3zM2 5v6l6 3 6-3V5" /></svg>;
  if (name === "wave") return <svg {...common}><path d="M2 8h2l1.5-3 2 6 2-4 1.5 1H14" /></svg>;
  return <svg {...common}><path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z" /></svg>;
}

const css = `
.ux { position: fixed; inset: 0; z-index: 200000; display: flex; flex-direction: column; background: #080808; color: #F5F5F5; font-family: Helvetica, "Helvetica Neue", Arial, sans-serif; font-size: 14px; line-height: 1.4; }
.ux * { box-sizing: border-box; border-radius: 0; }
.ux button, .ux input, .ux select, .ux textarea { font: inherit; color: inherit; background: transparent; border: 0; }
.ux button { cursor: pointer; }
.ux button:focus-visible, .ux select:focus-visible, .ux input:focus-visible, .ux textarea:focus-visible { outline: 1px solid #DE323F; outline-offset: 2px; }
.ux img { display: block; max-width: 100%; }
.next-hide, nextjs-portal { display: none !important; }
.top { height: 50px; display: flex; align-items: center; gap: 14px; padding: 0 14px; border-bottom: 1px solid #252525; background: #080808; }
.mark { font-family: "Passion One", sans-serif; font-size: 22px; letter-spacing: 0.04em; line-height: 1; }
.top input { width: 280px; font-size: 14px; }
.spacer { flex: 1; }
.icon { width: 32px; height: 32px; display: grid; place-items: center; color: #F5F5F5; }
.text, .fold, .ghost, .danger, .add { color: #F5F5F5; }
.primary, .ghost { height: 32px; padding: 0 12px; font-size: 13px; }
.primary { background: #DE323F; }
.ghost { border: 1px solid #252525; }
.tour { display: flex; flex-wrap: wrap; gap: 4px 14px; padding: 8px 16px; background: #111; border-bottom: 1px solid #252525; }
.tour button { padding: 4px 0; font-size: 13px; color: #A0A0A0; }
.body { min-height: 0; flex: 1; display: flex; }
.nav { width: 204px; flex: none; display: flex; flex-direction: column; min-height: 0; background: #080808; border-right: 1px solid #252525; }
.nav-fixed { padding: 14px 10px 0; }
.nav p { margin: 14px 8px 6px; color: #A0A0A0; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; }
.nav button { width: 100%; display: flex; align-items: center; gap: 8px; text-align: left; padding: 6px 8px; font-size: 13px; color: #F5F5F5; border-left: 2px solid transparent; }
.nav button.on { border-left-color: #DE323F; background: #111; }
.nav button svg { flex: none; color: #A0A0A0; }
.nav button.on svg { color: #F5F5F5; }
.chapters { min-height: 0; flex: 1; overflow: auto; padding: 0 10px 16px; }
.chapters button { display: grid; grid-template-columns: 22px 1fr; align-items: baseline; }
.chapters .add { display: flex; margin-top: 8px; color: #A0A0A0; }
.chapters i { width: 18px; color: #A0A0A0; font-style: normal; font-size: 12px; }
.chapters span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chapters em { grid-column: 2; margin: 0; color: #A0A0A0; font-style: normal; font-size: 11px; }
main { min-width: 0; flex: 1; overflow: auto; padding: 22px 24px 40px; background: #080808; }
.inspector { width: 320px; flex: none; overflow: auto; background: #111; border-left: 1px solid #252525; padding: 12px 16px 28px; }
.inspector-head, .head, .chapter-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
.inspector-head { align-items: center; margin-bottom: 12px; }
h1 { margin: 0; font-family: "Passion One", sans-serif; font-weight: 400; font-size: 36px; letter-spacing: 0.01em; line-height: 0.95; }
h2 { margin: 8px 0; font-family: "Passion One", sans-serif; font-weight: 400; font-size: 28px; line-height: 1; }
.home { margin: -22px -24px 0; }
.hero { position: relative; display: block; width: 100%; height: min(42vh, 400px); padding: 0; text-align: left; overflow: hidden; }
.hero img { width: 100%; height: 100%; object-fit: cover; object-position: center 40%; }
.hero-copy { position: absolute; left: 0; right: 0; bottom: 0; padding: 72px 28px 22px; background: linear-gradient(transparent, #080808 92%); }
.kicker, .status, .note, figcaption, em { color: #A0A0A0; font-style: normal; }
.kicker { margin: 0 0 6px; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.hero h1 { max-width: 12ch; font-size: clamp(64px, 6vw, 88px); text-transform: uppercase; }
.hero p, .lead { max-width: 640px; color: #F5F5F5; font-size: 15px; }
.hero .primary { display: inline-grid; place-items: center; margin-top: 12px; }
.chapter-row, .places { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 4px; padding: 4px 0 0; }
.tile, .portrait, .frame, .prop { display: block; padding: 0; text-align: left; position: relative; color: inherit; }
.tile img, .tile .bare-face { width: 100%; aspect-ratio: 16/9; object-fit: cover; background: #111; }
.tile.bare { background: #111; outline: 1px solid #252525; }
.bare-face { display: grid; place-items: center; color: #A0A0A0; font-size: 13px; }
.tile > span:last-child, .portrait > span { position: absolute; left: 0; right: 0; bottom: 0; display: grid; gap: 2px; padding: 36px 12px 10px; background: linear-gradient(transparent, rgba(0,0,0,.88)); }
.tile b, .frame .meta b { font-weight: 500; font-size: 12px; color: #F5F5F5; }
.tile strong, .portrait strong { font-family: "Passion One", sans-serif; font-size: 26px; font-weight: 400; line-height: 1; }
.tile em, .portrait em { font-size: 12px; }
.tile.on img, .portrait.on img, .frame.on img, .prop.on { outline: 1px solid #DE323F; outline-offset: -1px; }
.head { margin: 0 0 16px; }
.lead { margin: 0 0 14px; }
.mood { display: grid; grid-template-columns: 1.5fr 1fr 1fr; grid-auto-rows: 190px; gap: 4px; }
.mood figure, .sheet figure, .thumbs figure { margin: 0; position: relative; }
.mood figure:first-child { grid-row: span 2; }
.mood img, .sheet img { width: 100%; height: 100%; object-fit: cover; }
.mood figcaption, .sheet figcaption, .thumbs figcaption { position: absolute; left: 8px; bottom: 8px; font-size: 12px; color: #F5F5F5; }
.controls { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 16px; }
.controls label { display: grid; gap: 4px; color: #A0A0A0; font-size: 12px; }
.controls select { height: 32px; padding: 0 8px; background: #111; border: 1px solid #252525; min-width: 140px; }
.fold { display: block; margin-top: 14px; padding: 0; color: #A0A0A0; font-size: 13px; }
.cast { display: grid; grid-template-columns: repeat(3, minmax(0, 280px)); gap: 8px; }
.portrait img { width: 100%; aspect-ratio: 3/4; object-fit: cover; object-position: center top; background: #171717; }
.places { grid-template-columns: 1fr 1fr; padding: 0; }
.props { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 8px; }
.prop { background: #111; outline: 1px solid #252525; min-height: 168px; padding: 12px; display: grid; align-content: end; gap: 4px; }
.prop span { color: #A0A0A0; font-size: 12px; }
.prop strong { font-family: "Passion One", sans-serif; font-size: 22px; font-weight: 400; }
.prop em { font-size: 12px; }
.voices article { height: 84px; display: grid; grid-template-columns: 56px 1fr auto auto; gap: 14px; align-items: center; border-bottom: 1px solid #252525; }
.voices img { width: 56px; height: 72px; object-fit: cover; object-position: top; }
.voices p { margin: 2px 0 0; color: #A0A0A0; font-size: 13px; }
.filters { display: flex; gap: 14px; align-items: center; }
.filters button { padding: 0 0 4px; color: #A0A0A0; font-size: 13px; border-bottom: 1px solid transparent; }
.filters button[aria-current="page"] { color: #F5F5F5; border-bottom-color: #DE323F; }
.sheet { columns: 3; column-gap: 8px; }
.sheet figure { break-inside: avoid; margin: 0 0 8px; display: block; }
.sheet img { height: auto; }
.script-empty { max-width: 640px; }
.drop { margin-top: 28px; padding: 28px; border: 1px solid #252525; background: #111; }
.drop h2 { font-size: 32px; }
.row { display: flex; gap: 8px; margin: 14px 0; }
textarea, .original { width: 100%; min-height: 140px; background: #111; border: 1px solid #252525; padding: 12px; color: #F5F5F5; }
.chapter-head { position: relative; margin-bottom: 8px; }
.chapter-head p { margin: 4px 0 0; color: #A0A0A0; font-size: 13px; }
.menu { position: absolute; right: 0; top: 48px; z-index: 3; background: #171717; border: 1px solid #252525; min-width: 200px; padding: 4px 0; }
.menu button { display: block; width: 100%; text-align: left; padding: 8px 12px; font-size: 13px; }
.menu button:last-child { color: #E7B2B6; }
.subnav { display: flex; gap: 18px; margin: 0 0 16px; }
.subnav button { padding: 0 0 6px; color: #A0A0A0; border-bottom: 1px solid transparent; }
.subnav button[aria-current="page"] { color: #F5F5F5; border-bottom-color: #DE323F; }
.plan { width: 100%; border-collapse: collapse; font-size: 13px; }
.plan th { text-align: left; color: #A0A0A0; font-weight: 500; font-size: 12px; padding: 8px; border-bottom: 1px solid #252525; }
.plan td { padding: 9px 8px; border-bottom: 1px solid #252525; vertical-align: top; }
.warn { display: block; margin-top: 4px; color: #E6C36A; font-size: 12px; }
.board { display: grid; gap: 8px 8px; }
.board.d-2 { grid-template-columns: 1fr 1fr; }
.board.d-3 { grid-template-columns: repeat(3, 1fr); }
.board.d-4 { grid-template-columns: repeat(4, 1fr); }
.board.d-compact { grid-template-columns: repeat(6, 1fr); }
.frame img, .frame .missing { width: 100%; aspect-ratio: 16/9; object-fit: contain; background: #000; }
.missing { display: grid; place-items: center; color: #A0A0A0; background: #111; outline: 1px solid #252525; font-size: 13px; }
.missing.tall { min-height: 52vh; }
.frame { min-width: 0; }
.frame .meta { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 8px; min-width: 0; padding: 6px 0 4px; font-size: 12px; }
.frame .meta em, .frame .meta strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.frame .meta strong { grid-column: 1 / -1; margin: 0; font-weight: 500; color: #F5F5F5; font-size: 13px; }
.play { position: absolute; left: 8px; top: 8px; font-style: normal; font-size: 12px; background: rgba(0,0,0,.6); padding: 3px 6px; }
.stage img { width: 100%; max-height: calc(100vh - 220px); object-fit: contain; background: #000; }
.anchor { width: 100%; max-height: 160px; object-fit: cover; object-position: top; }
.thumbs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.thumbs img { width: 100%; height: 84px; object-fit: cover; object-position: top; background: #171717; }
.thumbs figcaption { position: static; display: block; margin-top: 3px; color: #A0A0A0; font-size: 11px; }
.thumbs.wide img { height: 72px; }
.sheet-side .primary, .sheet-side .ghost { width: 100%; margin-top: 8px; }
.danger { display: block; margin-top: 22px; padding: 0; text-align: left; color: #E7B2B6; font-size: 13px; }
dl { display: grid; gap: 7px; margin: 10px 0; }
dl div { display: grid; grid-template-columns: 96px 1fr; gap: 8px; }
dt { color: #A0A0A0; font-size: 12px; }
dd { margin: 0; font-size: 13px; }
.compare { display: grid; gap: 4px; margin-bottom: 8px; }
.compare img { width: 100%; aspect-ratio: 16/9; object-fit: contain; background: #000; }
.compare p { margin: 0; color: #A0A0A0; font-size: 12px; }
.status { margin: 0 0 8px; font-size: 12px; }
@media (max-width: 1200px) {
  .chapter-row, .cast { grid-template-columns: 1fr 1fr; }
  .board.d-4 { grid-template-columns: repeat(3, 1fr); }
}
`;
