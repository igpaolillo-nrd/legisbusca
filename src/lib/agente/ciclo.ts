import { cerrar, type Interpretacion } from "./interpretar";
import { normalizar } from "./normalizar";
import type { Expediente, OpcionCatalogo } from "@/lib/legislatura/tipos";

export type NombreHerramienta =
  | "interpretar"
  | "resolver_autor"
  | "resolver_comision"
  | "buscar_en_registro"
  | "buscar_por_numero"
  | "buscar_por_ley";

export type PasoAgente = {
  herramienta: string;
  argumentos: Record<string, string>;
  resultado: string;
  supervision: "automatica" | "humana" | "rechazada";
};

export type DecisionModelo =
  | { tipo: "herramienta"; llamada: { nombre: string; argumentos: Record<string, string> } }
  | { tipo: "fin"; motivo: string };

export type ElegirHerramienta = (entrada: {
  consulta: string;
  historial: PasoAgente[];
}) => Promise<DecisionModelo | null>;

export type Ejecutores = {
  interpretar: (consulta: string) => Interpretacion;
  resolverAutor: (texto: string) => Promise<OpcionCatalogo | null>;
  resolverComision: (texto: string) => Promise<OpcionCatalogo | null>;
  buscarRegistro: (filtro: {
    sumario?: string;
    tipoId?: string;
    autorId?: string;
    anio?: string;
    fechaDesde?: string;
    fechaHasta?: string;
    ubicacionId?: string;
  }) => Promise<Expediente[]>;
  buscarNumero: (numero: string, anio: string) => Promise<Expediente[]>;
  buscarLey: (numero: string) => Promise<Expediente[]>;
  compararLiteral: (consulta: string) => Promise<{ cantidad: number; tope: boolean }>;
  ordenar: (lista: Expediente[], interpretacion: Interpretacion) => Expediente[];
};

export type ResultadoCiclo = {
  interpretacion: Interpretacion;
  resultados: Expediente[];
  autorResuelto: OpcionCatalogo | null;
  comisionResuelta: OpcionCatalogo | null;
  literal: { cantidad: number; consultada: boolean; topeAlcanzado: boolean };
  pasos: PasoAgente[];
  advertencias: string[];
  busquedaHecha: boolean;
};

const RONDAS = 3;
const BUSQUEDAS = new Set<NombreHerramienta>(["buscar_en_registro", "buscar_por_numero", "buscar_por_ley"]);

export async function correrCiclo(
  consulta: string,
  elegir: ElegirHerramienta,
  exec: Ejecutores,
): Promise<ResultadoCiclo> {
  const estado: ResultadoCiclo = {
    interpretacion: cerrar({
      textoOriginal: consulta,
      modo: "vacia",
      advertencias: [],
    }),
    resultados: [],
    autorResuelto: null,
    comisionResuelta: null,
    literal: { cantidad: 0, consultada: false, topeAlcanzado: false },
    pasos: [],
    advertencias: [],
    busquedaHecha: false,
  };

  for (let ronda = 0; ronda < RONDAS; ronda += 1) {
    let decision: DecisionModelo | null = null;
    try {
      decision = await elegir({ consulta, historial: estado.pasos });
    } catch {
      decision = null;
    }
    if (!decision || decision.tipo === "fin") break;

    const rechazo = validar(decision.llamada.nombre, decision.llamada.argumentos, consulta);
    if (rechazo) {
      estado.pasos.push({
        herramienta: decision.llamada.nombre,
        argumentos: decision.llamada.argumentos,
        resultado: rechazo,
        supervision: "rechazada",
      });
      continue;
    }

    const nombre = decision.llamada.nombre as NombreHerramienta;
    const efecto = await ejecutar(nombre, decision.llamada.argumentos, consulta, exec, estado);
    estado.pasos.push({
      herramienta: nombre,
      argumentos: decision.llamada.argumentos,
      resultado: efecto,
      supervision: "automatica",
    });
    if (BUSQUEDAS.has(nombre)) break;
  }

  estado.advertencias = unicas([...estado.interpretacion.advertencias, ...estado.advertencias]);
  return estado;
}

