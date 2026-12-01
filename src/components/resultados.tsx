"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RespuestaBusqueda } from "@/lib/legislatura/buscar";
import { FUENTE_COMPOSICION_ACTUAL, FUENTE_COMPOSICION_HISTORICA } from "@/lib/legislatura/composicion";
import type { Expediente } from "@/lib/legislatura/tipos";
import { ExternalLink, Volume2 } from "lucide-react";

export function Resultados({ respuesta }: { respuesta: RespuestaBusqueda }) {
  const { resultados, cruce } = respuesta;

  return (
    <section className="flex flex-col gap-3" aria-live="polite">
      <div>
        <p className="font-mono text-[11px] tracking-[0.18em] text-[#67e8f9] uppercase">Registro</p>
        <h2 className="mt-1 text-sm text-[#dbe7ff]">
          {cruce ? "Unas pocas coincidencias de las dos lecturas" : "Expedientes de la muestra"}
        </h2>
      </div>
      {cruce ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-6 text-[#e7eefc]">{cruce.encabezado}</p>
          <p className="text-xs leading-5 text-[#93a4c7]">
            Cruce con la{" "}
            <a className="underline" href={FUENTE_COMPOSICION_ACTUAL} target="_blank" rel="noreferrer">
              composición actual
            </a>{" "}
            y la{" "}
            <a className="underline" href={FUENTE_COMPOSICION_HISTORICA} target="_blank" rel="noreferrer">
              composición histórica
            </a>
            .
          </p>
          <Grupo titulo={cruce.etiquetaLegislador} items={cruce.delLegislador} vacio="No alcancé una muestra rápida de esta persona." />
          <Grupo titulo={cruce.etiquetaOtros} items={cruce.otros} vacio="En esta muestra la palabra no aparece sola." />
        </div>
      ) : null}
      {cruce ? null : resultados.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-[#1e3a5f] px-4 py-8 text-center text-sm text-[#c5d2e8]">
          El registro no devolvió expedientes con esos filtros. Probá una de las acotaciones o la versión clásica.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {resultados.map((item) => (
            <Ficha key={item.id || item.numero} item={item} />
          ))}
        </ol>
      )}
    </section>
  );
}

function Grupo({ titulo, items, vacio }: { titulo: string; items: Expediente[]; vacio: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs tracking-wide text-[#67e8f9] uppercase">{titulo}</h3>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#1e3a5f] px-3 py-3 text-sm text-[#c5d2e8]">{vacio}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {items.map((item) => (
            <Ficha key={item.id || item.numero} item={item} />
          ))}
        </ol>
      )}
    </div>
  );
}

function Ficha({ item }: { item: Expediente }) {
  return (
    <li className="rounded-3xl border border-[#1e3a5f] bg-[#07101f]/85 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium text-white">{item.numero || "Sin número"}</p>
        {item.tipo ? <Badge variant="outline">{item.tipo}</Badge> : null}
        {item.sancionado ? <Badge>Sancionado</Badge> : null}
      </div>
      <p className="mt-2 text-sm leading-6 text-[#e7eefc]">{item.sumario || "El registro no trajo sumario."}</p>
      <p className="mt-2 text-xs leading-5 text-[#93a4c7]">
        {[item.autor && `Autoría: ${item.autor}`, item.ubicacion, item.estado, item.inicio && `Inicio ${item.inicio}`]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {item.coautores ? <p className="mt-1 text-xs text-[#93a4c7]">Coautoría: {item.coautores}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          className="border-[#1e3a5f] bg-transparent text-[#dbe7ff] hover:bg-[#10203a]"
          render={<a href={item.urlOficial} target="_blank" rel="noreferrer" />}
        >
          <ExternalLink />
          Ver en el registro
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-[#c5d2e8] hover:bg-[#10203a] hover:text-white"
          onClick={() => hablar(`Expediente ${item.numero}. ${item.sumario}`)}
        >
          <Volume2 />
          Escuchar sumario
        </Button>
      </div>
    </li>
  );
}

function hablar(texto: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const frase = new SpeechSynthesisUtterance(texto);
  frase.lang = "es-AR";
  window.speechSynthesis.speak(frase);
}
