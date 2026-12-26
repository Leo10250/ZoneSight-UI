const clock = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});
export function timeOf(ts: number) {
  return clock.format(new Date(ts * 1000));
}
export function dayOf(ts: number) {
  return date.format(new Date(ts * 1000));
}
export function duration(seconds: number | null | undefined) {
  if (seconds == null) return "—";
  const s = Math.floor(seconds);
  if (s < 60) return seconds.toFixed(1) + "s";
  if (s < 3600) return Math.floor(s / 60) + "m " + (s % 60) + "s";
  return Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m";
}
export function cameraLabel(id: string) {
  return id.replace(/^cam-(\d+)$/, "Camera $1");
}
export function localDate(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function dayStart(day: string, offset = 0) {
  const d = new Date(day + "T00:00:00");
  d.setDate(d.getDate() + offset);
  return d.getTime() / 1000;
}
