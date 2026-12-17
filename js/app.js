import { TAREAS, LIMITES, evaluar } from "./tareas.js";
import { Grabadora, medir } from "./audio.js";

const $ = (id) => document.getElementById(id);
const SEGUNDOS_MAXIMOS = 20;
const CLAVE_DATOS = "prueba-voz-datos";
const CLAVE_CODIGO = "prueba-voz-codigo";

// ---------- Guardado local: solo números y códigos, nunca audio ni frases ----------

const leer = (clave, defecto) => {
  try { return JSON.parse(localStorage.getItem(clave)) ?? defecto; } catch { return defecto; }
};
const guardar = (clave, valor) => {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin espacio o modo privado */ }
};

let registros = leer(CLAVE_DATOS, []);
let codigo = leer(CLAVE_CODIGO, "");

// ---------- Avisos ----------

function mostrarError(texto) {
  $("error").textContent = texto;
  $("error").hidden = !texto;
}

function actualizarRed() {
  const sin = !navigator.onLine;
  $("red").textContent = sin ? "Sin conexión" : "Con conexión";
  $("red").classList.toggle("sin", sin);
}
addEventListener("online", actualizarRed);
addEventListener("offline", actualizarRed);

// ---------- Descarga para usar sin conexión ----------

const mb = (bytes) => (bytes / 1e6).toFixed(0);

async function leerLista() {
  const respuesta = await fetch("archivos.json");
  if (!respuesta.ok) throw new Error("No se encontró la lista de archivos");
  return respuesta.json();
}

// En GitHub Pages varias aplicaciones comparten dirección: solo se tocan los archivos de esta.
async function versionesPrevias(lista) {
  return (await caches.keys()).filter((n) => n.startsWith("voz-") && n !== lista.version);
}

async function estaCompleta(lista) {
  if (!(await caches.has(lista.version))) return false;
  const cache = await caches.open(lista.version);
  for (const { ruta } of lista.archivos) if (!(await cache.match(ruta))) return false;
  return true;
}

async function descargar(lista, alAvanzar) {
  const cache = await caches.open(lista.version);
  const total = lista.archivos.reduce((n, a) => n + a.bytes, 0);
  let listos = 0;
  for (const { ruta, bytes } of lista.archivos) {
    if (!(await cache.match(ruta))) {
      const respuesta = await fetch(`${ruta}?v=${lista.version}`, { cache: "no-store" });
      if (!respuesta.ok) throw new Error(`No se pudo descargar ${ruta}`);
      const partes = [];
      let recibidos = 0;
      const lector = respuesta.body.getReader();
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        partes.push(value);
        recibidos += value.length;
        alAvanzar(listos + recibidos, total);
      }
      if (recibidos !== bytes) throw new Error(`La descarga de ${ruta} quedó incompleta`);
      await cache.put(ruta, new Response(new Blob(partes), {
        headers: { "Content-Type": respuesta.headers.get("Content-Type") || "application/octet-stream" },
      }));
    }
    listos += bytes;
    alAvanzar(listos, total);
  }
  const respuestaLista = new Response(JSON.stringify(lista), { headers: { "Content-Type": "application/json" } });
  await cache.put("archivos.json", respuestaLista);
  // Se quitan versiones anteriores solo cuando la nueva está completa.
  for (const nombre of await versionesPrevias(lista)) await caches.delete(nombre);
}

// ---------- Reconocedor ----------

let hilo;
let siguienteId = 0;
const pendientes = new Map();
let msCarga = 0;

function pedir(mensaje, transferir = []) {
  return new Promise((resolver, rechazar) => {
    const id = siguienteId++;
    pendientes.set(id, { resolver, rechazar });
    hilo.postMessage({ ...mensaje, id }, transferir);
  });
}

async function encender() {
  hilo = new Worker(new URL("./reconocedor.js", import.meta.url), { type: "module" });
  hilo.onmessage = ({ data }) => {
    const p = pendientes.get(data.id);
    pendientes.delete(data.id);
    if (!p) return;
    data.ok ? p.resolver(data) : p.rechazar(new Error(data.error));
  };
  hilo.onerror = (e) => {
    for (const p of pendientes.values()) p.rechazar(new Error(e.message || "No se pudo iniciar el reconocedor"));
    pendientes.clear();
  };
  msCarga = (await pedir({ tipo: "cargar" })).ms;
}

// ---------- Tarea oral ----------

const grabadora = new Grabadora();
let tarea = TAREAS[0];
let fase = "lista"; // lista, abriendo, grabando, analizando
let reloj;
let registroActual;
const intentos = {};

