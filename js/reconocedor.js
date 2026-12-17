// Reconocimiento de voz dentro del teléfono.
// Corre en un hilo aparte para que la pantalla no se congele.
// Recibe el audio en memoria, devuelve texto y borra el audio.

import * as ort from "../motor/ort.wasm.min.mjs";
import tokenizador from "../motor/llama-tokenizer.js";

ort.env.wasm.wasmPaths = new URL("../motor/", import.meta.url).href;
ort.env.wasm.numThreads = 1; // funciona en cualquier alojamiento, sin permisos especiales

const CAPAS = 6;
const CABEZAS = 8;
const DIMENSION = 36;
const INICIO = 1;
const FIN = 2;

let codificador;
let decodificador;

async function cargar() {
  const t0 = performance.now();
  const base = new URL("../modelo/", import.meta.url);
  const opciones = { executionProviders: ["wasm"] };
  codificador = await ort.InferenceSession.create(new URL("encoder_model.onnx", base).href, opciones);
  decodificador = await ort.InferenceSession.create(new URL("decoder_model_merged.onnx", base).href, opciones);
  return performance.now() - t0;
}

function memoriaVacia() {
  const memoria = {};
  for (let i = 0; i < CAPAS; i++) {
    for (const parte of ["decoder", "encoder"]) {
      for (const tipo of ["key", "value"]) {
        memoria[`past_key_values.${i}.${parte}.${tipo}`] =
          new ort.Tensor("float32", new Float32Array(0), [0, CABEZAS, 1, DIMENSION]);
      }
    }
  }
  return memoria;
}

/** Elige la palabra más probable y calcula qué tan segura es la elección. */
function elegir(logits) {
  let mejor = 0;
  for (let i = 1; i < logits.length; i++) if (logits[i] > logits[mejor]) mejor = i;
  let suma = 0;
  for (let i = 0; i < logits.length; i++) suma += Math.exp(logits[i] - logits[mejor]);
  return { ficha: mejor, logProbabilidad: -Math.log(suma) };
}

/** Detecta cuando el modelo se atora repitiendo lo mismo. */
function seRepite(fichas) {
  for (const n of [2, 3, 4, 6]) {
    if (fichas.length < n * 4) continue;
    const cola = fichas.slice(-n).join();
    if ([2, 3, 4].every((k) => fichas.slice(-n * k, -n * (k - 1)).join() === cola)) return true;
  }
  return false;
}

async function transcribir(audio) {
  const t0 = performance.now();
  const maximo = Math.max(4, Math.trunc((audio.length / 16000) * 6.5));
  const entrada = new ort.Tensor("float32", audio, [1, audio.length]);
  const { last_hidden_state: codificado } = await codificador.run({ input_values: entrada });
  audio.fill(0); // el audio deja de existir en cuanto se convierte en rasgos numéricos

  const memoria = memoriaVacia();
  const fichas = [];
  let siguiente = INICIO;
  let sumaLog = 0;
  let pasos = 0;
  let atorado = false;

  for (let i = 0; i < maximo; i++) {
    const salida = await decodificador.run({
      input_ids: new ort.Tensor("int64", BigInt64Array.from([BigInt(siguiente)]), [1, 1]),
      encoder_hidden_states: codificado,
      use_cache_branch: new ort.Tensor("bool", [i > 0]),
      ...memoria,
    });
    const { ficha, logProbabilidad } = elegir(salida.logits.data);
    sumaLog += logProbabilidad;
    pasos++;
    if (ficha === FIN) break;
    fichas.push(ficha);
    if (seRepite(fichas)) { atorado = true; break; }
    siguiente = ficha;
    for (const nombre of Object.keys(memoria)) {
      if (i === 0 || nombre.includes(".decoder.")) {
        memoria[nombre] = salida[nombre.replace("past_key_values", "present")];
      }
    }
  }
  return {
    texto: fichas.length ? tokenizador.decode([INICIO, ...fichas]).trim() : "",
    confianza: atorado || !fichas.length ? 0 : Math.exp(sumaLog / pasos),
    ms: performance.now() - t0,
  };
}

self.onmessage = async ({ data }) => {
  try {
    if (data.tipo === "cargar") {
      self.postMessage({ id: data.id, ok: true, ms: await cargar() });
    } else if (data.tipo === "transcribir") {
      self.postMessage({ id: data.id, ok: true, ...(await transcribir(data.audio)) });
    }
  } catch (error) {
    self.postMessage({ id: data.id, ok: false, error: String(error?.message || error) });
  }
};
