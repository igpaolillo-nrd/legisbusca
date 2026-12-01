"use client";

import type { Sugerencia } from "@/lib/agente/sugerir";
import type { Interpretacion } from "@/lib/agente/interpretar";
import type { RespuestaBusqueda } from "@/lib/legislatura/buscar";
import { Button } from "@/components/ui/button";
import { Volume2 } from "lucide-react";

export function PanelTraduccion({ respuesta }: { respuesta: RespuestaBusqueda }) {
  const { interpretacion, literal, resultados, fuente, duracionMs, advertencias } = respuesta;
  const lineas = lineasTecnicas(interpretacion);
  const amplia = respuesta.sugerencias.length > 0;

  return (
    <section className="rounded-3xl border border-[#1e3a5f] bg-[#07101f]/85 p-4">
      <p className="font-mono text-[11px] tracking-[0.18em] text-[#67e8f9] uppercase">Cómo traduce</p>
      <h2 className="mt-1 text-sm leading-5 text-[#dbe7ff]">
        Pasa de una frase cotidiana a los filtros que el registro sí puede ejecutar.
      </h2>

      <ol className="mt-4 space-y-4">
        <li>
          <Paso n="1" titulo="Lenguaje humano" />
          <p className="mt-1 text-sm leading-5 text-[#e7eefc]">«{interpretacion.textoOriginal}»</p>
        </li>
        <li>
          <Paso n="2" titulo="Consulta técnica" />
          <ul className="mt-2 space-y-1 font-mono text-[12px] leading-5 text-[#9ee7ff]">
            {lineas.map((linea) => (
              <li key={linea}>{linea}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-5 text-[#93a4c7]">{interpretacion.resumen}</p>
        </li>
        <li>
          <Paso n="3" titulo="Muestra del registro" />
          <p className="mt-1 text-sm text-[#e7eefc]">
            {resultados.length >= 12 ? "Al menos 12 expedientes" : `${resultados.length} expediente${resultados.length === 1 ? "" : "s"}`}
            {amplia ? ". La muestra queda amplia: se puede precisar." : "."}
          </p>
          {literal.consultada ? (
            <p className="mt-1 text-xs text-[#93a4c7]">
              La frase completa, sin traducir, devolvió {literal.topeAlcanzado ? `al menos ${literal.cantidad}` : literal.cantidad}.
            </p>
          ) : null}
        </li>
      </ol>

      {respuesta.seleccion === "no-disponible" ? (
        <p className="mt-4 text-xs leading-5 text-[#93a4c7]">
          La selección de herramientas no corrió: no hay clave de modelo. Resolvió el intérprete, con el recorrido fijo.
        </p>
      ) : null}

      {respuesta.pasos.length > 0 ? (
        <div className="mt-4">
          <p className="font-mono text-[11px] tracking-[0.18em] text-[#67e8f9] uppercase">Qué eligió el agente</p>
          <ol className="mt-2 space-y-2">
            {respuesta.pasos.map((paso, indice) => (
              <li key={`${paso.herramienta}-${indice}`} className="text-xs leading-5 text-[#dbe7ff]">
                <span className="font-mono text-[#9ee7ff]">{paso.herramienta}</span>
                {Object.keys(paso.argumentos).length > 0 ? (
                  <span className="font-mono text-[#7f93b5]">
                    {" "}
                    {Object.entries(paso.argumentos)
                      .map(([clave, valor]) => `${clave}=${valor}`)
                      .join(" ")}
                  </span>
                ) : null}
                <span className="mt-0.5 block text-[#93a4c7]">{paso.resultado}</span>
                <span className="font-mono text-[10px] tracking-wide text-[#d8b4fe] uppercase">
                  {etiquetaSupervision(paso.supervision)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {advertencias.length > 0 ? (
        <ul className="mt-4 space-y-1 text-xs leading-5 text-[#c9d6ee]">
          {advertencias.map((nota) => (
            <li key={nota}>{nota}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] tracking-wide text-[#7f93b5] uppercase">
          {etiquetaFuente(fuente, respuesta.seleccion)} · {(duracionMs / 1000).toFixed(1)} s
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="border-[#1e3a5f] bg-transparent text-[#dbe7ff] hover:bg-[#10203a]"
          onClick={() => hablar(`${interpretacion.resumen}. ${advertencias.join(". ")}`)}
        >
          <Volume2 />
          Escuchar
        </Button>
      </div>
    </section>
  );
}

export function Sugerencias({
  ideas,
  onElegir,
}: {
  ideas: Sugerencia[];
  onElegir: (idea: Sugerencia) => void;
}) {
  if (ideas.length === 0) return null;
  return (
    <section className="rounded-3xl border border-[#3b2a66] bg-[#120c22]/80 p-4" aria-label="Formas de acotar la búsqueda">
      <p className="font-mono text-[11px] tracking-[0.18em] text-[#d8b4fe] uppercase">Acotar</p>
      <h2 className="mt-1 text-sm text-[#f3e8ff]">
        {ideas.some((idea) => idea.id === "legislador")
          ? "¿Querés ver más proyectos de esa persona o sobre la calle?"
          : "La consulta admite varias lecturas. Estas la acercan."}
      </h2>
      <ul className="mt-3 space-y-2">
        {ideas.map((idea, indice) => (
          <li key={idea.id}>
            <button
              type="button"
              onClick={() => onElegir(idea)}
              className="w-full rounded-2xl border border-[#3b2a66] bg-[#0c1020] px-3 py-2.5 text-left hover:border-[#d8b4fe]"
            >
              <span className="font-mono text-[11px] text-[#d8b4fe]">{indice + 1}</span>
              <span className="mt-0.5 block text-sm leading-5 text-[#f5f3ff]">{idea.pregunta}</span>
              <span className="mt-1 block text-xs leading-5 text-[#b7a8d6]">{idea.detalle}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GrafoTraduccion({ respuesta }: { respuesta: RespuestaBusqueda | null }) {
  const interpretacion = respuesta?.interpretacion;
  const humana = interpretacion?.textoOriginal ?? "una frase cotidiana";
  const tecnica = interpretacion ? lineasTecnicas(interpretacion)[0] ?? "filtros" : "Sumario = …";
  const muestra = respuesta
    ? respuesta.resultados.length >= 12
      ? "≥ 12"
      : String(respuesta.resultados.length)
    : "—";
  const ideas = respuesta?.sugerencias ?? [];

  return (
    <section className="relative min-h-[280px] overflow-hidden rounded-3xl border border-[#1e3a5f] bg-[#050a16]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_40%,rgba(103,232,249,0.16),transparent_28%),radial-gradient(circle_at_30%_70%,rgba(232,121,249,0.12),transparent_26%)]" />
      <svg viewBox="0 0 640 420" className="relative h-full min-h-[280px] w-full" role="img" aria-label="Esquema: frase humana, consulta técnica y registro">
        <defs>
          <filter id="brillo" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {puntos.map((punto) => (
          <circle key={`${punto.x}-${punto.y}`} cx={punto.x} cy={punto.y} r={punto.r} fill={punto.color} opacity={punto.o} />
        ))}
        <line x1="168" y1="150" x2="250" y2="168" stroke="#e879f9" strokeOpacity="0.7" />
        <line x1="430" y1="168" x2="500" y2="150" stroke="#67e8f9" strokeOpacity="0.8" />
        <Nodo x={18} y={108} w={150} h={84} color="#e879f9" titulo="Frase" detalle={recortar(humana, 42)} />
        <Nodo x={250} y={118} w={180} h={100} color="#67e8f9" titulo="Consulta técnica" detalle={tecnica} centro />
        <Nodo x={500} y={108} w={122} h={84} color="#38bdf8" titulo="Registro" detalle={`${muestra} en la muestra`} />
        {ideas.slice(0, 3).map((idea, indice) => (
          <g key={idea.id}>
            <line x1="340" y1="218" x2={120 + indice * 180} y2="300" stroke="#d8b4fe" strokeOpacity="0.55" />
            <Nodo x={40 + indice * 180} y={300} w={160} h={78} color="#d8b4fe" titulo={`Acotar ${indice + 1}`} detalle={recortar(idea.pregunta, 46)} />
          </g>
        ))}
      </svg>
    </section>
  );
}

export function PasosEnReposo() {
  const pasos = [
    { n: "1", titulo: "Frase", texto: "La persona escribe, dicta o acerca una imagen, como se lo contaría a otra." },
    { n: "2", titulo: "Filtros", texto: "El agente se queda con sumario, tipo, año, lugar o número. Descarta la oración." },
    { n: "3", titulo: "Acotación", texto: "Si la muestra es amplia, propone tres lecturas más precisas a partir de esa misma pregunta." },
  ];
  return (
    <section className="rounded-3xl border border-[#1e3a5f] bg-[#07101f]/85 p-4">
      <p className="font-mono text-[11px] tracking-[0.18em] text-[#67e8f9] uppercase">Cómo traduce</p>
      <h2 className="mt-1 text-sm leading-5 text-[#dbe7ff]">Del lenguaje cotidiano a una consulta técnica.</h2>
      <ol className="mt-4 space-y-3">
        {pasos.map((paso) => (
          <li key={paso.n}>
            <Paso n={paso.n} titulo={paso.titulo} />
            <p className="mt-1 text-sm leading-5 text-[#c5d2e8]">{paso.texto}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Paso({ n, titulo }: { n: string; titulo: string }) {
  return (
    <p className="font-mono text-[11px] tracking-[0.14em] text-[#9ee7ff] uppercase">
      {n} · {titulo}
    </p>
  );
}

function Nodo({
  x,
  y,
  w,
  h,
  color,
  titulo,
  detalle,
  centro = false,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  titulo: string;
  detalle: string;
  centro?: boolean;
}) {
  return (
    <g filter={centro ? "url(#brillo)" : undefined}>
      <rect x={x} y={y} width={w} height={h} rx="16" fill="#07111f" stroke={color} strokeOpacity={centro ? 1 : 0.75} />
      <text x={x + 12} y={y + 24} fill={color} fontSize="11" fontFamily="ui-monospace, monospace">
        {titulo.toUpperCase()}
      </text>
      <foreignObject x={x + 12} y={y + 32} width={w - 24} height={h - 40}>
        <p style={{ margin: 0, color: "#e7eefc", fontSize: 12, lineHeight: "16px" }}>{detalle}</p>
      </foreignObject>
    </g>
  );
}

function lineasTecnicas(interpretacion: Interpretacion): string[] {
  if (interpretacion.modo === "expediente" && interpretacion.expediente) {
    const { numero, anio } = interpretacion.expediente;
    return [`Método = por número`, `Expediente = ${numero}-D-${anio}`];
  }
  if (interpretacion.modo === "ley" && interpretacion.leyNumero) {
    return [`Método = sanción`, `Ley = ${interpretacion.leyNumero}`];
  }
  if (interpretacion.modo === "vacia") return ["Sumario = (falta un eje)"];
  const lineas = [`Sumario = ${interpretacion.termino ?? "—"}`];
  if (interpretacion.tipo) lineas.push(`Tipo = ${interpretacion.tipo.nombre}`);
  if (interpretacion.anio) lineas.push(`Año = ${interpretacion.anio}`);
  if (interpretacion.fechaDesde || interpretacion.fechaHasta) {
    lineas.push(`Fechas = ${interpretacion.fechaDesde ?? "…"} → ${interpretacion.fechaHasta ?? "…"}`);
  }
  if (interpretacion.lugar) lineas.push(`Lugar = ${interpretacion.lugar.nombre} · C${interpretacion.lugar.comuna}`);
  if (interpretacion.autorTexto) lineas.push(`Autor ≈ ${interpretacion.autorTexto}`);
  return lineas.slice(0, 5);
}

function recortar(texto: string, largo: number): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= largo) return limpio;
  return `${limpio.slice(0, largo - 1)}…`;
}

function etiquetaFuente(fuente: RespuestaBusqueda["fuente"], seleccion: RespuestaBusqueda["seleccion"]): string {
  if (seleccion === "modelo") return "Agente";
  if (seleccion === "no-disponible") return "Intérprete, recorrido fijo";
  if (fuente === "literal") return "Modo literal";
  if (fuente === "clasica") return "Versión clásica";
  return "Intérprete";
}

function etiquetaSupervision(supervision: RespuestaBusqueda["pasos"][number]["supervision"]): string {
  if (supervision === "rechazada") return "Supervisión rechazada";
  if (supervision === "humana") return "Supervisión humana";
  return "Supervisión automática";
}

function hablar(texto: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const frase = new SpeechSynthesisUtterance(texto);
  frase.lang = "es-AR";
  window.speechSynthesis.speak(frase);
}

const puntos = [
  { x: 80, y: 40, r: 1.4, color: "#67e8f9", o: 0.5 },
  { x: 140, y: 70, r: 1.1, color: "#e879f9", o: 0.45 },
  { x: 520, y: 48, r: 1.6, color: "#67e8f9", o: 0.4 },
  { x: 590, y: 90, r: 1.2, color: "#38bdf8", o: 0.35 },
  { x: 300, y: 40, r: 1.3, color: "#d8b4fe", o: 0.4 },
  { x: 210, y: 250, r: 1.2, color: "#67e8f9", o: 0.3 },
  { x: 460, y: 280, r: 1.4, color: "#e879f9", o: 0.28 },
];