function pintarPestanas() {
  $("pestanas").replaceChildren(...TAREAS.map((t, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `Tarea ${i + 1}`;
    if (t === tarea) b.setAttribute("aria-current", "true");
    b.disabled = fase !== "lista";
    b.onclick = () => elegirTarea(t);
    return b;
  }));
}

function elegirTarea(nueva) {
  tarea = nueva;
  $("personaje").textContent = tarea.personaje;
  $("dice").textContent = tarea.dice;
  $("instruccion").textContent = tarea.instruccion;
  $("resultado").hidden = true;
  globalThis.speechSynthesis?.cancel();
  cambiarFase("lista", "Toca para hablar y vuelve a tocar al terminar.");
}

function cambiarFase(nueva, estado) {
  fase = nueva;
  const boton = $("grabar");
  boton.classList.toggle("grabando", fase === "grabando");
  boton.disabled = fase === "abriendo" || fase === "analizando";
  if (fase !== "grabando") boton.style.setProperty("--nivel", 0);
  $("grabar-texto").textContent = fase === "grabando" ? "Terminar" : fase === "analizando" ? "Un momento" : "Hablar";
  $("estado").textContent = estado;
  pintarPestanas();
}

function explicarMicrofono(error) {
  if (!window.isSecureContext) return "El micrófono solo funciona si la dirección empieza con https.";
  if (error?.name === "NotAllowedError") return "Falta el permiso del micrófono. Actívalo en los ajustes del navegador y vuelve a intentar.";
  if (error?.name === "NotFoundError") return "No se encontró un micrófono en este equipo.";
  return "No se pudo abrir el micrófono. Cierra otras aplicaciones que lo estén usando y vuelve a intentar.";
}

async function empezar() {
  mostrarError("");
  $("resultado").hidden = true;
  globalThis.speechSynthesis?.cancel();
  cambiarFase("abriendo", "Abriendo el micrófono…");
  grabadora.alCambiarNivel = (n) => $("grabar").style.setProperty("--nivel", Math.min(1, n * 9).toFixed(2));
  try {
    await grabadora.iniciar();
  } catch (error) {
    cambiarFase("lista", "Toca para hablar y vuelve a tocar al terminar.");
    mostrarError(explicarMicrofono(error));
    return;
  }
  let quedan = SEGUNDOS_MAXIMOS;
  cambiarFase("grabando", `Te escucho. Quedan ${quedan} segundos.`);
  reloj = setInterval(() => {
    quedan--;
    if (quedan <= 0) terminar();
    else $("estado").textContent = `Te escucho. Quedan ${quedan} segundos.`;
  }, 1000);
}

async function terminar() {
  if (fase !== "grabando") return;
  clearInterval(reloj);
  cambiarFase("analizando", "Analizando en tu teléfono…");
  const t0 = performance.now();
  try {
    const audio = await grabadora.detener();
    const { nivel, pausas, segundosVoz, recorte } = medir(audio, LIMITES.pausaLarga);
    audio.fill(0);

    let lectura = { texto: "", confianza: 0 };
    if (nivel >= LIMITES.nivelMinimo && segundosVoz >= LIMITES.segundosMinimos) {
      lectura = await pedir({ tipo: "transcribir", audio: recorte }, [recorte.buffer]);
    }
    const orientacion = evaluar(tarea, { ...lectura, segundos: segundosVoz, nivel, pausas });
    const ms = performance.now() - t0;

    const previo = intentos[tarea.id];
    const pendientesAntes = previo?.pendientes ?? null;
    if (orientacion.estado === "orientar") {
      intentos[tarea.id] = { n: (previo?.n ?? 0) + 1, pendientes: orientacion.prioridades.map((p) => p.id) };
    }
    registroActual = {
      fecha: new Date().toISOString(),
      codigo,
      tarea: tarea.id,
      intento: intentos[tarea.id]?.n ?? 0,
      conexion: navigator.onLine ? "con" : "sin",
      segundos_voz: +segundosVoz.toFixed(1),
      ms_respuesta: Math.round(ms),
      ms_carga_modelo: Math.round(msCarga),
      confianza: +lectura.confianza.toFixed(2),
      estado: orientacion.estado,
      motivo: orientacion.motivo,
      tarea_lograda: orientacion.cumplida ? "si" : "no",
      prioridades: orientacion.prioridades.map((p) => p.id).join("+"),
      entendio_bien: "",
      equipo: describirEquipo(),
    };
    registros.push(registroActual);
    guardar(CLAVE_DATOS, registros);
    mostrarResultado(orientacion, lectura.texto, pendientesAntes);
    pintarResumen();
    cambiarFase("lista", "Toca para hablar y vuelve a tocar al terminar.");
  } catch (error) {
    console.error(error);
    cambiarFase("lista", "Toca para hablar y vuelve a tocar al terminar.");
    mostrarError("No se pudo analizar la respuesta. Si vuelve a ocurrir, cierra y abre la prueba.");
  }
}

