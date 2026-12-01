import { describe, expect, it } from "vitest";
import { interpretar, literalizar } from "./interpretar";

const AHORA = new Date("2026-11-26T18:00:00-03:00");

describe("intérprete legislativo", () => {
  it("traduce una frase cotidiana a la palabra que el sumario sí contiene", () => {
    const lectura = interpretar("No puedo pagar el alquiler", AHORA);
    expect(lectura.modo).toBe("dirigida");
    expect(lectura.termino).toBe("ALQUILER");
    expect(lectura.termino).not.toBe("NO PUEDO PAGAR EL ALQUILER");
    expect(lectura.comparacionLiteral).toBe(true);
    expect(lectura.resumen).toContain("ALQUILER");
    expect(lectura.autorTexto).toBeUndefined();
  });

  it("arma tipo, tema y año en una consulta de proyecto de ley", () => {
    const lectura = interpretar("proyecto de ley de transporte de este año", AHORA);
    expect(lectura.tipo).toEqual({ id: "1", nombre: "LEY" });
    expect(lectura.termino).toBe("TRANSPORTE");
    expect(lectura.anio).toBe("2026");
    expect(lectura.autorTexto).toBeUndefined();
  });

  it("reconoce el número de expediente en los dos formatos habituales", () => {
    expect(interpretar("expediente 3509-D-2026", AHORA).expediente).toEqual({ numero: "3509", anio: "2026" });
    expect(interpretar("Expediente 3509 de 2026", AHORA).modo).toBe("expediente");
    expect(interpretar("carátula expediente 3626-D-2026 programa de alquiler", AHORA).expediente).toEqual({
      numero: "3626",
      anio: "2026",
    });
  });

  it("separa autor, tipo y tema", () => {
    const lectura = interpretar("declaraciones de Grillo sobre teatro", AHORA);
    expect(lectura.tipo?.id).toBe("3");
    expect(lectura.autorTexto).toBe("grillo");
    expect(lectura.termino).toBe("TEATRO");
  });

  it("marca estado en comisión y el tema residuos", () => {
    const lectura = interpretar("en comisión sobre residuos", AHORA);
    expect(lectura.estado).toEqual({ id: "7", nombre: "EN COMISION" });
    expect(lectura.termino).toBe("RESIDUOS");
    expect(lectura.comisionTexto).toBeUndefined();
  });

  it("busca una ley sancionada por su número y no como palabra clave", () => {
    const lectura = interpretar("ley 6292", AHORA);
    expect(lectura.modo).toBe("ley");
    expect(lectura.leyNumero).toBe("6292");
    expect(lectura.termino).toBeUndefined();
  });

  it("pide más precisión cuando la consulta no tiene eje", () => {
    expect(interpretar("", AHORA).modo).toBe("vacia");
    expect(interpretar("proyectos de ley del año pasado", AHORA).modo).toBe("vacia");
    expect(interpretar("proyectos de ley del año pasado", AHORA).anio).toBe("2025");
  });

  it("toma subte, el año y una palabra alternativa", () => {
    const lectura = interpretar("subte este año", AHORA);
    expect(lectura.termino).toBe("SUBTE");
    expect(lectura.terminoAlternativo).toBe("SUBTERRANEO");
    expect(lectura.anio).toBe("2026");
  });

  it("lee el apellido compuesto después de diputada", () => {
    const lectura = interpretar("proyectos de la diputada La Blunda", AHORA);
    expect(lectura.autorTexto).toBe("la blunda");
    expect(lectura.modo).toBe("dirigida");
  });

  it("advierte el falso amigo de colectivo", () => {
    const lectura = interpretar("colectivo", AHORA);
    expect(lectura.termino).toBe("COLECTIVO");
    expect(lectura.advertencias.join(" ")).toContain("inconsciente");
  });

  it("lee un rango de fechas junto con el tema", () => {
    const lectura = interpretar("alquileres desde 01/03/2024 hasta 1/12/2024", AHORA);
    expect(lectura.termino).toBe("ALQUILER");
    expect(lectura.fechaDesde).toBe("01/03/2024");
    expect(lectura.fechaHasta).toBe("01/12/2024");
  });

  it("lee un barrio como lugar y no como apellido", () => {
    const lectura = interpretar(
      "cuáles son los últimos proyectos ingresados para aplicar en el barrio de villa crespo?",
      AHORA,
    );
    expect(lectura.lugar?.comuna).toBe(15);
    expect(lectura.autorTexto).toBeUndefined();
    expect(lectura.termino).toBe("VILLA CRESPO");
  });

  it("lee inteligencia artificial como sumario de una ley, no como autor", () => {
    const lectura = interpretar("que ley hay respecto de inteligencia artificial?", AHORA);
    expect(lectura.modo).toBe("dirigida");
    expect(lectura.tipo).toEqual({ id: "1", nombre: "LEY" });
    expect(lectura.termino).toBe("INTELIGENCIA ARTIFICIAL");
    expect(lectura.autorTexto).toBeUndefined();
  });

  it("usa el tema dicho cuando no está en el léxico", () => {
    const lectura = interpretar("proyectos respecto de huertas comunitarias", AHORA);
    expect(lectura.termino).toBe("HUERTAS COMUNITARIAS");
    expect(lectura.autorTexto).toBeUndefined();
  });

  it("busca San Lorenzo como sumario y no lo deja sin eje", () => {
    const lectura = interpretar("qué proyectos hay de san lorenzo?", AHORA);
    expect(lectura.modo).toBe("dirigida");
    expect(lectura.termino).toBe("SAN LORENZO");
    expect(lectura.autorTexto).toBeUndefined();
    expect(lectura.tipo).toBeUndefined();
  });

  it("distingue el club, el pasaje y la obra del estadio", () => {
    expect(interpretar("proyectos del club San Lorenzo", AHORA).termino).toBe("CLUB SAN LORENZO");
    expect(interpretar("proyectos del pasaje San Lorenzo", AHORA).termino).toBe("PASAJE SAN LORENZO");
    expect(interpretar("proyectos del estadio del club San Lorenzo", AHORA).termino).toBe("ESTADIO DEL CLUB SAN LORENZO");
  });

  it("deja un apellido suelto como sumario y como posible legislador", () => {
    const sobre = interpretar("proyectos sobre Conde", AHORA);
    expect(sobre.termino).toBe("CONDE");
    expect(sobre.posibleApellido).toBe("CONDE");
    expect(sobre.autorTexto).toBeUndefined();

    const de = interpretar("qué proyectos hay de barroetaveña?", AHORA);
    expect(de.termino).toBe("BARROETAVENA");
    expect(de.posibleApellido).toBe("BARROETAVENA");
    expect(de.autorTexto).toBeUndefined();
    expect(interpretar("Conde", AHORA).posibleApellido).toBe("CONDE");
  });

  it("no trata como apellido una calle ni a quien ya se nombró como diputada", () => {
    const calle = interpretar("proyectos de la calle Conde", AHORA);
    expect(calle.termino).toBe("CALLE CONDE");
    expect(calle.posibleApellido).toBeUndefined();
    const diputada = interpretar("proyectos de la diputada La Blunda", AHORA);
    expect(diputada.autorTexto).toBe("la blunda");
    expect(diputada.posibleApellido).toBeUndefined();
    expect(interpretar("qué proyectos hay de san lorenzo?", AHORA).posibleApellido).toBeUndefined();
  });

  it("toma un nombre de dos palabras dicho con «de» aunque no esté en el léxico", () => {
    const lectura = interpretar("qué proyectos hay de la usina del arte", AHORA);
    expect(lectura.termino).toBe("USINA DEL ARTE");
    expect(lectura.autorTexto).toBeUndefined();
  });

  it("en modo literal no traduce la frase", () => {
    const lectura = literalizar(interpretar("No puedo pagar el alquiler", AHORA), "No puedo pagar el alquiler");
    expect(lectura.termino).toBe("No puedo pagar el alquiler");
    expect(lectura.tipo).toBeUndefined();
    expect(lectura.comparacionLiteral).toBe(false);
  });
});
