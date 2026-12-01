import { correrCiclo, decidirConGemini, type ElegirHerramienta, type PasoAgente } from "@/lib/agente/ciclo";
import { interpretar, literalizar, type Interpretacion } from "@/lib/agente/interpretar";
import { aplicarRefinamiento, refinarConModelo, type Refinamiento } from "@/lib/agente/modelo";
import { anioEnBuenosAires, normalizar, tienePalabra } from "@/lib/agente/normalizar";
import { sugerir, type Sugerencia } from "@/lib/agente/sugerir";
import { coincidencia, listarLegisladores, type Legislador } from "./composicion";
import {
  autocompletar,
  buscarAvanzada,
  buscarPorLey,
  buscarPorNumero,
  ErrorRegistro,
  type FetchLike,
  type FiltroBusqueda,
} from "./cliente";
import { type Expediente, type OpcionCatalogo } from "./tipos";

export type EntradaBusqueda =
  | { modo: "agente" | "literal"; consulta: string }
  | {
      modo: "clasica";
      numero?: string;
      anio?: string;
      sumario?: string;
      tipoId?: string;
      autor?: string;
      anioParlamentario?: string;
      fechaDesde?: string;
      fechaHasta?: string;
    };

export type RespuestaBusqueda = {
  consulta: string;
  modo: EntradaBusqueda["modo"];
  interpretacion: Interpretacion;
  fuente: "interprete" | "modelo" | "literal" | "clasica";
  autorResuelto: OpcionCatalogo | null;
  comisionResuelta: OpcionCatalogo | null;
  literal: { cantidad: number; consultada: boolean; topeAlcanzado: boolean };
  resultados: Expediente[];
  sugerencias: Sugerencia[];
  pasos: PasoAgente[];
  seleccion: "modelo" | "fija" | "no-disponible";
  advertencias: string[];
  cruce?: Cruce;
  error?: string;
  duracionMs: number;
};

export type Cruce = {
  encabezado: string;
  etiquetaLegislador: string;
  etiquetaOtros: string;
  delLegislador: Expediente[];
  otros: Expediente[];
};

export type Dependencias = {
  fetchImpl?: FetchLike;
  ahora?: Date;
  refinar?: (interpretacion: Interpretacion) => Promise<Refinamiento | null>;
  elegirHerramienta?: ElegirHerramienta;
};

const TOPE = 12;
const TOPE_LITERAL = 5;

export async function buscar(entrada: EntradaBusqueda, deps: Dependencias = {}): Promise<RespuestaBusqueda> {
  const respuesta = await armarBusqueda(entrada, deps);
  const sugerencias = respuesta.error
    ? []
    : sugerir({
        consulta: respuesta.consulta,
        interpretacion: respuesta.interpretacion,
        cantidad: respuesta.resultados.length,
        modo: respuesta.modo,
      });
  const pasos = [...respuesta.pasos];
  if (sugerencias.length > 0 && respuesta.modo === "agente") {
    pasos.push({
      herramienta: "acotar",
      argumentos: {},
      resultado: "La persona elige si precisa la comuna, una calle o la fecha. El agente no lo hace solo.",
      supervision: "humana",
    });
  }
  return { ...respuesta, sugerencias, pasos };
}

