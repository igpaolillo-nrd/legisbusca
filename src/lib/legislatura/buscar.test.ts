import { describe, expect, it } from "vitest";
import type { ElegirHerramienta } from "@/lib/agente/ciclo";
import { buscar, elegir, puntaje } from "./buscar";
import type { Expediente } from "./tipos";
import type { FetchLike } from "./cliente";

const AHORA = new Date("2026-11-26T18:00:00-03:00");

function json(datos: unknown, status = 200): Response {
  return new Response(JSON.stringify(datos), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function autorSinCota(url: string): boolean {
  const consulta = new URL(url);
  const autor = consulta.searchParams.get("IdAutoresInternos");
  return Boolean(autor) && !consulta.searchParams.get("Sumario") && !consulta.searchParams.get("AnioParlamentario") && !consulta.searchParams.get("FechaDesde");
}

function expediente(parcial: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id_expediente: "10",
    nro_de_expediente: "3510-D-2026",
    sumario: "SE CREA EL PROGRAMA ALQUILER GARANTIZADO",
    autor_des: "PEREZ, ANA",
    coautores_des: "",
    tipo_proyecto_des: "LEY",
    fch_inicio: "1/3/2026",
    ubicacion_des: "COMISIÓN",
    descripcion: "EN COMISION",
    TieneSancion: "0",
    ...parcial,
  };
}

describe("búsqueda dirigida", () => {
  it("consulta ALQUILER y compara la frase literal", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("Sumario=ALQUILER")) return json([expediente()]);
      if (url.toLowerCase().includes("pagar")) return json([]);
      return json([]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "No puedo pagar el alquiler" },
      { fetchImpl, ahora: AHORA },
    );

    expect(respuesta.error).toBeUndefined();
    expect(respuesta.interpretacion.termino).toBe("ALQUILER");
    expect(respuesta.resultados).toHaveLength(1);
    expect(respuesta.resultados[0]?.numero).toBe("3510-D-2026");
    expect(respuesta.literal.consultada).toBe(true);
    expect(respuesta.literal.cantidad).toBe(0);
    expect(respuesta.seleccion).toBe("no-disponible");
    expect(respuesta.pasos).toEqual([]);
    expect(urls.some((url) => url.includes("Sumario=ALQUILER") && !url.toLowerCase().includes("pagar"))).toBe(true);
    expect(urls.some((url) => url.toLowerCase().includes("pagar"))).toBe(true);
  });

  it("resuelve al autor y manda su id junto con el tema y el tipo", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("GetAutoresInternos")) {
        return new Response(
          `<ArrayOfString><string>{"First":"GRILLO, ALEJANDRO OMAR","Second":"67243"}</string></ArrayOfString>`,
          { status: 200, headers: { "content-type": "text/xml" } },
        );
      }
      if (url.includes("Sumario=TEATRO")) {
        return json([
          expediente({
            id_expediente: "20",
            nro_de_expediente: "3684-D-2026",
            sumario: "SE DECLARA DE INTERÉS CULTURAL LA OBRA TEATRAL",
            autor_des: "GRILLO, ALEJANDRO OMAR",
            tipo_proyecto_des: "DECLARACION",
          }),
        ]);
      }
      return json([]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "declaraciones de Grillo sobre teatro" },
      { fetchImpl, ahora: AHORA },
    );

    expect(respuesta.autorResuelto).toEqual({ id: "67243", nombre: "GRILLO, ALEJANDRO OMAR" });
    expect(urls.some((url) => url.includes("IdAutoresInternos=67243") && url.includes("Sumario=TEATRO") && url.includes("IdProyectoTipo=3"))).toBe(true);
    expect(respuesta.resultados[0]?.tipo).toBe("DECLARACION");
  });

  it("busca por número de expediente sin pasar por el sumario", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      urls.push(String(input));
      return new Response(
        `<ArrayOfExpedienteAvanzado><expedienteAvanzado><id_expediente>99</id_expediente><nro_de_expediente>3509-D-2026</nro_de_expediente><sumario>ALQUILERES</sumario><autor_des>X</autor_des><tipo_proyecto_des>LEY</tipo_proyecto_des></expedienteAvanzado></ArrayOfExpedienteAvanzado>`,
        { status: 200, headers: { "content-type": "text/xml" } },
      );
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "3509-D-2026" },
      { fetchImpl, ahora: AHORA },
    );

    expect(urls[0]).toContain("GetExpedienteByNroyAnio");
    expect(urls[0]).toContain("NroExpediente=3509");
    expect(respuesta.resultados[0]?.urlOficial).toContain("expediente.aspx?id=99");
  });

  it("busca en el sumario una palabra que no es legislador y no pide todos los años de un autor", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("GetDiputados")) {
        return new Response("<Listado></Listado>", { status: 200, headers: { "content-type": "text/xml" } });
      }
      if (url.includes("Sumario=ZUTANO")) return json([expediente({ sumario: "OBRA EN ZUTANO" })]);
      return json([]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "declaraciones de Zutano" },
      { fetchImpl, ahora: AHORA },
    );

    expect(respuesta.interpretacion.termino).toBe("ZUTANO");
    expect(respuesta.resultados).toHaveLength(1);
    expect(respuesta.cruce).toBeUndefined();
    expect(urls.some(autorSinCota)).toBe(false);
    expect(respuesta.advertencias.join(" ")).not.toContain("no listo todos los proyectos");
  });

  it("busca leyes de inteligencia artificial por el sumario, no por el autor", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("Sumario=INTELIGENCIA+ARTIFICIAL") || url.includes("Sumario=INTELIGENCIA%20ARTIFICIAL")) {
        return json([
          expediente({
            id_expediente: "1268",
            nro_de_expediente: "1268-D-2026",
            sumario: "LEY DE USO DE LA INTELIGENCIA ARTIFICIAL EN LA EDUCACIÓN",
          }),
        ]);
      }
      return json([]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "que ley hay respecto de inteligencia artificial?" },
      { fetchImpl, ahora: AHORA },
    );

    expect(respuesta.interpretacion.termino).toBe("INTELIGENCIA ARTIFICIAL");
    expect(respuesta.autorResuelto).toBeNull();
    expect(respuesta.resultados[0]?.numero).toBe("1268-D-2026");
    expect(urls.some((url) => url.includes("IdProyectoTipo=1") && url.includes("INTELIGENCIA"))).toBe(true);
    expect(urls.some((url) => url.includes("GetAutoresInternos"))).toBe(false);
  });

  it("cruza Conde con la composición y no muestra condena como si fuera la calle", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("GetDiputadosActivosNuevo")) {
        return new Response(
          "<Listado><diputados><apellido>Biasi</apellido><nombre>Vanina</nombre><sexo>FEMENINO</sexo><id_autor>67451</id_autor></diputados></Listado>",
          { status: 200, headers: { "content-type": "text/xml" } },
        );
      }
      if (url.includes("GetDiputadosHistorico")) {
        return new Response(
          "<Listado><diputadosHistorico><apellido>Conde</apellido><nombre>María Andrea</nombre><id_autor>66404</id_autor><cantidad_exptes_autor>372</cantidad_exptes_autor></diputadosHistorico><diputadosHistorico><apellido>Garcia Conde</apellido><nombre>Luis</nombre><id_autor>66676</id_autor><cantidad_exptes_autor>10</cantidad_exptes_autor></diputadosHistorico></Listado>",
          { status: 200, headers: { "content-type": "text/xml" } },
        );
      }
      if (url.includes("CALLE")) {
        return json([
          expediente({
            id_expediente: "c1",
            nro_de_expediente: "1158-J-2022",
            sumario: "CIRCULACION DE CALLE CONDE ENTRE ECHEVERRIA",
          }),
        ]);
      }
      if (url.includes("Sumario=CONDE")) {
        return json([
          expediente({ id_expediente: "x", nro_de_expediente: "2668-D-2025", sumario: "CONDENA A LOS RESPONSABLES" }),
          expediente({ id_expediente: "y", nro_de_expediente: "240-D-2026", sumario: "CONDECORACIONES" }),
        ]);
      }
      if (url.includes("IdAutoresInternos=66404") && url.includes("AnioParlamentario=2020")) {
        return json([
          expediente({
            id_expediente: "p",
            nro_de_expediente: "100-D-2020",
            sumario: "DERECHOS DE LAS MUJERES",
            autor_des: "CONDE, MARIA ANDREA",
          }),
        ]);
      }
      return json([]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "proyectos sobre Conde" },
      { fetchImpl, ahora: AHORA },
    );

    expect(respuesta.error).toBeUndefined();
    expect(respuesta.interpretacion.termino).toBe("CONDE");
    expect(respuesta.interpretacion.homonimo?.nombre).toBe("Conde, María Andrea");
    expect(respuesta.interpretacion.homonimo?.vigencia).toBe("historica");
    expect(respuesta.cruce?.delLegislador.map((item) => item.numero)).toEqual(["100-D-2020"]);
    expect(respuesta.cruce?.otros.map((item) => item.numero)).toEqual(["1158-J-2022"]);
    expect(respuesta.cruce?.encabezado).toContain("¿Querés ver más proyectos de Conde o sobre la calle?");
    expect(respuesta.sugerencias.map((idea) => idea.id)).toEqual(["legislador", "calle"]);
    expect(respuesta.sugerencias[1]?.consulta).toBe("proyectos de la calle Conde");
    expect(urls.some(autorSinCota)).toBe(false);
    expect(urls.some((url) => url.includes("GetDiputadosHistorico"))).toBe(true);
    expect(urls.some((url) => url.includes("GetDiputadosActivosNuevo"))).toBe(true);
  });

  it("busca Barroetaveña en el sumario y no pide todos sus proyectos juntos", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("GetDiputadosActivosNuevo")) {
        return new Response("<Listado></Listado>", { status: 200, headers: { "content-type": "text/xml" } });
      }
      if (url.includes("GetDiputadosHistorico")) {
        return new Response(
          "<Listado><diputadosHistorico><apellido>Barroetaveña</apellido><nombre>Matías</nombre><sexo>MASCULINO</sexo><id_autor>66906</id_autor><cantidad_exptes_autor>80</cantidad_exptes_autor></diputadosHistorico></Listado>",
          { status: 200, headers: { "content-type": "text/xml" } },
        );
      }
      if (url.includes("Sumario=BARROETAVENA")) {
        return json([
          expediente({
            id_expediente: "b",
            nro_de_expediente: "1178-D-2021",
            sumario: "DESIGNASE A LOS DIPUTADOS BARROETAVENA Y REYES",
          }),
        ]);
      }
      if (url.includes("IdAutoresInternos=66906") && url.includes("AnioParlamentario=2026")) {
        return json([
          expediente({
            id_expediente: "b2",
            nro_de_expediente: "3250-D-2026",
            sumario: "PROYECTO DEL DIPUTADO",
            autor_des: "BARROETAVENA, MATIAS",
          }),
        ]);
      }
      return json([]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "qué proyectos hay de barroetaveña?" },
      { fetchImpl, ahora: AHORA },
    );

    expect(respuesta.error).toBeUndefined();
    expect(respuesta.interpretacion.termino).toBe("BARROETAVENA");
    expect(respuesta.interpretacion.autorTexto).toBeUndefined();
    expect(respuesta.cruce?.delLegislador[0]?.numero).toBe("3250-D-2026");
    expect(respuesta.cruce?.otros[0]?.numero).toBe("1178-D-2021");
    expect(urls.some(autorSinCota)).toBe(false);
  });

  it("explica cuando el registro no responde", async () => {
    const fetchImpl: FetchLike = async () => json({ mensaje: "no" }, 500);
    const respuesta = await buscar(
      { modo: "agente", consulta: "alquileres" },
      { fetchImpl, ahora: AHORA },
    );
    expect(respuesta.error).toContain("registro público");
    expect(respuesta.resultados).toEqual([]);
  });
});

