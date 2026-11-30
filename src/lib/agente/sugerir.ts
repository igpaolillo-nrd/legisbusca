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

  const lugar = interpretacion.lugar;
  const amplia =
    cantidad >= UMBRAL_AMPLIO ||
    interpretacion.recencia === "abierta" ||
    lugar?.origen === "barrio";
  if (!amplia) return [];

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

function mencionaCalle(consulta: string): boolean {
  return /\b(calle|avenida|pasaje|diagonal)\b/.test(normalizar(consulta));
}