async function armarBusqueda(entrada: EntradaBusqueda, deps: Dependencias = {}): Promise<RespuestaBusqueda> {
  const inicio = Date.now();
  const fetchImpl = deps.fetchImpl ?? fetch;
  try {
    if (entrada.modo === "clasica") {
      return await buscarClasica(entrada, fetchImpl, inicio, deps.ahora);
    }

    const consulta = entrada.consulta.replace(/\s+/g, " ").trim().slice(0, 500);
    if (entrada.modo === "agente") {
      const elegir =
        deps.elegirHerramienta ??
        (process.env.GEMINI_API_KEY && !process.env.VITEST ? decidirConGemini : null);
      if (elegir) {
        return await buscarConAgente(consulta, fetchImpl, deps, elegir, inicio);
      }
    }

    return await recorridoFijo(consulta, entrada.modo, fetchImpl, deps, inicio, false);
  } catch (error) {
    const mensaje = error instanceof ErrorRegistro
      ? error.message
      : "No se pudo completar la consulta.";
    const consulta = "consulta" in entrada ? entrada.consulta : "Búsqueda clásica";
    return {
      ...respuestaBase(
        consulta,
        entrada.modo,
        {
          textoOriginal: consulta,
          resumen: mensaje,
          modo: "vacia",
          comparacionLiteral: false,
          advertencias: [],
        },
        "interprete",
        inicio,
      ),
      error: mensaje,
    };
  }
}

async function buscarClasica(
  entrada: Extract<EntradaBusqueda, { modo: "clasica" }>,
  fetchImpl: FetchLike,
  inicio: number,
  ahora?: Date,
): Promise<RespuestaBusqueda> {
  const numero = (entrada.numero ?? "").trim();
  const anio = (entrada.anio ?? "").trim();
  const sumario = (entrada.sumario ?? "").trim().slice(0, 80);
  const autorTexto = normalizar(entrada.autor ?? "");
  const anioParlamentario = (entrada.anioParlamentario ?? "").trim();
  if (!numero && !sumario && !autorTexto && !anioParlamentario && !entrada.tipoId) {
    const interpretacion = interpretar("");
    return {
      ...respuestaBase("Búsqueda clásica", "clasica", interpretacion, "clasica", inicio),
      error: "Completá al menos el número, una palabra del sumario, un autor o un año.",
    };
  }

  const interpretacion: Interpretacion = {
    textoOriginal: [numero && anio ? `${numero}-D-${anio}` : "", sumario].filter(Boolean).join(" "),
    resumen: "Búsqueda clásica: los campos se envían al registro sin traducir el lenguaje cotidiano.",
    modo: numero && anio ? "expediente" : "dirigida",
    expediente: numero && anio ? { numero, anio } : undefined,
    termino: sumario || undefined,
    tipo: entrada.tipoId === "1" || entrada.tipoId === "2" || entrada.tipoId === "3"
      ? { id: entrada.tipoId, nombre: entrada.tipoId === "1" ? "LEY" : entrada.tipoId === "2" ? "RESOLUCION" : "DECLARACION" }
      : undefined,
    anio: anioParlamentario || undefined,
    fechaDesde: entrada.fechaDesde || undefined,
    fechaHasta: entrada.fechaHasta || undefined,
    autorTexto: autorTexto || undefined,
    comparacionLiteral: false,
    advertencias: [],
  };

  if (numero && anio) {
    const resultados = await buscarPorNumero(numero, anio, fetchImpl);
    return {
      ...respuestaBase(interpretacion.textoOriginal || "Búsqueda clásica", "clasica", interpretacion, "clasica", inicio),
      resultados,
    };
  }

  const autor = autorTexto ? await resolver(autorTexto, "GetAutoresInternos", fetchImpl) : null;
  const advertencias: string[] = [];
  const soloAutor = Boolean(autor) && !sumario && !anioParlamentario && !entrada.fechaDesde && !entrada.fechaHasta;
  let lista: Expediente[];
  if (soloAutor && autor) {
    const muestra = await muestraDelAutor(autor.id, undefined, fetchImpl, ahora ?? new Date(), 8);
    lista = muestra.lista;
    if (muestra.anio) {
      advertencias.push(
        `Pedí solo el año ${muestra.anio}: el registro no responde si se le piden todos los proyectos de una persona juntos.`,
      );
    }
  } else {
    lista = await buscarAvanzada(
      {
        sumario: sumario || undefined,
        tipoId: interpretacion.tipo?.id,
        autorId: autor?.id,
        anio: anioParlamentario || undefined,
        fechaDesde: entrada.fechaDesde || undefined,
        fechaHasta: entrada.fechaHasta || undefined,
        limite: TOPE,
      },
      fetchImpl,
    );
  }
  const resultados = ordenar(lista, interpretacion);

  if (autorTexto && !autor) {
    advertencias.push(`No encontré el autor «${autorTexto}» en el padrón. La búsqueda siguió sin ese filtro.`);
  }

  return {
    ...respuestaBase(interpretacion.textoOriginal || "Búsqueda clásica", "clasica", interpretacion, "clasica", inicio),
    autorResuelto: autor,
    resultados,
    advertencias,
  };
}

