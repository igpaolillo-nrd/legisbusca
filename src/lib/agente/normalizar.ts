export function tienePalabra(texto: string, palabra: string): boolean {
  const token = normalizar(palabra).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!token) return false;
  return new RegExp(`(?:^|\\s)${token}(?:\\s|$)`).test(normalizar(texto));
}

export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/ñ/g, "n")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[“”«»]/g, " ")
    .replace(/[^a-z0-9\s/-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function anioEnBuenosAires(ahora = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Buenos_Aires",
      year: "numeric",
    }).format(ahora),
  );
}

/** Fecha calendario de Buenos Aires, en dd/mm/aaaa. `dias` desplaza hacia adelante o atrás. */
export function fechaEnBuenosAires(ahora = new Date(), dias = 0): string {
  const desplazada = new Date(ahora.getTime() + dias * 86_400_000);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(desplazada);
}