describe("agente que elige herramientas", () => {
  function guion(pasos: Array<{ nombre: string; argumentos?: Record<string, string> }>): ElegirHerramienta {
    let indice = 0;
    return async () => {
      const paso = pasos[indice];
      indice += 1;
      if (!paso) return { tipo: "fin", motivo: "listo" };
      return { tipo: "herramienta", llamada: { nombre: paso.nombre, argumentos: paso.argumentos ?? {} } };
    };
  }

  it("busca ALQUILER recién después de interpretar", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("Sumario=ALQUILER")) return json([expediente()]);
      return json([]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "No puedo pagar el alquiler" },
      {
        fetchImpl,
        ahora: AHORA,
        elegirHerramienta: guion([
          { nombre: "interpretar" },
          { nombre: "buscar_en_registro", argumentos: { sumario: "ALQUILER" } },
        ]),
      },
    );

    expect(respuesta.seleccion).toBe("modelo");
    expect(respuesta.fuente).toBe("modelo");
    expect(respuesta.interpretacion.termino).toBe("ALQUILER");
    expect(respuesta.resultados).toHaveLength(1);
    expect(respuesta.pasos.map((paso) => paso.herramienta)).toEqual(["interpretar", "buscar_en_registro"]);
    expect(urls.some((url) => url.includes("Sumario=ALQUILER"))).toBe(true);
    expect(urls.some((url) => url.toLowerCase().includes("pagar"))).toBe(true);
  });

  it("no manda la oración rechazada al registro y reintenta con el término corto", async () => {
    const sumarios: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      const sumario = new URL(url).searchParams.get("Sumario");
      if (sumario) sumarios.push(sumario);
      return json([]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "No puedo pagar el alquiler" },
      {
        fetchImpl,
        ahora: AHORA,
        elegirHerramienta: guion([
          { nombre: "buscar_en_registro", argumentos: { sumario: "No puedo pagar el alquiler" } },
          { nombre: "interpretar" },
          { nombre: "buscar_en_registro", argumentos: { sumario: "ALQUILER" } },
        ]),
      },
    );

    expect(respuesta.pasos[0]?.supervision).toBe("rechazada");
    expect(sumarios.filter((sumario) => sumario.toUpperCase() === "ALQUILER")).toHaveLength(1);
    expect(sumarios.filter((sumario) => sumario.toLowerCase().includes("pagar"))).toHaveLength(1);
    expect(respuesta.seleccion).toBe("modelo");
  });

  it("resuelve el autor y usa el id que devolvió la herramienta", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("GetAutoresInternos")) {
        return new Response(
          `<ArrayOfString><string>{"First":"GRILLO, ALEJANDRO OMAR","Second":"67243"}</string></ArrayOfString>`,
          { status: 200, headers: { "content-type": "text/xml" } },
        );
      }
      return json([expediente({ autor_des: "GRILLO, ALEJANDRO OMAR", sumario: "TEATRO" })]);
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "declaraciones de Grillo sobre teatro" },
      {
        fetchImpl,
        ahora: AHORA,
        elegirHerramienta: guion([
          { nombre: "interpretar" },
          { nombre: "resolver_autor", argumentos: { texto: "Grillo" } },
          { nombre: "buscar_en_registro", argumentos: { sumario: "TEATRO", tipoId: "3", autorId: "67243" } },
        ]),
      },
    );

    expect(respuesta.autorResuelto).toEqual({ id: "67243", nombre: "GRILLO, ALEJANDRO OMAR" });
    expect(urls.some((url) => url.includes("IdAutoresInternos=67243") && url.includes("Sumario=TEATRO") && url.includes("IdProyectoTipo=3"))).toBe(true);
    expect(respuesta.pasos.map((paso) => paso.supervision)).toEqual(["automatica", "automatica", "automatica"]);
  });

  it("busca 3509-D-2026 por número y no abre la búsqueda avanzada", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      urls.push(String(input));
      return new Response(
        `<ArrayOfExpedienteAvanzado><expedienteAvanzado><id_expediente>99</id_expediente><nro_de_expediente>3509-D-2026</nro_de_expediente><sumario>ALQUILERES</sumario><autor_des>X</autor_des><tipo_proyecto_des>LEY</tipo_proyecto_des></expedienteAvanzado></ArrayOfExpedienteAvanzado>`,
        { status: 200, headers: { "content-type": "text/xml" } },
      );
    };

    const respuesta = await buscar(
      { modo: "agente", consulta: "3509-D-2026" },
      {
        fetchImpl,
        ahora: AHORA,
        elegirHerramienta: guion([
          { nombre: "interpretar" },
          { nombre: "buscar_por_numero", argumentos: { numero: "3509", anio: "2026" } },
        ]),
      },
    );

    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("GetExpedienteByNroyAnio");
    expect(respuesta.resultados[0]?.urlOficial).toContain("expediente.aspx?id=99");
    expect(respuesta.seleccion).toBe("modelo");
  });

  it("informa cero resultados cuando el dato no está en el registro", async () => {
    const fetchImpl: FetchLike = async () => json([]);
    const respuesta = await buscar(
      { modo: "agente", consulta: "expedientes sobre el planeta Marte" },
      {
        fetchImpl,
        ahora: AHORA,
        elegirHerramienta: guion([
          { nombre: "interpretar" },
          { nombre: "buscar_en_registro", argumentos: { sumario: "MARTE" } },
        ]),
      },
    );

    expect(respuesta.resultados).toEqual([]);
    expect(respuesta.error).toBeUndefined();
    expect(respuesta.seleccion).toBe("modelo");
    expect(respuesta.interpretacion.termino).toBe("MARTE");
  });

  it("vuelve al recorrido fijo si el modelo no llega a buscar", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      urls.push(String(input));
      if (String(input).includes("Sumario=ALQUILER")) return json([expediente()]);
      return json([]);
    };
    const respuesta = await buscar(
      { modo: "agente", consulta: "No puedo pagar el alquiler" },
      { fetchImpl, ahora: AHORA, elegirHerramienta: async () => ({ tipo: "fin", motivo: "no sé" }) },
    );

    expect(respuesta.seleccion).toBe("fija");
    expect(respuesta.interpretacion.termino).toBe("ALQUILER");
    expect(respuesta.resultados).toHaveLength(1);
    expect(respuesta.pasos.some((paso) => paso.herramienta === "interprete")).toBe(true);
    expect(respuesta.advertencias.some((nota) => nota.includes("Resolvió el intérprete"))).toBe(true);
    expect(urls.some((url) => url.includes("Sumario=ALQUILER"))).toBe(true);
  });

  it("deja la acotación como un paso humano, no como una herramienta del modelo", async () => {
    const fetchImpl: FetchLike = async () => json([expediente({ sumario: "VILLA CRESPO" })]);
    const respuesta = await buscar(
      { modo: "agente", consulta: "cuáles son los últimos proyectos ingresados para aplicar en el barrio de villa crespo?" },
      { fetchImpl, ahora: AHORA },
    );

    expect(respuesta.seleccion).toBe("no-disponible");
    expect(respuesta.pasos).toEqual([
      {
        herramienta: "acotar",
        argumentos: {},
        resultado: "La persona elige si precisa la comuna, una calle o la fecha. El agente no lo hace solo.",
        supervision: "humana",
      },
    ]);
    expect(respuesta.sugerencias.map((idea) => idea.id)).toEqual(["comuna", "calle", "semana"]);
  });
});

