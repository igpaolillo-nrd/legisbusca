import type { Interpretacion, LugarLeido } from "./interpretar";
import { normalizar } from "./normalizar";

export type Sugerencia = {
  id: string;
  pregunta: string;
  consulta: string;
  detalle: string;
  accion: "buscar" | "completar";
};

const UMBRAL_AMPLIO = 8;

export function sugerir(entrada: {
  consulta: string;
  interpretacion: Interpretacion;
  cantidad: number;
  modo: "agente" | "literal" | "clasica";
}): Sugerencia[] {
  if (entrada.modo !== "agente") return [];
  const { interpretacion, cantidad } = entrada;
  if (interpretacion.modo === "expediente" || interpretacion.modo === "ley") return [];
  if (interpretacion.homonimo) {
    const persona = interpretacion.homonimo;
    const mandato = persona.vigencia === "actual" ? "mandato vigente" : "mandato cumplido";
    const consultaPersona =
      persona.trato === "legisladora"
        ? `proyectos de la legisladora ${persona.apellido}`
        : `proyectos del legislador ${persona.apellido}`;
    return [
      {
        id: "legislador",
        pregunta: `¿Querés ver más proyectos de ${persona.nombre} (${mandato})?`,
        consulta: consultaPersona,
        detalle: "Se buscan de a un año. El registro no responde si se le piden todos los proyectos de una persona juntos.",
        accion: "buscar",
      },
      {
        id: "calle",
        pregunta: `¿O sobre la calle ${persona.apellido}?`,
        consulta: `proyectos de la calle ${persona.apellido}`,
        detalle: "El registro busca esa calle en el sumario.",
        accion: "buscar",
      },
    ];
  }

  const lugar = interpretacion.lugar;
  const amplia =
    cantidad >= UMBRAL_AMPLIO ||
    interpretacion.recencia === "abierta" ||
    lugar?.origen === "barrio";
  if (!amplia) return [];

  const sentidos = cantidad >= UMBRAL_AMPLIO ? sentidosDe(interpretacion.termino) : undefined;
  if (sentidos) return sentidos;

  const ideas: Sugerencia[] = [];
  const base = entrada.consulta.replace(/\s+/g, " ").trim();

  if (lugar?.origen === "barrio") {
    ideas.push({
      id: "comuna",
      pregunta: preguntaComuna(interpretacion, lugar),
      consulta: consultaComuna(interpretacion, lugar),
      detalle: `${lugar.nombre} pertenece a la Comuna ${lugar.comuna}. En los sumarios aparece más la comuna que el barrio.`,
      accion: "buscar",
    });
  }

  if (lugar && !mencionaCalle(base)) {
    ideas.push({
      id: "calle",
      pregunta: "¿Buscás una calle o avenida en especial?",
      consulta: `${base} sobre la calle `,
      detalle: "Una calle deja en la muestra solo los expedientes que la nombran.",
      accion: "completar",
    });
  }

  if (!interpretacion.fechaDesde && interpretacion.recencia !== "semana" && interpretacion.recencia !== "mes") {
    const pideRecientes = interpretacion.recencia === "abierta" || cantidad >= UMBRAL_AMPLIO;
    if (pideRecientes) {
      ideas.push({
        id: "semana",
        pregunta: "¿Querés los resultados de la última semana?",
        consulta: `${base} de la última semana`,
        detalle: "El registro filtra por fecha de ingreso. «Últimos», solo, no alcanza para eso.",
        accion: "buscar",
      });
    }
  }

  if (ideas.length < 3 && !interpretacion.anio && cantidad >= UMBRAL_AMPLIO) {
    ideas.push({
      id: "anio",
      pregunta: "¿Querés ver solo los de este año?",
      consulta: `${base} de este año`,
      detalle: "El año parlamentario es un filtro directo del webservice.",
      accion: "buscar",
    });
  }

  if (ideas.length < 3 && !interpretacion.tipo && cantidad >= UMBRAL_AMPLIO) {
    ideas.push({
      id: "ley",
      pregunta: "¿Querés limitarlo a proyectos de ley?",
      consulta: `proyecto de ley ${base}`,
      detalle: "El tipo de proyecto (ley, resolución o declaración) achica la muestra.",
      accion: "buscar",
    });
  }

  return ideas.slice(0, 3);
}

function preguntaComuna(interpretacion: Interpretacion, lugar: LugarLeido): string {
  if (interpretacion.recencia === "abierta") {
    return `¿Querés saber cuáles son los últimos proyectos ingresados para la Comuna ${lugar.comuna}?`;
  }
  if (interpretacion.termino && interpretacion.termino !== lugar.termino) {
    return `¿Querés ver los de ${interpretacion.termino.toLowerCase()} en la Comuna ${lugar.comuna}?`;
  }
  return `¿Querés ver los expedientes de la Comuna ${lugar.comuna}?`;
}

function consultaComuna(interpretacion: Interpretacion, lugar: LugarLeido): string {
  const tema =
    interpretacion.termino && interpretacion.termino !== lugar.termino
      ? `sobre ${interpretacion.termino.toLowerCase()}`
      : "";
  const cabeza = interpretacion.recencia ? "últimos proyectos ingresados" : "expedientes";
  return [cabeza, tema, `para la Comuna ${lugar.comuna}`].filter(Boolean).join(" ");
}

function sentidosDe(termino: string | undefined): Sugerencia[] | undefined {
  if (normalizar(termino ?? "") !== "san lorenzo") return undefined;
  return [
    {
      id: "club",
      pregunta: "¿Te referís al club San Lorenzo?",
      consulta: "proyectos del club San Lorenzo",
      detalle: "En el sumario aparece como «club San Lorenzo» o «San Lorenzo de Almagro».",
      accion: "buscar",
    },
    {
      id: "calle",
      pregunta: "¿Buscás una calle o el pasaje San Lorenzo?",
      consulta: "proyectos del pasaje San Lorenzo",
      detalle: "No hay una «calle San Lorenzo» en los sumarios. El que figura es el pasaje San Lorenzo.",
      accion: "buscar",
    },
    {
      id: "obra",
      pregunta: "¿Querés la obra del estadio?",
      consulta: "proyectos del estadio del club San Lorenzo",
      detalle: "La obra figura como «estadio del club San Lorenzo».",
      accion: "buscar",
    },
  ];
}

function mencionaCalle(consulta: string): boolean {
  return /\b(calle|avenida|pasaje|diagonal)\b/.test(normalizar(consulta));
}
