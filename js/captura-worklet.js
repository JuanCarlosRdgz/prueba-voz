// Pasa el sonido del micrófono a la página en bloques pequeños.
class Captura extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bloque = new Float32Array(2048);
    this.n = 0;
  }
  process([entrada]) {
    const canal = entrada[0];
    if (!canal) return true;
    for (let i = 0; i < canal.length; i++) {
      this.bloque[this.n++] = canal[i];
      if (this.n === this.bloque.length) {
        const lleno = this.bloque;
        this.bloque = new Float32Array(2048);
        this.n = 0;
        this.port.postMessage(lleno, [lleno.buffer]);
      }
    }
    return true;
  }
}
registerProcessor("captura", Captura);