describe("catálogo y orden", () => {
  it("prefiere el apellido exacto frente a una coincidencia parcial", () => {
    const elegido = elegir(
      [
        { id: "1", nombre: "ESCUELA GRIERSON" },
        { id: "2", nombre: "GRILLO, ALEJANDRO OMAR" },
      ],
      "grillo",
    );
    expect(elegido?.id).toBe("2");
  });

  it("baja los sumarios de inconsciente colectivo", () => {
    const interpretacion = {
      textoOriginal: "colectivo",
      resumen: "",
      modo: "dirigida" as const,
      termino: "COLECTIVO",
      comparacionLiteral: false,
      advertencias: [],
    };
    const transporte: Expediente = {
      id: "1",
      numero: "10-D-2026",
      sumario: "PARADA DE COLECTIVOS",
      autor: "",
      coautores: "",
      tipo: "",
      inicio: "",
      ultimoMovimiento: "",
      ubicacion: "",
      estado: "",
      sancionado: null,
      urlOficial: "",
    };
    const otro: Expediente = { ...transporte, id: "2", numero: "11-D-2026", sumario: "INCONSCIENTE COLECTIVO" };
    expect(puntaje(transporte, interpretacion)).toBeGreaterThan(puntaje(otro, interpretacion));
  });
});