async function ejecutarDirigida(interpretacion: Interpretacion, fetchImpl: FetchLike, ahora: Date) {
  const autor = interpretacion.autorTexto
    ? await resolver(interpretacion.autorTexto, "GetAutoresInternos", fetchImpl)
    : null;
  const comision = interpretacion.comisionTexto
    ? await resolver(interpretacion.comisionTexto, "GetUbicaciones", fetchImpl)
    : null;
  const sinTema = !interpretacion.termino && !interpretacion.lugar;
  const algunFiltroResuelto = Boolean(autor || comision);
  const frena = sinTema && !algunFiltroResuelto && Boolean(interpretacion.autorTexto || interpretacion.comisionTexto);
  const advertencias: string[] = [];
  if (interpretacion.autorTexto && !autor) {
    advertencias.push(
      frena
        ? `No encontré «${interpretacion.autorTexto}» entre los autores del registro.`
        : `No encontré «${interpretacion.autorTexto}» entre los autores del registro. Sigo sin ese filtro.`,
    );
  }
  if (interpretacion.comisionTexto && !comision) {
    advertencias.push(
      frena
        ? `No encontré la comisión «${interpretacion.comisionTexto}».`
        : `No encontré la comisión «${interpretacion.comisionTexto}». Sigo sin ese filtro.`,
    );
  }
  if (frena) {
    advertencias.push("Sin un tema en el sumario no listo todos los proyectos: el resultado sería cualquier expediente.");
    return {
      interpretacion,
      autorResuelto: autor,
      comisionResuelta: comision,
      literal: { cantidad: 0, consultada: false, topeAlcanzado: false },
      resultados: [] as Expediente[],
      cruce: undefined as Cruce | undefined,
      advertencias,
    };
  }

  const soloAutor =
    Boolean(autor) && !interpretacion.termino && !interpretacion.lugar && !interpretacion.fechaDesde && !interpretacion.fechaHasta;
  if (soloAutor && autor) {
    const muestra = await muestraDelAutor(autor.id, interpretacion.anio, fetchImpl, ahora, 8);
    if (muestra.anio && !interpretacion.anio) {
      advertencias.push(
        `Pedí solo el año ${muestra.anio}: el registro no responde si se le piden todos los proyectos de una persona juntos.`,
      );
    } else if (muestra.lista.length === 0) {
      advertencias.push("No alcancé una muestra de un año. El registro no responde si se le piden todos los proyectos de una persona juntos.");
    }
    return {
      interpretacion,
      autorResuelto: autor,
      comisionResuelta: comision,
      literal: { cantidad: 0, consultada: false, topeAlcanzado: false },
      resultados: ordenar(muestra.lista, interpretacion),
      cruce: undefined as Cruce | undefined,
      advertencias,
    };
  }

  const comparacion = interpretacion.comparacionLiteral;
  const [primarios, literales, preparado] = await Promise.all([
    consultar(interpretacion, autor?.id, comision?.id, fetchImpl),
    comparacion ? consultarLiteral(interpretacion.textoOriginal, fetchImpl) : Promise.resolve(null),
    interpretacion.posibleApellido ? prepararCruce(interpretacion.posibleApellido, fetchImpl, ahora) : Promise.resolve(null),
  ]);

  let resultados = primarios;
  let cruce: Cruce | undefined;
  let interpretacionSalida = interpretacion;
  if (preparado) {
    const enteras = primarios.filter((item) => tienePalabra(item.sumario, preparado.apellido));
    const parecenCalle = enteras.filter((item) => /\b(calle|avenida|pasaje)\b/.test(normalizar(item.sumario)));
    const calleDedicada = preparado.calle.filter((item) => tienePalabra(item.sumario, preparado.apellido));
    const otros = parecenCalle.length > 0 ? parecenCalle : calleDedicada.length > 0 ? calleDedicada : enteras;
    const delLegislador = preparado.muestra.lista;
    const mandato = preparado.homonimo.vigencia === "actual" ? "mandato vigente" : "mandato cumplido";
    const donde = preparado.homonimo.vigencia === "actual" ? "actual" : "histórica";
    const visible = preparado.homonimo.apellido;
    cruce = {
      encabezado: `${preparado.homonimo.nombre} está en la composición ${donde} (${mandato}). ${visible} también puede ser una calle u otro proyecto. ¿Querés ver más proyectos de ${visible} o sobre la calle?`,
      etiquetaLegislador: `${preparado.homonimo.nombre} · ${mandato}`,
      etiquetaOtros: `Otras coincidencias de «${visible}»`,
      delLegislador: delLegislador.slice(0, 3),
      otros: otros.slice(0, 3),
    };
    resultados = [...cruce.otros, ...cruce.delLegislador];
    if (primarios.some((item) => !tienePalabra(item.sumario, preparado.apellido))) {
      advertencias.push(
        `Dejé afuera sumarios donde «${preparado.homonimo.apellido}» es solo el comienzo de otra palabra, como una condena o una condecoración.`,
      );
    }
    if (preparado.muestra.anio) {
      advertencias.push(
        `La muestra de ${preparado.homonimo.nombre} es del año ${preparado.muestra.anio}, para no pedir todos los años juntos.`,
      );
    } else if (cruce.delLegislador.length === 0) {
      advertencias.push(
        `No alcancé una muestra rápida de ${preparado.homonimo.nombre}. Podés pedirla igual: se busca de a un año.`,
      );
    }
    interpretacionSalida = {
      ...interpretacion,
      homonimo: preparado.homonimo,
      resumen: `${interpretacion.resumen} ${preparado.homonimo.apellido} coincide con ${preparado.homonimo.nombre} y también puede ser una calle.`,
    };
  } else if (resultados.length === 0 && interpretacion.anio) {
    resultados = await consultar({ ...interpretacion, anio: undefined }, autor?.id, comision?.id, fetchImpl);
    if (resultados.length > 0) {
      advertencias.push(`En ${interpretacion.anio} no hubo coincidencias. Amplié la búsqueda a otros años.`);
    }
  } else if (resultados.length === 0 && interpretacion.terminoAlternativo) {
    resultados = await consultar(
      { ...interpretacion, termino: interpretacion.terminoAlternativo },
      autor?.id,
      comision?.id,
      fetchImpl,
    );
    if (resultados.length > 0) {
      advertencias.push(`La primera palabra no alcanzó. Usé «${interpretacion.terminoAlternativo}».`);
    }
  }

  if (interpretacion.soloSancionados && resultados.some((item) => item.sancionado !== null)) {
    const sancionados = resultados.filter((item) => item.sancionado);
    if (sancionados.length > 0) resultados = sancionados;
    else advertencias.push("Ningún expediente de esta muestra figura como sancionado.");
  } else if (interpretacion.soloSancionados) {
    advertencias.push("El registro no informó la sanción en esta respuesta.");
  }

  if (/\barchiv/.test(normalizar(interpretacion.textoOriginal))) {
    const enArchivo = resultados.filter((item) => {
      const lugar = normalizar(`${item.ubicacion} ${item.estado}`);
      return lugar.includes("archivo");
    });
    if (enArchivo.length > 0) resultados = enArchivo;
  }

  return {
    interpretacion: interpretacionSalida,
    autorResuelto: autor,
    comisionResuelta: comision,
    literal: literales ?? { cantidad: 0, consultada: false, topeAlcanzado: false },
    resultados: ordenar(resultados, interpretacionSalida),
    cruce,
    advertencias,
  };
}

