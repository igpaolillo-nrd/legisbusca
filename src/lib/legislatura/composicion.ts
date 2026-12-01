import type { FetchLike } from "./cliente";
import { normalizar } from "@/lib/agente/normalizar";

const BASE = "https://parlamentaria.legislatura.gob.ar/webservices/Json.asmx";

export const FUENTE_COMPOSICION_ACTUAL = "https://www.legislatura.gob.ar/seccion/composicion-actual.html";
export const FUENTE_COMPOSICION_HISTORICA = "https://www.legislatura.gob.ar/seccion/composicion-historica.html";

export type Legislador = {
  apellido: string;
  nombre: string;
  nombreCompleto: string;
  idAutor: string;
  sexo: "FEMENINO" | "MASCULINO" | "";
  vigencia: "actual" | "historica";
  cantidad: number;
};

const CACHE_MS = 6 * 60 * 60 * 1000;
let cache: { vence: number; lista: Legislador[] } | null = null;

export function vaciarCacheLegisladores(): void {
  cache = null;
}

export async function listarLegisladores(fetchImpl: FetchLike = fetch): Promise<Legislador[]> {
  const usarCache = fetchImpl === fetch;
  if (usarCache && cache && cache.vence > Date.now()) return cache.lista;

  const [actuales, historicos] = await Promise.all([
    traerLista(`${BASE}/GetDiputadosActivosNuevo`, "diputados", "actual", fetchImpl),
    traerLista(`${BASE}/GetDiputadosHistorico`, "diputadosHistorico", "historica", fetchImpl),
  ]);
  const lista = [...actuales, ...historicos];
  if (usarCache && lista.length > 0) cache = { vence: Date.now() + CACHE_MS, lista };
  return lista;
}

export function coincidencia(lista: Legislador[], apellido: string): Legislador | null {
  const clave = normalizar(apellido);
  if (!clave) return null;
  const iguales = lista.filter((item) => normalizar(item.apellido) === clave);
  if (iguales.length === 0) return null;
  const actuales = iguales.filter((item) => item.vigencia === "actual");
  const pool = actuales.length > 0 ? actuales : iguales;
  return [...pool].sort((a, b) => b.cantidad - a.cantidad)[0] ?? null;
}

export function parsearLegisladores(xml: string, vigencia: Legislador["vigencia"], etiqueta: string): Legislador[] {
  const bloques = xml.matchAll(new RegExp(`<${etiqueta}\\b[^>]*>([\\s\\S]*?)</${etiqueta}>`, "gi"));
  const lista: Legislador[] = [];
  for (const bloque of bloques) {
    const apellido = campo(bloque[1] ?? "", "apellido");
    const nombre = campo(bloque[1] ?? "", "nombre");
    const idAutor = campo(bloque[1] ?? "", "id_autor");
    if (!apellido || !idAutor) continue;
    const sexo = campo(bloque[1] ?? "", "sexo");
    const cantidad = Number(campo(bloque[1] ?? "", "cantidad_exptes_autor"));
    lista.push({
      apellido,
      nombre,
      nombreCompleto: nombre ? `${apellido}, ${nombre}` : apellido,
      idAutor,
      sexo: sexo === "FEMENINO" || sexo === "MASCULINO" ? sexo : "",
      vigencia,
      cantidad: Number.isFinite(cantidad) ? cantidad : 0,
    });
  }
  return lista;
}

async function traerLista(
  url: string,
  etiqueta: string,
  vigencia: Legislador["vigencia"],
  fetchImpl: FetchLike,
): Promise<Legislador[]> {
  try {
    const respuesta = await fetchImpl(url, {
      method: "POST",
      headers: {
        Accept: "text/xml, */*",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "LegisBusca/0.1 (prototipo academico; consulta publica)",
      },
      body: "id_bloque=",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!respuesta.ok) return [];
    return parsearLegisladores(await respuesta.text(), vigencia, etiqueta);
  } catch {
    return [];
  }
}

function campo(bloque: string, etiqueta: string): string {
  const match = bloque.match(new RegExp(`<${etiqueta}>([\\s\\S]*?)</${etiqueta}>`, "i"));
  return decodificar(match?.[1] ?? "").replace(/\s+/g, " ").trim();
}

function decodificar(valor: string): string {
  return valor
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
