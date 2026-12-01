import { describe, expect, it } from "vitest";
import { coincidencia, parsearLegisladores } from "./composicion";

const HISTORICO = `
<Listado>
  <diputadosHistorico>
    <apellido>Conde</apellido>
    <nombre>María Andrea</nombre>
    <id_autor>66404</id_autor>
    <cantidad_exptes_autor>372</cantidad_exptes_autor>
  </diputadosHistorico>
  <diputadosHistorico>
    <apellido>Garcia Conde</apellido>
    <nombre>Luis</nombre>
    <id_autor>66676</id_autor>
    <cantidad_exptes_autor>10</cantidad_exptes_autor>
  </diputadosHistorico>
</Listado>`;

describe("composición de la Legislatura", () => {
  it("matchea el apellido exacto y no un apellido compuesto", () => {
    const lista = parsearLegisladores(HISTORICO, "historica", "diputadosHistorico");
    expect(coincidencia(lista, "conde")?.idAutor).toBe("66404");
    expect(coincidencia(lista, "CONDE")?.nombreCompleto).toBe("Conde, María Andrea");
    expect(coincidencia(lista, "garcia") ).toBeNull();
  });

  it("prefiere a quien tiene mandato vigente", () => {
    const historicos = parsearLegisladores(HISTORICO, "historica", "diputadosHistorico");
    const actuales = parsearLegisladores(
      "<diputados><apellido>Conde</apellido><nombre>Otra</nombre><sexo>FEMENINO</sexo><id_autor>1</id_autor></diputados>",
      "actual",
      "diputados",
    );
    expect(coincidencia([...historicos, ...actuales], "conde")).toMatchObject({
      idAutor: "1",
      vigencia: "actual",
      sexo: "FEMENINO",
    });
  });
});