async function consultar(
  interpretacion: Interpretacion,
  autorId: string | undefined,
  ubicacionId: string | undefined,
  fetchImpl: FetchLike,
): Promise<Expediente[]> {
  const filtro: FiltroBusqueda = {
    sumario: interpretacion.termino,
    tipoId: interpretacion.tipo?.id,
    autorId,
    ubicacionId,
    estadoId: interpretacion.estado?.id,
    anio: interpretacion.anio,
    fechaDesde: interpretacion.fechaDesde,
    fechaHasta: interpretacion.fechaHasta,
    limite: TOPE,
  };
  return buscarAvanzada(filtro, fetchImpl);
}

async function consultarLiteral(consulta: string, fetchImpl: FetchLike) {
  const frase = consulta.replace(/\s+/g, " ").trim().slice(0, 80);
  const lista = await buscarAvanzada({ sumario: frase, limite: TOPE_LITERAL }, fetchImpl);
  return {
    cantidad: lista.length,
    consultada: true,
    topeAlcanzado: lista.length >= TOPE_LITERAL,
  };
}

async function muestraDelAutor(
  idAutor: string,
  anioPedido: string | undefined,
  fetchImpl: FetchLike,
  ahora: Date,
  limite: number,
): Promise<{ lista: Expediente[]; anio?: string }> {
  const anios = anioPedido ? [anioPedido] : aniosDeMuestra(anioEnBuenosAires(ahora));
  const inicio = Date.now();
  for (const anio of anios) {
    if (!anioPedido && Date.now() - inicio > 18000) break;
    try {
      const lista = await buscarAvanzada(
        { autorId: idAutor, anio, limite, timeoutMs: 12000 },
        fetchImpl,
      );
      if (lista.length > 0) return { lista, anio };
    } catch {
      continue;
    }
  }
  return { lista: [] };
}

