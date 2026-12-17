// Tareas y reglas de retroalimentación.
// Este archivo es el que más conviene revisar con los docentes de inglés:
// cada tarea indica qué se espera lograr y qué se le dice al estudiante.

/** Deja el texto en minúsculas, sin puntuación y sin contracciones. */
export function normalizar(texto) {
  return (" " + texto.toLowerCase() + " ")
    .replace(/[’`´]/g, "'")
    .replace(/\bi'm\b/g, "i am")
    .replace(/\b(it|that|there|he|she|name|what)'s\b/g, "$1 is")
    .replace(/\b(you|they|we)'re\b/g, "$1 are")
    .replace(/\bi'd\b/g, "i would")
    .replace(/[^a-z0-9'\s]/g, " ")
    .replace(/\s+/g, " ");
}

const PASADO_CON_AYER =
  /\b(i|we)\s+(go|visit|buy|travel|see|eat|take|cross|drive|walk)\b/;

const CORRECCION_PASADO = {
  go: "went", visit: "visited", buy: "bought", travel: "traveled",
  see: "saw", eat: "ate", take: "took", cross: "crossed",
  drive: "drove", walk: "walked",
};

export const TAREAS = [
  {
    id: "companero",
    nivel: "A1",
    situacion: "Vida escolar",
    personaje: "Alex, tu nuevo compañero",
    dice: "Hi! I'm Alex. What's your name, and where are you from?",
    instruccion: "Dile tu nombre y de dónde eres. Puedes inventar los datos.",
    ejemplo: "Hi Alex! My name is Sofía. I'm from Mexicali.",
    metas: [
      {
        id: "nombre",
        logro: "tu nombre",
        patron: /\b(my name is|i am(?! from)|call me|my name)\b/,
        ayuda: "No reconocí tu nombre. Puedes empezar así:",
        modelo: "My name is Sofía.",
      },
      {
        id: "origen",
        logro: "de dónde eres",
        patron: /\b(i am from|i come from|i live in|i was born in|i from|from)\b/,
        ayuda: "No reconocí de dónde eres. Puedes decirlo así:",
        modelo: "I'm from Mexicali.",
      },
    ],
    expresiones: [
      {
        id: "falta_am",
        patron: /\bi from\b/,
        ayuda: "Antes de «from» hace falta «am». Prueba así:",
        modelo: "I'm from Mexicali.",
      },
      {
        id: "am_of",
        patron: /\bi am of\b/,
        ayuda: "Para decir de dónde eres se usa «from», no «of». Prueba así:",
        modelo: "I'm from Mexicali.",
      },
      {
        id: "falta_is_nombre",
        patron: /\bmy name (?!is\b)[a-z]+/,
        ayuda: "Después de «my name» va «is». Prueba así:",
        modelo: "My name is Sofía.",
      },
    ],
  },
  {
    id: "recomendar",
    nivel: "A2",
    situacion: "Turismo",
    personaje: "Emma, una visitante",
    dice: "I have one free afternoon here. What place should I visit, and why?",
    instruccion: "Recomiéndale un lugar de tu ciudad y dile por qué vale la pena.",
    ejemplo: "You should visit the beach because it is beautiful and quiet.",
    metas: [
      {
        id: "recomendacion",
        logro: "qué lugar recomiendas",
        patron: /\b(should|can|could|recommend|visit|go to|try|see)\b/,
        ayuda: "No reconocí tu recomendación. Puedes empezar así:",
        modelo: "You should visit the beach.",
      },
      {
        id: "razon",
        logro: "por qué vale la pena",
        patron: /\b(because|so you can|it is|is (very |really |so )?(beautiful|nice|fun|famous|interesting|quiet|delicious|good|great)|there (is|are)|you can)\b/,
        ayuda: "Falta la razón. Únela con «because»:",
        modelo: "…because it is beautiful.",
      },
    ],
    expresiones: [
      {
        id: "because_sin_sujeto",
        patron: /\bbecause (is|are|has|have)\b/,
        ayuda: "En inglés siempre se dice quién o qué: después de «because» agrega «it». Prueba así:",
        modelo: "…because it is beautiful.",
      },
      {
        id: "can_to",
        patron: /\b(can|should|could|must) to\b/,
        ayuda: "Después de «can» o «should» no se usa «to». Prueba así:",
        modelo: "You should visit the beach.",
      },
      {
        id: "people_is",
        patron: /\bpeople is\b/,
        ayuda: "«People» es plural en inglés, así que va con «are». Prueba así:",
        modelo: "The people are friendly.",
      },
    ],
  },
  {
    id: "viaje",
    nivel: "A2",
    situacion: "Trámites y cruce fronterizo",
    personaje: "Una oficial, en una escena ficticia",
    dice: "Where did you go yesterday, and what was the purpose of your trip?",
    instruccion:
      "Eres Mariana, un personaje inventado. Ayer fuiste a San Diego a visitar a tu tía. Responde por ella.",
    ejemplo: "I went to San Diego yesterday to visit my aunt.",
    metas: [
      {
        id: "lugar",
        logro: "a dónde fuiste",
        patron: /\b(san diego|sandiego|diego)\b/,
        ayuda: "No reconocí el lugar. Puedes empezar así:",
        modelo: "I went to San Diego.",
      },
      {
        id: "proposito",
        logro: "para qué fuiste",
        patron: /\b(visit|visited|visiting|see|saw|aunt|ant|family|because)\b/,
        ayuda: "Falta decir para qué fuiste. Agrega el motivo con «to»:",
        modelo: "…to visit my aunt.",
      },
    ],
    expresiones: [
      {
        id: "pasado",
        patron: PASADO_CON_AYER,
        // La corrección usa el mismo verbo que dijo el estudiante.
        construir(texto) {
          const verbo = texto.match(PASADO_CON_AYER)[2];
          const pasado = CORRECCION_PASADO[verbo];
          return {
            ayuda: `Para hablar de ayer, en lugar de «${verbo}» usa «${pasado}». Prueba así:`,
            modelo:
              verbo === "visit" || verbo === "see"
                ? `I ${pasado} my aunt yesterday.`
                : "I went to San Diego yesterday.",
          };
        },
      },
      {
        id: "for_proposito",
        patron: /\bfor (to )?(visit|see|buy)\b/,
        ayuda: "Para decir el motivo se usa «to», no «for». Prueba así:",
        modelo: "…to visit my aunt.",
      },
    ],
  },
];

/** Límites que deciden si la aplicación opina o pide repetir. */
export const LIMITES = {
  segundosMinimos: 1,
  nivelMinimo: 0.006, // volumen por debajo del cual se considera silencio
  confianzaMinima: 0.55, // de 0 a 1; debajo de este valor no se corrige
  confianzaSinMetas: 0.7, // se exige más cuando no se reconoció nada de lo pedido
  pausaLarga: 1.2, // segundos
};

function unirLista(partes) {
  return partes.length < 2 ? partes.join("") : partes.join(" y ");
}

/**
 * Decide qué decirle al estudiante.
 * @param {object} tarea  una de TAREAS
 * @param {{texto:string, confianza:number, segundos:number, nivel:number, pausas:number}} lectura
 */
export function evaluar(tarea, lectura) {
  const { texto, confianza, segundos, nivel, pausas } = lectura;

  if (nivel < LIMITES.nivelMinimo || segundos < LIMITES.segundosMinimos) {
    return {
      estado: "repetir",
      motivo: "sin_voz",
      titulo: "Casi no te escuché",
      mensaje: "Acerca un poco el teléfono y habla con tu voz normal. Esto no cuenta como error.",
      prioridades: [],
      logradas: [],
      cumplida: false,
    };
  }

  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  const t = normalizar(texto);
  const logradas = tarea.metas.filter((m) => m.patron.test(t));

  // Regla 5: si el reconocimiento es dudoso, se pide repetir y no se corrige.
  const minima = logradas.length ? LIMITES.confianzaMinima : LIMITES.confianzaSinMetas;
  if (confianza < minima || palabras.length < 2) {
    return {
      estado: "repetir",
      motivo: "dudoso",
      titulo: "No estoy seguro de haberte entendido",
      mensaje: "Puede ser por el ruido o por el micrófono. Inténtalo otra vez, sin prisa. Esto no cuenta como error.",
      prioridades: [],
      logradas: logradas.map((m) => m.id),
      cumplida: false,
    };
  }

  const faltan = tarea.metas.filter((m) => !m.patron.test(t));
  const expresiones = tarea.expresiones
    .filter((e) => e.patron.test(t))
    .map((e) => ({ id: e.id, tipo: "expresion", ...(e.construir ? e.construir(t) : { ayuda: e.ayuda, modelo: e.modelo }) }));

  // Orden acordado: mensaje, expresión y fluidez. Máximo dos prioridades.
  const prioridades = [
    ...faltan.map((m) => ({ id: m.id, tipo: "mensaje", ayuda: m.ayuda, modelo: m.modelo })),
    ...expresiones,
  ];
  if (prioridades.length === 0 && pausas > 0) {
    prioridades.push({
      id: "pausas",
      tipo: "fluidez",
      ayuda: "Hubo pausas largas. Piensa la frase completa y dila de corrido:",
      modelo: tarea.ejemplo,
    });
  }

  const cumplida = faltan.length === 0;
  const logro = unirLista(logradas.map((m) => m.logro));
  return {
    estado: "orientar",
    motivo: "",
    titulo: cumplida ? "Se entendió tu mensaje" : logro ? "Vas bien" : "Vamos por partes",
    mensaje: logro
      ? `Se entiende ${logro}.`
      : "Escuché tu respuesta, pero no encontré lo que pedía la tarea.",
    prioridades: prioridades.slice(0, 2),
    logradas: logradas.map((m) => m.id),
    cumplida,
  };
}