function mostrarResultado(orientacion, texto, pendientesAntes) {
  const ahora = orientacion.prioridades.map((p) => p.id);
  const corregido = orientacion.estado === "orientar" && pendientesAntes?.some((id) => !ahora.includes(id));
  $("titulo").textContent = orientacion.titulo;
  $("mensaje").textContent =
    orientacion.mensaje + (corregido ? " Además, mejoraste lo que te sugerí antes." : "");
  $("prioridades").replaceChildren(...orientacion.prioridades.map((p) => {
    const li = document.createElement("li");
    li.append(p.ayuda);
    const modelo = document.createElement("strong");
    modelo.lang = "en";
    modelo.textContent = p.modelo;
    li.append(modelo);
    return li;
  }));
  $("transcripcion").textContent = texto || "nada";
  document.querySelector(".control").hidden = orientacion.motivo === "sin_voz";
  $("gracias").textContent = "";
  for (const b of $("acierto").querySelectorAll("button")) b.setAttribute("aria-pressed", "false");
  $("resultado").hidden = false;
  $("resultado").focus({ preventScroll: true });
  $("resultado").scrollIntoView({ block: "nearest", behavior: "smooth" });
}

$("grabar").onclick = () => (fase === "grabando" ? terminar() : empezar());
$("reintentar").onclick = empezar;
$("acierto").onclick = ({ target }) => {
  const valor = target.dataset?.valor;
  if (!valor || !registroActual) return;
  registroActual.entendio_bien = valor;
  guardar(CLAVE_DATOS, registros);
  for (const b of $("acierto").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === target));
  $("gracias").textContent = "Gracias, quedó anotado.";
  pintarResumen();
};

// ---------- Escuchar al personaje, solo con voces instaladas en el teléfono ----------

function vozLocal() {
  return globalThis.speechSynthesis?.getVoices().find((v) => v.localService && v.lang.startsWith("en"));
}
function revisarVoz() { $("escuchar").hidden = !vozLocal(); }
globalThis.speechSynthesis?.addEventListener?.("voiceschanged", revisarVoz);
$("escuchar").onclick = () => {
  const frase = new SpeechSynthesisUtterance(tarea.dice);
  frase.voice = vozLocal();
  frase.lang = "en-US";
  frase.rate = 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(frase);
};

// ---------- Datos de la prueba ----------

function describirEquipo() {
  const ua = navigator.userAgent;
  const sistema =
    /iPhone OS ([\d_]+)/.exec(ua)?.[1].replace(/_/g, ".").replace(/^/, "iOS ") ||
    /Android ([\d.]+)/.exec(ua)?.[0] || (/Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac o iPad" : "Otro");
  const memoria = navigator.deviceMemory ? `, ${navigator.deviceMemory} GB` : "";
  return `${sistema}, ${navigator.hardwareConcurrency || "?"} núcleos${memoria}`;
}

const mediana = (v) => (v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] : null);

function pintarResumen() {
  const conVoz = registros.filter((r) => r.motivo !== "sin_voz");
  const opiniones = conVoz.filter((r) => r.entendio_bien);
  const m = mediana(conVoz.map((r) => r.ms_respuesta));
  const filas = [
    ["Código", codigo || "Sin código"],
    ["Equipo", describirEquipo()],
    ["Intentos", registros.length],
    ["Intentos sin conexión", registros.filter((r) => r.conexion === "sin").length],
    ["Tiempo de respuesta habitual", m === null ? "Sin datos" : `${(m / 1000).toFixed(1)} s`],
    ["Frases bien entendidas", opiniones.length ? `${opiniones.filter((r) => r.entendio_bien === "si").length} de ${opiniones.length}` : "Sin datos"],
    ["Preparación del modelo", `${(msCarga / 1000).toFixed(1)} s`],
  ];
  $("resumen").replaceChildren(...filas.flatMap(([nombre, valor]) => {
    const dt = document.createElement("dt");
    dt.textContent = nombre;
    const dd = document.createElement("dd");
    dd.textContent = valor;
    return [dt, dd];
  }));
}