function aniosDeMuestra(anio: number): string[] {
  return [0, 1, 2, 6, 9].map((salto) => String(anio - salto));
}

async function prepararCruce(apellido: string, fetchImpl: FetchLike, ahora: Date) {
  const lista = await listarLegisladores(fetchImpl);
  const persona = coincidencia(lista, apellido);
  if (!persona) return null;
  const [muestra, calle] = await Promise.all([
    muestraDelAutor(persona.idAutor, undefined, fetchImpl, ahora, 3),
    buscarAvanzada({ sumario: `CALLE ${apellido}`, limite: 4, timeoutMs: 8000 }, fetchImpl).catch(
      () => [] as Expediente[],
    ),
  ]);
  return {
    apellido,
    homonimo: {
      apellido: persona.apellido,
      nombre: persona.nombreCompleto,
      vigencia: persona.vigencia,
      trato: tratoDe(persona),
    },
    muestra,
    calle,
  };
}

function tratoDe(persona: Legislador): "legislador" | "legisladora" {
  return persona.sexo === "FEMENINO" ? "legisladora" : "legislador";
}

async function resolver(
  texto: string,
  metodo: "GetAutoresInternos" | "GetUbicaciones",
  fetchImpl: FetchLike,
): Promise<OpcionCatalogo | null> {
  const opciones = await autocompletar(metodo, texto, fetchImpl);
  return elegir(opciones, texto);
}

export function elegir(opciones: OpcionCatalogo[], consulta: string): OpcionCatalogo | null {
  const buscado = normalizar(consulta);
  const palabras = buscado.split(" ").filter((palabra) => !["de", "del", "la", "los"].includes(palabra));
  const rankeadas = opciones
    .map((opcion) => {
      const nombre = normalizar(opcion.nombre);
      const apellido = nombre.split(",")[0]?.trim() ?? nombre;
      let puntos = 0;
      if (apellido === buscado || nombre === buscado) puntos += 10;
      if (palabras.length > 0 && palabras.every((palabra) => nombre.includes(palabra))) puntos += 5;
      if (apellido.startsWith(palabras[0] ?? buscado)) puntos += 2;
      return { opcion, puntos };
    })
    .filter((item) => item.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos);
  return rankeadas[0]?.opcion ?? null;
}

