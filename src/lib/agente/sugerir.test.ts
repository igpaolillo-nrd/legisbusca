import { describe, expect, it } from "vitest";
import { interpretar } from "./interpretar";
import { sugerir } from "./sugerir";

const AHORA = new Date("2026-11-26T18:00:00-03:00");

describe("sugerencias cuando la consulta es amplia", () => {
  it("propone comuna, calle y última semana para Villa Crespo", () => {
    const consulta = "cuáles son los últimos proyectos ingresados para aplicar en el barrio de villa crespo?";
    const lectura = interpretar(consulta, AHORA);
    expect(lectura.modo).toBe("dirigida");
    expect(lectura.termino).toBe("VILLA CRESPO");
    expect(lectura.lugar).toMatchObject({ nombre: "Villa Crespo", comuna: 15, origen: "barrio" });
    expect(lectura.autorTexto).toBeUndefined();
    expect(lectura.recencia).toBe("abierta");

    const ideas = sugerir({ consulta, interpretacion: lectura, cantidad: 12, modo: "agente" });
    expect(ideas.map((idea) => idea.id)).toEqual(["comuna", "calle", "semana"]);
    expect(ideas[0]?.pregunta).toBe(
      "¿Querés saber cuáles son los últimos proyectos ingresados para la Comuna 15?",
    );
    expect(ideas[0]?.consulta).toBe("últimos proyectos ingresados para la Comuna 15");
    expect(ideas[1]?.accion).toBe("completar");
    expect(ideas[1]?.pregunta).toBe("¿Buscás una calle o avenida en especial?");
    expect(ideas[2]?.pregunta).toBe("¿Querés los resultados de la última semana?");
  });

  it("la comuna y la última semana se pueden volver a interpretar", () => {
    const comuna = interpretar("últimos proyectos ingresados para la Comuna 15", AHORA);
    expect(comuna.termino).toBe("COMUNA 15");
    expect(comuna.lugar?.origen).toBe("comuna");
    expect(sugerir({ consulta: comuna.textoOriginal, interpretacion: comuna, cantidad: 12, modo: "agente" }).map((idea) => idea.id)).not.toContain("comuna");

    const semana = interpretar("proyectos de villa crespo de la última semana", AHORA);
    expect(semana.fechaDesde).toBe("19/11/2026");
    expect(semana.fechaHasta).toBe("26/11/2026");
    expect(semana.recencia).toBe("semana");
    expect(semana.termino).toBe("VILLA CRESPO");
    expect(
      sugerir({ consulta: semana.textoOriginal, interpretacion: semana, cantidad: 3, modo: "agente" }).some(
        (idea) => idea.id === "semana",
      ),
    ).toBe(false);
  });

  it("acota San Lorenzo por el club, el pasaje o la obra cuando hay muchas coincidencias", () => {
    const consulta = "qué proyectos hay de san lorenzo?";
    const lectura = interpretar(consulta, AHORA);
    const ideas = sugerir({ consulta, interpretacion: lectura, cantidad: 12, modo: "agente" });
    expect(ideas.map((idea) => idea.id)).toEqual(["club", "calle", "obra"]);
    expect(ideas[0]?.pregunta).toBe("¿Te referís al club San Lorenzo?");
    expect(ideas[1]?.pregunta).toBe("¿Buscás una calle o el pasaje San Lorenzo?");
    expect(ideas[2]?.pregunta).toBe("¿Querés la obra del estadio?");
    expect(sugerir({ consulta, interpretacion: lectura, cantidad: 3, modo: "agente" })).toEqual([]);
  });

  it("acota una muestra larga sin lugar: semana, año y tipo", () => {
    const lectura = interpretar("No puedo pagar el alquiler", AHORA);
    const ideas = sugerir({
      consulta: "No puedo pagar el alquiler",
      interpretacion: lectura,
      cantidad: 12,
      modo: "agente",
    });
    expect(ideas.map((idea) => idea.id)).toEqual(["semana", "anio", "ley"]);
  });

  it("pregunta si el apellido es la persona o la calle", () => {
    const lectura = interpretar("proyectos sobre Conde", AHORA);
    lectura.homonimo = {
      apellido: "Conde",
      nombre: "Conde, María Andrea",
      vigencia: "historica",
      trato: "legisladora",
    };
    const ideas = sugerir({ consulta: "proyectos sobre Conde", interpretacion: lectura, cantidad: 2, modo: "agente" });
    expect(ideas.map((idea) => idea.id)).toEqual(["legislador", "calle"]);
    expect(ideas[0]?.pregunta).toContain("Conde, María Andrea");
    expect(ideas[0]?.pregunta).toContain("mandato cumplido");
    expect(ideas[0]?.consulta).toBe("proyectos de la legisladora Conde");
    expect(ideas[1]?.pregunta).toBe("¿O sobre la calle Conde?");
    expect(ideas[1]?.consulta).toBe("proyectos de la calle Conde");
  });

  it("no sugiere cuando la búsqueda ya es corta y precisa", () => {
    const lectura = interpretar("proyecto de ley de transporte de este año", AHORA);
    expect(sugerir({ consulta: lectura.textoOriginal, interpretacion: lectura, cantidad: 2, modo: "agente" })).toEqual([]);
    expect(sugerir({ consulta: "3509-D-2026", interpretacion: interpretar("3509-D-2026", AHORA), cantidad: 1, modo: "agente" })).toEqual([]);
  });
});