function comoCSV() {
  const columnas = ["fecha", "codigo", "tarea", "intento", "conexion", "segundos_voz", "ms_respuesta", "ms_carga_modelo",
    "confianza", "estado", "motivo", "tarea_lograda", "prioridades", "entendio_bien", "equipo"];
  // Evita que una hoja de cálculo interprete el texto como fórmula.
  const celda = (v) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  return [columnas.join(","), ...registros.map((r) => columnas.map((c) => celda(r[c])).join(","))].join("\r\n");
}

$("compartir").onclick = async () => {
  const nombre = `prueba-voz-${(codigo || "sin-codigo").replace(/[^\w-]/g, "")}.csv`;
  const archivo = new File(["\ufeff" + comoCSV()], nombre, { type: "text/csv" });
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(archivo);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  $("aviso-datos").textContent = "El archivo quedó en tus descargas.";
};
$("copiar").onclick = async () => {
  try {
    await navigator.clipboard.writeText(comoCSV());
    $("aviso-datos").textContent = "Copiado. Ya puedes pegarlo en un mensaje.";
  } catch {
    $("aviso-datos").textContent = "No se pudo copiar. Usa «Compartir resultados».";
  }
};
let confirmando;
$("borrar").onclick = () => {
  if (!confirmando) {
    $("borrar").textContent = "Toca otra vez para borrar";
    confirmando = setTimeout(() => { confirmando = undefined; $("borrar").textContent = "Borrar mis datos"; }, 4000);
    return;
  }
  clearTimeout(confirmando);
  confirmando = undefined;
  $("borrar").textContent = "Borrar mis datos";
  registros = [];
  registroActual = undefined;
  for (const k of Object.keys(intentos)) delete intentos[k];
  try { localStorage.removeItem(CLAVE_DATOS); } catch { /* nada que borrar */ }
  $("resultado").hidden = true;
  $("aviso-datos").textContent = "Se borraron los resultados de este teléfono.";
  pintarResumen();
};

// ---------- Arranque ----------

async function abrirPractica() {
  $("avance").hidden = false;
  $("avance-texto").textContent = "Preparando el reconocedor…";
  $("barra").removeAttribute("value");
  await encender();
  $("preparar").hidden = true;
  $("practica").hidden = false;
  $("datos").hidden = false;
  revisarVoz();
  elegirTarea(TAREAS[0]);
  pintarResumen();
}

async function iniciar() {
  actualizarRed();
  $("codigo").value = codigo;
  const faltante = !window.isSecureContext
    ? "Abre esta prueba desde una dirección que empiece con https. Sin ella, el teléfono no permite usar el micrófono."
    : !("serviceWorker" in navigator) || !("caches" in window) || !("AudioWorkletNode" in window) || typeof WebAssembly !== "object"
      ? "Este navegador no es compatible. Actualízalo, o usa Safari en iPhone o Chrome en Android."
      : "";
  if (faltante) {
    mostrarError(faltante);
    return;
  }

  await navigator.serviceWorker.register("sw.js");
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((r) => {
      navigator.serviceWorker.addEventListener("controllerchange", r, { once: true });
      setTimeout(r, 3000);
    });
  }

  const lista = await leerLista();
  $("tamano").textContent = mb(lista.archivos.reduce((n, a) => n + a.bytes, 0));

  if (codigo && (await estaCompleta(lista))) {
    await abrirPractica();
    return;
  }
  if ((await versionesPrevias(lista)).length) $("descargar").textContent = "Actualizar la prueba";

  $("descargar").disabled = false;
  $("descargar").onclick = async () => {
    mostrarError("");
    codigo = $("codigo").value.trim().toUpperCase();
    if (!codigo) {
      mostrarError("Escribe tu código de voluntario para continuar.");
      $("codigo").focus();
      return;
    }
    guardar(CLAVE_CODIGO, codigo);
    $("descargar").disabled = true;
    $("avance").hidden = false;
    try {
      const habiaOtra = (await versionesPrevias(lista)).length > 0;
      navigator.storage?.persist?.(); // pide al teléfono no borrar los archivos por falta de uso
      await descargar(lista, (hechos, total) => {
        $("barra").value = (hechos / total) * 100;
        $("avance-texto").textContent = `${mb(hechos)} de ${mb(total)} MB`;
      });
      if (habiaOtra) { location.reload(); return; }
      await abrirPractica();
    } catch (error) {
      console.error(error);
      $("descargar").disabled = false;
      $("avance").hidden = true;
      $("descargar").textContent = "Reintentar la descarga";
      mostrarError("La descarga se interrumpió. Revisa tu conexión y toca «Reintentar»; seguirá donde se quedó.");
    }
  };
}

iniciar().catch((error) => {
  console.error(error);
  mostrarError("No se pudo iniciar la prueba. Revisa tu conexión y vuelve a abrir la página.");
});