export function leerDecision(cuerpo: unknown): DecisionModelo | null {
  const raiz = cuerpo as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; functionCall?: { name?: string; args?: Record<string, unknown> } }> } }>;
  };
  const partes = raiz.candidates?.[0]?.content?.parts ?? [];
  const llamada = partes.find((parte) => parte.functionCall?.name);
  if (llamada?.functionCall?.name) {
    return {
      tipo: "herramienta",
      llamada: {
        nombre: llamada.functionCall.name,
        argumentos: textoArgumentos(llamada.functionCall.args ?? {}),
      },
    };
  }
  const texto = partes.map((parte) => parte.text ?? "").join(" ").trim();
  if (texto) return { tipo: "fin", motivo: texto.slice(0, 280) };
  return null;
}

export async function decidirConGemini(entrada: {
  consulta: string;
  historial: PasoAgente[];
}): Promise<DecisionModelo | null> {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave) return null;
  const modelo = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  const contents = [
    { role: "user", parts: [{ text: entrada.consulta }] },
    ...entrada.historial.flatMap((paso) => [
      {
        role: "model",
        parts: [{ functionCall: { name: paso.herramienta, args: paso.argumentos } }],
      },
      {
        role: "user",
        parts: [
          {
            functionResponse: {
              name: paso.herramienta,
              response: { resultado: paso.resultado, supervision: paso.supervision },
            },
          },
        ],
      },
    ]),
  ];

  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), 8000);
  try {
    const respuesta = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${clave}`,
      {
        method: "POST",
        signal: controlador.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
          contents,
          tools: [{ functionDeclarations: DECLARACIONES }],
          toolConfig: { functionCallingConfig: { mode: "ANY" } },
          generationConfig: { temperature: 0 },
        }),
      },
    );
    if (!respuesta.ok) return null;
    return leerDecision(await respuesta.json());
  } catch {
    return null;
  } finally {
    clearTimeout(temporizador);
  }
}

function validar(nombre: string, args: Record<string, string>, consulta: string): string | null {
  if (!esNombre(nombre)) return "Esa herramienta no está disponible. Elegí una de la lista.";
  if (nombre === "buscar_en_registro") {
    const sumario = (args.sumario ?? "").trim().replace(/\s+/g, " ");
    const palabras = sumario.split(" ").filter(Boolean);
    if (!sumario) return "Falta el sumario. Llamá a interpretar y usá el término corto.";
    if (palabras.length > 4) return "El sumario tiene más de 4 palabras. El registro no responde a una oración.";
    if (palabras.length >= 3 && normalizar(sumario) === normalizar(consulta)) {
      return "Esa es la oración completa. Llamá a interpretar y buscá con el término corto.";
    }
    if (args.tipoId && !["1", "2", "3"].includes(args.tipoId)) return "tipoId es 1 (ley), 2 (resolución) o 3 (declaración).";
    if (args.anio && !/^20\d{2}$/.test(args.anio)) return "El año tiene que ser de cuatro dígitos, desde 2000.";
    if (args.fechaDesde && !/^\d{2}\/\d{2}\/\d{4}$/.test(args.fechaDesde)) return "fechaDesde va en dd/mm/aaaa.";
    if (args.fechaHasta && !/^\d{2}\/\d{2}\/\d{4}$/.test(args.fechaHasta)) return "fechaHasta va en dd/mm/aaaa.";
    if (args.autorId && !/^\d+$/.test(args.autorId)) return "autorId tiene que ser el id numérico que devolvió resolver_autor.";
    if (args.comisionId && !/^\d+$/.test(args.comisionId)) return "comisionId tiene que ser el id numérico que devolvió resolver_comision.";
  }
  if (nombre === "resolver_autor" || nombre === "resolver_comision") {
    const texto = (args.texto ?? "").trim();
    if (!texto || texto.split(/\s+/).length > 4) return "Pasá el nombre o la comisión en pocas palabras.";
  }
  if (nombre === "buscar_por_numero") {
    if (!/^\d{1,5}$/.test(args.numero ?? "") || !/^20\d{2}$/.test(args.anio ?? "")) {
      return "buscar_por_numero necesita numero y anio, por ejemplo 3509 y 2026.";
    }
  }
  if (nombre === "buscar_por_ley" && !/^\d{2,5}$/.test(args.numero ?? "")) {
    return "buscar_por_ley necesita el número de ley, sin la palabra ley.";
  }
  return null;
}

async function ejecutar(
  nombre: NombreHerramienta,
  args: Record<string, string>,
  consulta: string,
  exec: Ejecutores,
  estado: ResultadoCiclo,
): Promise<string> {
  if (nombre === "interpretar") {
    estado.interpretacion = exec.interpretar(consulta);
    const lectura = estado.interpretacion;
    return [
      `modo=${lectura.modo}`,
      lectura.termino ? `sumario=${lectura.termino}` : "",
      lectura.tipo ? `tipoId=${lectura.tipo.id}` : "",
      lectura.anio ? `anio=${lectura.anio}` : "",
      lectura.autorTexto ? `autor=${lectura.autorTexto}` : "",
      lectura.comisionTexto ? `comision=${lectura.comisionTexto}` : "",
      lectura.expediente ? `numero=${lectura.expediente.numero} anio=${lectura.expediente.anio}` : "",
      lectura.leyNumero ? `ley=${lectura.leyNumero}` : "",
      lectura.resumen,
    ]
      .filter(Boolean)
      .join(". ");
  }

  if (nombre === "resolver_autor") {
    estado.autorResuelto = await exec.resolverAutor(args.texto);
    if (!estado.autorResuelto) return `No encontré «${args.texto}» entre los autores. Seguí sin autorId.`;
    return `autorId=${estado.autorResuelto.id}. ${estado.autorResuelto.nombre}`;
  }

  if (nombre === "resolver_comision") {
    estado.comisionResuelta = await exec.resolverComision(args.texto);
    if (!estado.comisionResuelta) return `No encontré la comisión «${args.texto}». Seguí sin comisionId.`;
    return `comisionId=${estado.comisionResuelta.id}. ${estado.comisionResuelta.nombre}`;
  }

  if (nombre === "buscar_por_numero") {
    estado.resultados = await exec.buscarNumero(args.numero, args.anio);
    estado.busquedaHecha = true;
    estado.interpretacion = cerrar({
      ...estado.interpretacion,
      textoOriginal: consulta,
      modo: "expediente",
      expediente: { numero: args.numero, anio: args.anio },
      advertencias: estado.interpretacion.advertencias,
    });
    return `${estado.resultados.length} expediente para ${args.numero}-D-${args.anio}.`;
  }

  if (nombre === "buscar_por_ley") {
    estado.resultados = await exec.buscarLey(args.numero);
    estado.busquedaHecha = true;
    estado.interpretacion = cerrar({
      ...estado.interpretacion,
      textoOriginal: consulta,
      modo: "ley",
      leyNumero: args.numero,
      advertencias: estado.interpretacion.advertencias,
    });
    return `${estado.resultados.length} sanción para la ley ${args.numero}.`;
  }

  const sumario = args.sumario.trim().replace(/\s+/g, " ").toUpperCase();
  const lista = await exec.buscarRegistro({
    sumario,
    tipoId: args.tipoId || undefined,
    autorId: args.autorId || undefined,
    anio: args.anio || undefined,
    fechaDesde: args.fechaDesde || undefined,
    fechaHasta: args.fechaHasta || undefined,
    ubicacionId: args.comisionId || undefined,
  });
  estado.interpretacion = cerrar({
    ...estado.interpretacion,
    textoOriginal: consulta,
    modo: "dirigida",
    termino: sumario,
    tipo: tipoDe(args.tipoId),
    anio: args.anio || undefined,
    fechaDesde: args.fechaDesde || undefined,
    fechaHasta: args.fechaHasta || undefined,
    autorTexto: args.autorId ? estado.interpretacion.autorTexto : undefined,
    comisionTexto: args.comisionId ? estado.interpretacion.comisionTexto : undefined,
    estado: undefined,
    soloSancionados: false,
    advertencias: estado.interpretacion.advertencias,
  });
  estado.resultados = exec.ordenar(lista, estado.interpretacion);
  estado.busquedaHecha = true;
  if (normalizar(sumario) !== normalizar(consulta) && consulta.trim().split(/\s+/).length >= 3) {
    const literal = await exec.compararLiteral(consulta);
    estado.literal = { cantidad: literal.cantidad, consultada: true, topeAlcanzado: literal.tope };
  }
  return `${estado.resultados.length} expedientes con sumario «${sumario}».`;
}

function tipoDe(id: string | undefined): Interpretacion["tipo"] {
  if (id === "1") return { id: "1", nombre: "LEY" };
  if (id === "2") return { id: "2", nombre: "RESOLUCION" };
  if (id === "3") return { id: "3", nombre: "DECLARACION" };
  return undefined;
}

function esNombre(nombre: string): nombre is NombreHerramienta {
  return (
    nombre === "interpretar" ||
    nombre === "resolver_autor" ||
    nombre === "resolver_comision" ||
    nombre === "buscar_en_registro" ||
    nombre === "buscar_por_numero" ||
    nombre === "buscar_por_ley"
  );
}

function textoArgumentos(args: Record<string, unknown>): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const [clave, valor] of Object.entries(args)) {
    if (valor === undefined || valor === null) continue;
    salida[clave] = String(valor);
  }
  return salida;
}

function unicas(notas: string[]): string[] {
  return [...new Set(notas.filter(Boolean))];
}

const INSTRUCCIONES = [
  "Sos el agente de LegisBusca. Tu objetivo es resolver una consulta de expedientes de la Legislatura de la CABA.",
  "Solo podés usar las herramientas. No inventes expedientes, autores ni números.",
  "Primero llamá a interpretar.",
  "Si el modo es expediente, después llamá a buscar_por_numero. Si es ley, a buscar_por_ley.",
  "Si hay autor o comisión, resolvé el id y después llamá a buscar_en_registro con el sumario corto que devolvió interpretar.",
  "El sumario es una frase de 1 a 4 palabras que puede estar escrita en el sumario oficial. Nunca mandes la oración completa.",
  "Si una herramienta rechaza la llamada, corregila. No acotes calle, comuna ni fechas que la persona no haya dicho.",
  "Cuando una búsqueda ya respondió, no llames otra herramienta.",
].join(" ");

const DECLARACIONES = [
  {
    name: "interpretar",
    description: "Traduce la consulta original a filtros. No recibe argumentos. Devuelve modo, sumario, tipo, año, autor o número.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "resolver_autor",
    description: "Busca el id oficial de un autor en el autocompletado público.",
    parameters: {
      type: "object",
      properties: { texto: { type: "string", description: "Apellido o nombre corto, como dijo interpretar." } },
      required: ["texto"],
    },
  },
  {
    name: "resolver_comision",
    description: "Busca el id de una comisión en el autocompletado público.",
    parameters: {
      type: "object",
      properties: { texto: { type: "string", description: "Nombre corto de la comisión." } },
      required: ["texto"],
    },
  },
  {
    name: "buscar_en_registro",
    description: "Busca expedientes por una frase corta de sumario y filtros opcionales.",
    parameters: {
      type: "object",
      properties: {
        sumario: { type: "string", description: "1 a 4 palabras, nunca la oración original." },
        tipoId: { type: "string", description: "1 ley, 2 resolución, 3 declaración. Vacío si no aplica." },
        anio: { type: "string", description: "Año parlamentario, por ejemplo 2026." },
        fechaDesde: { type: "string", description: "dd/mm/aaaa" },
        fechaHasta: { type: "string", description: "dd/mm/aaaa" },
        autorId: { type: "string", description: "Id numérico de resolver_autor." },
        comisionId: { type: "string", description: "Id numérico de resolver_comision." },
      },
      required: ["sumario"],
    },
  },
  {
    name: "buscar_por_numero",
    description: "Trae un expediente por número y año.",
    parameters: {
      type: "object",
      properties: {
        numero: { type: "string" },
        anio: { type: "string" },
      },
      required: ["numero", "anio"],
    },
  },
  {
    name: "buscar_por_ley",
    description: "Trae la sanción de una ley por su número.",
    parameters: {
      type: "object",
      properties: { numero: { type: "string", description: "Número de ley, sin la palabra ley." } },
      required: ["numero"],
    },
  },
];
