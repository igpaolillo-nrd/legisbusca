import Link from "next/link";

export function Marca({ chica = false }: { chica?: boolean }) {
  return (
    <Link
      href="/"
      className={
        chica
          ? "text-xl font-medium tracking-tight text-white"
          : "text-3xl leading-none font-medium tracking-tight text-white"
      }
    >
      LegisBusca
    </Link>
  );
}
