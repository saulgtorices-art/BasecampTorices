/** Temporada navideña: del 1 de diciembre al 6 de enero (hora de CDMX). */
export function enTemporadaNavidad(d = new Date()) {
  const [mes, dia] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", month: "numeric", day: "numeric" })
    .format(d)
    .split("-")
    .map(Number);
  return mes === 12 || (mes === 1 && (dia ?? 0) <= 6);
}
