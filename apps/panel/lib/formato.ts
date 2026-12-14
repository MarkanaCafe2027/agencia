// Fechas legibles en hora de Lima (mismo resultado en el servidor y en el navegador).

const fmt = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
});

export const fechaHoraLarga = (iso: string) => fmt.format(new Date(iso));
