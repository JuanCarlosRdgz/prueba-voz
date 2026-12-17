// Comprueba las reglas de retroalimentación:  node herramientas/probar_reglas.mjs
import { TAREAS, evaluar } from "../js/tareas.js";

const T = Object.fromEntries(TAREAS.map((t) => [t.id, t]));
const base = { confianza: 0.9, segundos: 4, nivel: 0.1, pausas: 0 };

// [tarea, lo que se dijo, prioridades esperadas, ¿cumplió la tarea?]
const casos = [
  ["companero", "Hi Alex! My name is Sofía. I'm from Mexicali.", [], true],
  ["companero", "Hello, I'm Carlos and I live in Tijuana.", [], true],
  ["companero", "My name is Luis. I from Mexicali.", ["falta_am"], true],
  ["companero", "My name Luis. I am of Mexicali.", ["origen", "am_of"], false],
  ["companero", "I'm from Tecate.", ["nombre"], false],
  ["companero", "Hello Alex, nice to meet you.", ["nombre", "origen"], false],
  ["recomendar", "You should visit the beach because it's beautiful.", [], true],
  ["recomendar", "You can to go to the beach because is very nice.", ["because_sin_sujeto", "can_to"], true],
  ["recomendar", "Visit the museum.", ["razon"], false],
  ["recomendar", "You should go to Playas. The people is friendly and it is fun.", ["people_is"], true],
  ["viaje", "I went to San Diego yesterday to visit my aunt.", [], true],
  ["viaje", "I go to San Diego yesterday to visit my aunt.", ["pasado"], true],
  ["viaje", "I went to San Diego for visit my aunt.", ["for_proposito"], true],
  ["viaje", "I visited my aunt.", ["lugar"], false],
  ["viaje", "I went to San Diego.", ["proposito"], false],
];

let fallas = 0;
const revisar = (nombre, ok, detalle) => { if (!ok) { fallas++; console.log("FALLA", nombre, detalle); } };
for (const [id, texto, esperadas, cumplida] of casos) {
  const r = evaluar(T[id], { ...base, texto });
  const ids = r.prioridades.map((p) => p.id);
  revisar(`${id}: ${texto}`, ids.join() === esperadas.join() && r.cumplida === cumplida, { ids, cumplida: r.cumplida });
  revisar(`máximo dos: ${texto}`, r.prioridades.length <= 2, ids);
}
for (const t of TAREAS) {
  const r = evaluar(t, { ...base, texto: t.ejemplo });
  revisar(`ejemplo de ${t.id}`, r.cumplida && !r.prioridades.length, r);
}
const dudoso = evaluar(T.viaje, { ...base, confianza: 0.2, texto: "I go to San Diego" });
revisar("dudoso no corrige", dudoso.estado === "repetir" && !dudoso.prioridades.length, dudoso);
const ajeno = evaluar(T.viaje, { ...base, confianza: 0.61, texto: "He went to Toss and he got yesterday" });
revisar("sin metas y poca confianza: repetir", ajeno.motivo === "dudoso", ajeno);
const silencio = evaluar(T.viaje, { ...base, nivel: 0.001, texto: "" });
revisar("silencio pide repetir", silencio.motivo === "sin_voz", silencio);
const pausado = evaluar(T.viaje, { ...base, pausas: 2, texto: T.viaje.ejemplo });
revisar("pausas solo si no hay otra prioridad", pausado.prioridades[0]?.id === "pausas", pausado);

console.log(fallas ? `${fallas} fallas` : `Correcto: ${casos.length + TAREAS.length + 4} casos`);
process.exit(fallas ? 1 : 0);
