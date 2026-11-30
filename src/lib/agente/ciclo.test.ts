import { describe, expect, it } from "vitest";
import { correrCiclo, leerDecision, type ElegirHerramienta, type Ejecutores } from "./ciclo";
import { interpretar } from "./interpretar";
import type { Expediente } from "@/lib/legislatura/tipos";

const AHORA = new Date("2026-11-26T18:00:00-03:00");

function guion(pasos: Array<{ nombre: string; argumentos?: Record<string, string> }>): ElegirHerramienta {
  let indice = 0;
  return async () => {
    const paso = pasos[indice];
    indice += 1;
    if (!paso) return { tipo: "fin", motivo: "listo" };
    return { tipo: "herramienta", llamada: { nombre: paso.nombre, argumentos: paso.argumentos ?? {} } };
  };
}

function ejecutores(parcial: Partial<Ejecutores> = {}): Ejecutores {
  return {
    interpretar: (consulta) => interpretar(consulta, AHORA),
    resolverAutor: async () => null,
    resolverComision: async () => null,
    buscarRegistro: async () => [],
    buscarNumero: async () => [],
    buscarLey: async () => [],
    compararLiteral: async () => ({ cantidad: 0, tope: false }),
    ordenar: (lista) => lista,
    ...parcial,
  };
}

describe("lectura de la decisión", () => {
  it("lee una llamada a herramienta y convierte los argumentos a texto", () => {
    expect(
      leerDecision({
        candidates: [
          {
            content: {
              parts: [{ functionCall: { name: "buscar_en_registro", args: { sumario: "ALQUILER", tipoId: 3 } } }],
            },
          },
        ],
      }),
    ).toEqual({
      tipo: "herramienta",
      llamada: { nombre: "buscar_en_registro", argumentos: { sumario: "ALQUILER", tipoId: "3" } },
    });
  });

  it("trata un cierre de texto como fin", () => {
    expect(
      leerDecision({ candidates: [{ content: { parts: [{ text: "No hace falta otra búsqueda." }] } }] }),
    ).toEqual({ tipo: "fin", motivo: "No hace falta otra búsqueda." });
  });

  it("devuelve null si no hay candidatos", () => {
    expect(leerDecision({})).toBeNull();
    expect(leerDecision({ candidates: [] })).toBeNull();
  });
});

describe("ciclo de herramientas", () => {
  it("rechaza la oración completa y deja pasar el término corto", async () => {
    const sumarios: string[] = [];
    const ciclo = await correrCiclo(
      "No puedo pagar el alquiler",
      guion([
        { nombre: "buscar_en_registro", argumentos: { sumario: "No puedo pagar el alquiler" } },
        { nombre: "interpretar" },
        { nombre: "buscar_en_registro", argumentos: { sumario: "ALQUILER" } },
      ]),
      ejecutores({
        buscarRegistro: async (filtro) => {
          sumarios.push(filtro.sumario ?? "");
          return [];
        },
      }),
    );

    expect(ciclo.pasos[0]?.supervision).toBe("rechazada");
    expect(ciclo.pasos[0]?.resultado).toMatch(/oración/);
    expect(sumarios).toEqual(["ALQUILER"]);
    expect(ciclo.busquedaHecha).toBe(true);
    expect(ciclo.interpretacion.termino).toBe("ALQUILER");
    expect(ciclo.literal.consultada).toBe(true);
    expect(ciclo.literal.cantidad).toBe(0);
  });

  it("rechaza un sumario de tres palabras si es la consulta entera", async () => {
    const sumarios: string[] = [];
    const ciclo = await correrCiclo(
      "pagar el alquiler",
      guion([
        { nombre: "buscar_en_registro", argumentos: { sumario: "pagar el alquiler" } },
        { nombre: "buscar_en_registro", argumentos: { sumario: "ALQUILER" } },
      ]),
      ejecutores({
        buscarRegistro: async (filtro) => {
          sumarios.push(filtro.sumario ?? "");
          return [];
        },
      }),
    );

    expect(ciclo.pasos[0]?.resultado).toContain("oración completa");
    expect(sumarios).toEqual(["ALQUILER"]);
  });

  it("no inventa expedientes cuando el registro vuelve vacío", async () => {
    const ciclo = await correrCiclo(
      "expedientes sobre el planeta Marte",
      guion([{ nombre: "interpretar" }, { nombre: "buscar_en_registro", argumentos: { sumario: "MARTE" } }]),
      ejecutores(),
    );

    expect(ciclo.resultados).toEqual([]);
    expect(ciclo.busquedaHecha).toBe(true);
    expect(ciclo.pasos.map((paso) => paso.herramienta)).toEqual(["interpretar", "buscar_en_registro"]);
    expect(ciclo.pasos.every((paso) => paso.supervision === "automatica")).toBe(true);
  });

  it("arma el expediente desde la herramienta de número, no desde el sumario", async () => {
    const registro: string[] = [];
    const numeros: string[] = [];
    const ficha: Expediente = {
      id: "99",
      numero: "3509-D-2026",
      sumario: "ALQUILERES",
      autor: "X",
      coautores: "",
      tipo: "LEY",
      inicio: "",
      ultimoMovimiento: "",
      ubicacion: "",
      estado: "",
      sancionado: null,
      urlOficial: "https://parlamentaria.legislatura.gob.ar/pages/expediente.aspx?id=99",
    };
    const ciclo = await correrCiclo(
      "3509-D-2026",
      guion([{ nombre: "interpretar" }, { nombre: "buscar_por_numero", argumentos: { numero: "3509", anio: "2026" } }]),
      ejecutores({
        buscarRegistro: async (filtro) => {
          registro.push(filtro.sumario ?? "");
          return [];
        },
        buscarNumero: async (numero, anio) => {
          numeros.push(`${numero}-${anio}`);
          return [ficha];
        },
      }),
    );

    expect(registro).toEqual([]);
    expect(numeros).toEqual(["3509-2026"]);
    expect(ciclo.resultados).toEqual([ficha]);
    expect(ciclo.interpretacion.modo).toBe("expediente");
  });
});
