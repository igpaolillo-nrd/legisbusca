"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RespuestaBusqueda } from "@/lib/legislatura/buscar";
import { ExternalLink, Volume2 } from "lucide-react";

export function Resultados({ respuesta }: { respuesta: RespuestaBusqueda }) {
  const { resultados } = respuesta;

  return (
    <section className="flex flex-col gap-3" aria-live="polite">
      <div>
        <p className="font-mono text-[11px] tracking-[0.18em] text-[#67e8f9] uppercase">Registro</p>
        <h2 className="mt-1 text-sm text-[#dbe7ff]">Expedientes de la muestra</h2>
      </div>
      {resultados.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-[#1e3a5f] px-4 py-8 text-center text-sm text-[#c5d2e8]">
          El registro no devolvió expedientes con esos filtros. Probá una de las acotaciones o la versión clásica.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {resultados.map((item) => (
            <li key={item.id || item.numero} className="rounded-3xl border border-[#1e3a5f] bg-[#07101f]/85 p-4">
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
          ))}
        </ol>
      )}
    </section>
  );
}

function hablar(texto: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const frase = new SpeechSynthesisUtterance(texto);
  frase.lang = "es-AR";
  window.speechSynthesis.speak(frase);
}
