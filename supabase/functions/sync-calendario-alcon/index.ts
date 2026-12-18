// Supabase Edge Function: sync-calendario-alcon
// Lee el Google Calendar "ALCON - PLAN DE CARGA" (link iCal privado guardado en Vault como
// "alcon_ics_url") y copia sus eventos a public.llegadas_externas. Se ejecuta cada hora (pg_cron).
// Los eventos que ALCON borra o cancela también se borran acá.

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const FUENTE = "ALCON";
const DIAS_ATRAS = 90; // se guardan llegadas desde hace 3 meses en adelante

const h = (extra: Record<string, string> = {}) => ({
  apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", ...extra,
});
async function sb(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init, headers: h(init.headers as Record<string, string>) });
  const t = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status} en ${path.split("?")[0]}: ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

const desescapar = (s: string) =>
  s.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\").trim();

type Prop = { params: Record<string, string>; valor: string };
function leerEventos(ics: string) {
  const lineas = ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const eventos: Record<string, Prop>[] = [];
  let ev: Record<string, Prop> | null = null;
  for (const l of lineas) {
    if (l === "BEGIN:VEVENT") { ev = {}; continue; }
    if (l === "END:VEVENT") { if (ev) eventos.push(ev); ev = null; continue; }
    if (!ev) continue;
    const i = l.indexOf(":"); if (i < 0) continue;
    const [nombre, ...ps] = l.slice(0, i).split(";");
    const params: Record<string, string> = {};
    ps.forEach((p) => { const [k, v] = p.split("="); params[k.toUpperCase()] = v; });
    ev[nombre.toUpperCase()] = { params, valor: l.slice(i + 1) };
  }
  return eventos;
}

// Uruguay está en UTC-3 todo el año
function fechaHora(p?: Prop) {
  if (!p) return null;
  const v = p.valor, m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, hh, mi, ss, z] = m;
  if (!hh) return { fecha: `${y}-${mo}-${d}`, instante: null, diaEntero: true };
  let inst: Date;
  if (z) inst = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mi, +ss));
  else inst = new Date(Date.UTC(+y, +mo - 1, +d, +hh + 3, +mi, +ss)); // hora local (Montevideo u otra zona dada): se toma como hora de Montevideo
  const local = new Date(inst.getTime() - 3 * 3600e3);
  return { fecha: local.toISOString().slice(0, 10), instante: inst.toISOString(), diaEntero: false };
}

async function sincronizar() {
  const url = await sb("rpc/secreto_calendario", { method: "POST", body: JSON.stringify({ p_nombre: "alcon_ics_url" }) });
  if (!url) throw new Error("No está guardado el link del calendario (alcon_ics_url)");
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Google Calendar respondió ${r.status}`);
  const ics = await r.text();
  if (!ics.includes("BEGIN:VCALENDAR")) throw new Error("La respuesta de Google no es un calendario");

  const desde = new Date(Date.now() - DIAS_ATRAS * 864e5).toISOString().slice(0, 10);
  const filas = new Map<string, Record<string, unknown>>();
  let recurrentes = 0;
  for (const e of leerEventos(ics)) {
    if ((e.STATUS?.valor || "").toUpperCase() === "CANCELLED") continue;
    const ini = fechaHora(e.DTSTART), uid = e.UID?.valor;
    if (!ini || !uid || ini.fecha < desde) continue;
    if (e.RRULE) recurrentes++;
    const id = `${FUENTE}:${uid}${e["RECURRENCE-ID"] ? ":" + e["RECURRENCE-ID"].valor : ""}`;
    const fin = fechaHora(e.DTEND);
    filas.set(id, {
      id, fuente: FUENTE,
      titulo: desescapar(e.SUMMARY?.valor || ""),
      descripcion: desescapar(e.DESCRIPTION?.valor || "").slice(0, 5000),
      ubicacion: desescapar(e.LOCATION?.valor || ""),
      fecha: ini.fecha, inicio: ini.instante, fin: fin?.instante ?? null, todo_el_dia: ini.diaEntero,
      modificado: fechaHora(e["LAST-MODIFIED"])?.instante ?? null,
      synced_at: new Date().toISOString(),
    });
  }
  const lista = [...filas.values()];
  for (let i = 0; i < lista.length; i += 200) {
    await sb("llegadas_externas", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(lista.slice(i, i + 200)) });
  }
  // borrar lo que ALCON sacó de su calendario
  const actuales: { id: string }[] = await sb(`llegadas_externas?select=id&fuente=eq.${FUENTE}&limit=10000`);
  const sobran = actuales.map((x) => x.id).filter((id) => !filas.has(id));
  for (let i = 0; i < sobran.length; i += 50) {
    const lote = sobran.slice(i, i + 50).map((id) => `"${id.replace(/"/g, '\\"')}"`).join(",");
    await sb(`llegadas_externas?id=in.(${encodeURIComponent(lote)})`, { method: "DELETE" });
  }
  await sb("sync_calendarios", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ fuente: FUENTE, ultimo_ok: new Date().toISOString(), ultimo_error: null, eventos: lista.length }) });
  return { eventos: lista.length, borrados: sobran.length, recurrentes };
}

Deno.serve(async () => {
  try {
    const r = await sincronizar();
    return new Response(JSON.stringify({ ok: true, ...r }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    const msg = String((e as Error).message || e);
    try {
      await sb("sync_calendarios", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ fuente: FUENTE, ultimo_error: msg.slice(0, 500) }) });
    } catch (_) { /* nada */ }
    return new Response(JSON.stringify({ ok: false, error: msg }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
