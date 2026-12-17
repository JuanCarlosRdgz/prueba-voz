// Captura del micrófono. El audio vive solo en la memoria y nunca se escribe en un archivo.

const FRECUENCIA = 16000; // la que necesita el modelo

/** Convierte el audio a 16 kHz con un filtro que evita distorsión. */
export function remuestrear(entrada, origen, destino = FRECUENCIA) {
  if (origen === destino) return entrada.slice();
  const razon = origen / destino;
  const corte = Math.min(1, 1 / razon);
  const radio = Math.ceil(16 * Math.max(1, razon));
  const salida = new Float32Array(Math.floor(entrada.length / razon));
  for (let i = 0; i < salida.length; i++) {
    const centro = i * razon;
    const desde = Math.max(0, Math.ceil(centro - radio));
    const hasta = Math.min(entrada.length - 1, Math.floor(centro + radio));
    let suma = 0;
    let peso = 0;
    for (let j = desde; j <= hasta; j++) {
      const x = j - centro;
      const s = x === 0 ? 1 : Math.sin(Math.PI * x * corte) / (Math.PI * x * corte);
      const p = s * (0.5 + 0.5 * Math.cos((Math.PI * x) / (radio + 1)));
      suma += entrada[j] * p;
      peso += p;
    }
    salida[i] = suma / peso;
  }
  return salida;
}

/** Mide volumen y pausas, y recorta el silencio de los extremos. */
export function medir(audio, pausaLarga, frecuencia = FRECUENCIA) {
  const marco = Math.round(frecuencia * 0.03);
  const niveles = [];
  for (let i = 0; i + marco <= audio.length; i += marco) {
    let s = 0;
    for (let j = i; j < i + marco; j++) s += audio[j] * audio[j];
    niveles.push(Math.sqrt(s / marco));
  }
  const orden = [...niveles].sort((a, b) => a - b);
  const alto = orden[Math.floor(orden.length * 0.95)] || 0;
  const bajo = orden[Math.floor(orden.length * 0.1)] || 0;
  const umbral = Math.max(0.004, bajo + (alto - bajo) * 0.12);
  const primero = niveles.findIndex((n) => n > umbral);
  if (primero < 0) return { nivel: alto, pausas: 0, segundosVoz: 0, recorte: audio };
  let ultimo = niveles.length - 1;
  while (niveles[ultimo] <= umbral) ultimo--;

  let pausas = 0;
  let racha = 0;
  for (let i = primero; i <= ultimo; i++) {
    if (niveles[i] <= umbral) racha++;
    else {
      if (racha * 0.03 >= pausaLarga) pausas++;
      racha = 0;
    }
  }
  const margen = Math.round(frecuencia * 0.25);
  const recorte = audio.slice(
    Math.max(0, primero * marco - margen),
    Math.min(audio.length, (ultimo + 1) * marco + margen),
  );
  return { nivel: alto, pausas, segundosVoz: (ultimo - primero + 1) * 0.03, recorte };
}

export class Grabadora {
  #contexto;
  #flujo;
  #nodo;
  #partes = [];
  alCambiarNivel = () => {};

  async iniciar() {
    this.#partes = [];
    this.#flujo = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    try {
      this.#contexto = new AudioContext();
      await this.#contexto.resume();
      await this.#contexto.audioWorklet.addModule(new URL("./captura-worklet.js", import.meta.url).href);
      const fuente = this.#contexto.createMediaStreamSource(this.#flujo);
      this.#nodo = new AudioWorkletNode(this.#contexto, "captura", { numberOfOutputs: 1 });
      this.#nodo.port.onmessage = ({ data }) => {
        this.#partes.push(data);
        let s = 0;
        for (const v of data) s += v * v;
        this.alCambiarNivel(Math.sqrt(s / data.length));
      };
      // Se conecta a la salida con volumen cero: algunos navegadores lo exigen para procesar.
      const mudo = this.#contexto.createGain();
      mudo.gain.value = 0;
      fuente.connect(this.#nodo).connect(mudo).connect(this.#contexto.destination);
    } catch (error) {
      await this.#soltar();
      throw error;
    }
  }

  /** Detiene, apaga el micrófono y entrega el audio a 16 kHz. */
  async detener() {
    const frecuencia = this.#contexto.sampleRate;
    await this.#soltar();
    const total = this.#partes.reduce((n, p) => n + p.length, 0);
    const junto = new Float32Array(total);
    let i = 0;
    for (const parte of this.#partes) {
      junto.set(parte, i);
      i += parte.length;
      parte.fill(0);
    }
    this.#partes = [];
    const audio = remuestrear(junto, frecuencia);
    junto.fill(0);
    return audio;
  }

  async #soltar() {
    this.#flujo?.getTracks().forEach((pista) => pista.stop());
    if (this.#nodo) this.#nodo.port.onmessage = null;
    if (this.#contexto && this.#contexto.state !== "closed") await this.#contexto.close();
    this.#flujo = this.#nodo = undefined;
  }
}