export function puntaje(expediente: Expediente, interpretacion: Interpretacion): number {
  const sumario = normalizar(expediente.sumario);
  let puntos = 0;
  if (interpretacion.termino && sumario.includes(normalizar(interpretacion.termino))) puntos += 5;
  if (interpretacion.terminoAlternativo && sumario.includes(normalizar(interpretacion.terminoAlternativo))) puntos += 2;
  if (interpretacion.anio && expediente.numero.includes(interpretacion.anio)) puntos += 2;
  if (interpretacion.autorTexto && incluyeAutor(expediente, interpretacion.autorTexto)) puntos += 3;
  if (
    interpretacion.termino === "COLECTIVO" &&
    sumario.includes("inconsciente") &&
    !sumario.includes("linea") &&
    !sumario.includes("parada") &&
    !sumario.includes("transporte")
  ) {
    puntos -= 6;
  }
  const anio = Number(expediente.numero.match(/20\d{2}/)?.[0] ?? "2000");
  puntos += (anio - 2000) / 50;
  return puntos;
}

function incluyeAutor(expediente: Expediente, autor: string): boolean {
  const nombre = normalizar(`${expediente.autor} ${expediente.coautores}`);
  return normalizar(autor)
    .split(" ")
    .filter((palabra) => !["de", "del", "la", "los"].includes(palabra))
    .every((palabra) => nombre.includes(palabra));
}

function ordenar(lista: Expediente[], interpretacion: Interpretacion): Expediente[] {
  const vistos = new Set<string>();
  return lista
    .filter((item) => {
      const clave = item.id || item.numero;
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    })
    .sort((a, b) => puntaje(b, interpretacion) - puntaje(a, interpretacion))
    .slice(0, TOPE);
}

function respuestaBase(
  consulta: string,
  modo: EntradaBusqueda["modo"],
  interpretacion: Interpretacion,
  fuente: RespuestaBusqueda["fuente"],
  inicio: number,
): RespuestaBusqueda {
  return {
    consulta,
    modo,
    interpretacion,
    fuente,
    autorResuelto: null,
    comisionResuelta: null,
    literal: { cantidad: 0, consultada: false, topeAlcanzado: false },
    resultados: [],
    sugerencias: [],
    pasos: [],
    seleccion: modo === "agente" ? "no-disponible" : "fija",
    advertencias: interpretacion.advertencias,
    duracionMs: Date.now() - inicio,
  };
}

async function buscarConAgente(
  consulta: string,
  fetchImpl: FetchLike,
  deps: Dependencias,
  elegir: ElegirHerramienta,
  inicio: number,
): Promise<RespuestaBusqueda> {
  const ciclo = await correrCiclo(consulta, elegir, {
    interpretar: (texto) => interpretar(texto, deps.ahora),
    resolverAutor: (texto) => resolver(texto, "GetAutoresInternos", fetchImpl),
    resolverComision: (texto) => resolver(texto, "GetUbicaciones", fetchImpl),
    buscarRegistro: (filtro) => buscarAvanzada({ ...filtro, limite: TOPE }, fetchImpl),
    buscarNumero: (numero, anio) => buscarPorNumero(numero, anio, fetchImpl),
    buscarLey: (numero) => buscarPorLey(numero, fetchImpl),
    compararLiteral: async (texto) => {
      const lista = await buscarAvanzada(
        { sumario: texto.replace(/\s+/g, " ").trim().slice(0, 80), limite: TOPE_LITERAL },
        fetchImpl,
      );
      return { cantidad: lista.length, tope: lista.length >= TOPE_LITERAL };
    },
    ordenar,
  });

  if (!ciclo.busquedaHecha) {
    const fija = await recorridoFijo(consulta, "agente", fetchImpl, deps, inicio, true);
    return {
      ...fija,
      pasos: [
        ...ciclo.pasos,
        {
          herramienta: "interprete",
          argumentos: {},
          resultado: "El modelo no dejó una búsqueda válida. Seguí con el recorrido fijo del intérprete.",
          supervision: "automatica",
        },
      ],
      seleccion: "fija",
      advertencias: unicas([
        ...fija.advertencias,
        "La selección del modelo no llegó a una búsqueda válida. Resolvió el intérprete.",
      ]),
    };
  }

  return {
    ...respuestaBase(consulta, "agente", ciclo.interpretacion, "modelo", inicio),
    autorResuelto: ciclo.autorResuelto,
    comisionResuelta: ciclo.comisionResuelta,
    literal: ciclo.literal,
    resultados: ciclo.resultados,
    pasos: ciclo.pasos,
    seleccion: "modelo",
    advertencias: ciclo.advertencias,
  };
}

async function recorridoFijo(
  consulta: string,
  modo: "agente" | "literal",
  fetchImpl: FetchLike,
  deps: Dependencias,
  inicio: number,
  saltarModelo: boolean,
): Promise<RespuestaBusqueda> {
  let interpretacion = interpretar(consulta, deps.ahora);
  let fuente: RespuestaBusqueda["fuente"] = "interprete";
  if (modo === "literal") {
    interpretacion = literalizar(interpretacion, consulta);
    fuente = "literal";
  } else if (!saltarModelo && interpretacion.modo !== "expediente" && interpretacion.modo !== "ley") {
    const refinar = deps.refinar ?? (process.env.GEMINI_API_KEY ? refinarConModelo : null);
    if (refinar) {
      const refinado = await refinar(interpretacion);
      if (refinado) {
        const ajustada = aplicarRefinamiento(interpretacion, refinado);
        if (ajustada) {
          interpretacion = ajustada;
          fuente = "modelo";
        }
      }
    }
  }
  return cerrarRecorrido(consulta, modo, interpretacion, fuente, fetchImpl, inicio, deps.ahora ?? new Date());
}

async function cerrarRecorrido(
  consulta: string,
  modo: "agente" | "literal",
  interpretacion: Interpretacion,
  fuente: RespuestaBusqueda["fuente"],
  fetchImpl: FetchLike,
  inicio: number,
  ahora: Date,
): Promise<RespuestaBusqueda> {
  if (interpretacion.modo === "vacia") {
    return respuestaBase(consulta, modo, interpretacion, fuente, inicio);
  }

  if (interpretacion.modo === "expediente" && interpretacion.expediente) {
    const resultados = await buscarPorNumero(
      interpretacion.expediente.numero,
      interpretacion.expediente.anio,
      fetchImpl,
    );
    return {
      ...respuestaBase(consulta, modo, interpretacion, fuente, inicio),
      resultados,
    };
  }

  if (interpretacion.modo === "ley" && interpretacion.leyNumero) {
    const resultados = await buscarPorLey(interpretacion.leyNumero, fetchImpl);
    return {
      ...respuestaBase(consulta, modo, interpretacion, fuente, inicio),
      resultados,
    };
  }

  const dirigida = await ejecutarDirigida(interpretacion, fetchImpl, ahora);
  return {
    ...respuestaBase(consulta, modo, dirigida.interpretacion, fuente, inicio),
    autorResuelto: dirigida.autorResuelto,
    comisionResuelta: dirigida.comisionResuelta,
    literal: dirigida.literal,
    resultados: dirigida.resultados,
    cruce: dirigida.cruce,
    advertencias: unicas([...dirigida.interpretacion.advertencias, ...dirigida.advertencias]),
  };
}

function unicas(notas: string[]): string[] {
  return [...new Set(notas.filter(Boolean))];
}
