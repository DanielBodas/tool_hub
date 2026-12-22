"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import {
  Plus,
  Settings2,
  Store,
  ReceiptText,
  Search,
  ChevronRight,
  ChevronLeft,
  PencilLine,
  ShieldCheck,
  Undo2,
  Clock3,
  X,
  Trash2,
  Camera,
  Download,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { ToolOpening } from "@/components/ToolOpening";
import {
  blank,
  product,
  shift,
  remaining,
  states,
  checkTicket,
  checkSettings,
  type Ticket,
  type Settings,
  type Item,
} from "./model";
import "./tickets.css";

const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
const dateLabel = (v: string) =>
  v ? v.split("-").reverse().join("/") : "Sin fecha";
const money = (s: string) =>
  Number(s.replace(",", ".")).toLocaleString("es-ES", {
    style: "currency",
    currency: "EUR",
  });
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const api = "/api/tickets";
const filters = [
  "Todos",
  "Devolución",
  "Garantía",
  "Próximos",
  "Sin adjunto",
  "Reclamaciones",
  "Devueltos",
  "Sin plazos",
];
function deadline(value: string, now: string) {
  const n = remaining(value, now);
  return n === 0
    ? "Hoy"
    : n === 1
      ? "Mañana"
      : n < 0
        ? "Venció el " + dateLabel(value)
        : dateLabel(value);
}
function suggested(start: string, p: Settings) {
  return {
    ...product(),
    until: shift(start, p.days),
    warranty: shift(start, p.months, true),
  };
}
async function prepare(f: File) {
  if (
    f.size <= 4000000 &&
    ["application/pdf", "image/jpeg", "image/png"].includes(f.type)
  )
    return f;
  if (!f.type.startsWith("image/") || f.size > 30000000)
    throw Error("Elige un PDF de hasta 4 MB o una imagen de hasta 30 MB.");
  const img = await createImageBitmap(f);
  const c = document.createElement("canvas"),
    ratio = Math.min(1, 2700 / Math.max(img.width, img.height));
  c.width = img.width * ratio;
  c.height = img.height * ratio;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const b = await new Promise<Blob | null>((resolve) =>
    c.toBlob(resolve, "image/jpeg", 0.88),
  );
  if (!b || b.size > 4000000) throw Error("Reduce el tamaño de la imagen.");
  return new File([b], "Ticket.jpg", { type: "image/jpeg" });
}
function DateField({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
}) {
  return (
    <div className="abDate">
      <label>
        {label}
        <input
          type="date"
          aria-label={label}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <button
        type="button"
        disabled={!value}
        aria-label={"Borrar " + label.toLowerCase()}
        onClick={() => change("")}
      >
        <X />
      </button>
    </div>
  );
}
export function TicketsModule() {
  const { scopedFetch, readOnly, mode } = useWorkspace();
  const [data, setData] = useState<{ rows: Ticket[]; prefs: Settings }>();
  const [now, setNow] = useState(today),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState(0);
  const [draft, setDraft] = useState<Ticket>(),
    [settings, setSettings] = useState<Settings>();
  const [file, setFile] = useState<File>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [detail, setDetail] = useState<number | null>(null);
  const [panel, setPanel] = useState(0),
    [current, setCurrent] = useState(0);
  const manual = useRef(new WeakMap<Item, Set<string>>());
  function choose(k: number) {
    setCurrent(k);
    setError("");
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const load = useCallback(async () => {
    try {
      const r = await scopedFetch(api);
      if (!r.ok) throw Error();
      setData(await r.json());
      setError("");
    } catch {
      setError(
        "No se pudo actualizar la lista. Comprueba el acceso y vuelve a intentarlo.",
      );
    }
  }, [scopedFetch]);
  useEffect(() => {
    const timer = setTimeout(load, 0);
    const interval = setInterval(() => setNow(today()), 30000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [load]);
  const open = !!(draft || settings);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
      dialog.current?.querySelector(".tkbody")?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [open]);
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    results.current?.scrollTo(0, 0);
  }, [filter, query]);
  if (!data)
    return error ? (
      <div role="alert">
        {error} <button onClick={load}>Reintentar</button>
      </div>
    ) : (
      <ToolOpening />
    );
  const { rows, prefs } = data;
  const list = rows.flatMap((t) =>
    t.items.map((i, index) => {
      const active = i.status !== "Devuelto";
      const a = remaining(i.until, now),
        b = remaining(i.warranty, now);
      const ret = active && a >= 0 && isFinite(a),
        w = active && b >= 0 && isFinite(b);
      const next = Math.min(ret ? a : Infinity, w ? b : Infinity);
      return {
        t,
        i,
        index,
        next,
        matches: [
          true,
          ret,
          w,
          next <= Number(prefs.notice),
          !t.file,
          i.status === "En reclamación",
          !active,
          active && !i.until && !i.warranty,
        ],
      };
    }),
  );
  const shown = list.filter(
    ({ t, i, matches }) =>
      matches[filter] &&
      normalize(
        [t.shop, t.reference, i.name, i.serial, i.notes].join(" "),
      ).includes(normalize(query.trim())),
  );
  if (filter === 3 || filter === 1 || filter === 2)
    shown.sort((a, b) =>
      filter === 3
        ? a.next - b.next
        : (filter === 1 ? a.i.until : a.i.warranty).localeCompare(
            filter === 1 ? b.i.until : b.i.warranty,
          ),
    );
  if (filter === 0)
    shown.sort(
      (a, b) =>
        (a.matches[3] ? a.next : Infinity) - (b.matches[3] ? b.next : Infinity),
    );
  function close(force = false) {
    if (!force && (busy || (dirty && !confirm("¿Descartar los cambios?"))))
      return;
    setDirty(false);
    setPanel(0);
    setCurrent(0);
    setDetail(null);
    setDraft(undefined);
    setSettings(undefined);
    setFile(undefined);
    setError("");
  }
  function edit(p: Partial<Ticket>) {
    if (!draft) return;
    setDirty(true);
    setError("");
    setDraft({ ...draft, ...p });
  }
  function item(k: number, p: Partial<Item>) {
    const old = draft!.items[k],
      updated = { ...old, ...p };
    manual.current.set(
      updated,
      new Set([...(manual.current.get(old) || []), ...Object.keys(p)]),
    );
    edit({ items: draft!.items.map((i, j) => (j === k ? updated : i)) });
  }
  function changeDate(p: Partial<Ticket>) {
    const t = { ...draft!, ...p };
    const next = suggested(t.delivery || t.date, prefs);
    edit({
      ...p,
      items: t.items.map((i) => {
        if (t.id) return i;
        const touched = manual.current.get(i) || new Set<string>();
        const updated = {
          ...i,
          until: touched.has("until") ? i.until : next.until,
          warranty: touched.has("warranty") ? i.warranty : next.warranty,
        };
        manual.current.set(updated, touched);
        return updated;
      }),
    });
  }
  async function save(op: string) {
    if (busy || readOnly) return;
    if (op === "delete") {
      if (
        !confirm("¿Eliminar el ticket, todos sus productos y el justificante?")
      )
        return;
    } else if (settings && !checkSettings(settings)) {
      setError("Usa de 0 a 999. El aviso es obligatorio.");
      return;
    } else if (draft && !checkTicket(draft)) {
      const fail = (msg: string, page: number, index = current) => {
        setPanel(page);
        setCurrent(index);
        setError(msg);
      };
      if (!draft.shop.trim()) return fail("Indica la tienda.", 0);
      if (draft.delivery && draft.delivery < draft.date)
        return fail("La entrega no puede ser anterior a la compra.", 1);
      for (const [k, i] of draft.items.entries()) {
        const prefix = "Producto " + (k + 1) + " · ";
        if (!i.name.trim()) return fail(prefix + "Falta el nombre.", 0, k);
        if (i.price && !/^\d{1,8}([.,]\d{1,2})?$/.test(i.price))
          return fail(prefix + "Usa un precio como 29,95.", 0, k);
        for (const [name, date] of [
          ["devolución", i.until],
          ["garantía", i.warranty],
        ])
          if (date && date < (draft.delivery || draft.date))
            return fail(
              prefix +
                "La fecha de " +
                name +
                " debe ser igual o posterior a la entrega o compra.",
              1,
              k,
            );
      }
      return fail("Revisa que las fechas estén completas.", 1);
    }
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("op", op);
      form.set("record", JSON.stringify(settings || draft));
      if (file && op === "save") form.set("file", file);
      const r = await scopedFetch(api, { method: "POST", body: form });
      if (!r.ok) {
        setError((await r.json()).error || "No se pudo guardar.");
        return;
      }
      close(true);
      setFilter(0);
      setQuery("");
      await load();
    } catch {
      setError(
        "No se pudo confirmar el cambio. Comprueba la conexión y revisa la lista.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function download(ticket: Ticket) {
    setBusy(true);
    setError("");
    try {
      const r = await scopedFetch(api + "?file=" + ticket.id);
      if (!r.ok) throw Error();
      const blob = await r.blob(),
        a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        "Ticket-" + (ticket.date || ticket.id) + "." + blob.type.split("/")[1];
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch {
      setError("No se pudo descargar el documento.");
    } finally {
      setBusy(false);
    }
  }
  const selected = detail === null ? undefined : draft?.items[detail];
  function navigate(index: number) {
    setDetail(index);
    dialog.current?.querySelector(".tkbody")?.scrollTo(0, 0);
  }
  function beginEdit() {
    choose(detail ?? 0);
    setPanel(0);
    setDetail(null);
    dialog.current?.querySelector(".tkbody")?.scrollTo(0, 0);
  }
  const active = draft?.items[current];
  const start = draft?.delivery || draft?.date;
  return (
    <div className="tickets">
      <div className="tkbar">
        <div style={{ flex: 1 }}>
          <h2>Mis compras</h2>
          <small>
            {rows.length} {rows.length === 1 ? "ticket" : "tickets"} ·{" "}
            {mode === "shared" ? "Compartido" : "Individual"}
          </small>
        </div>
        <button
          aria-label="Configuración"
          onClick={() => setSettings({ ...prefs })}
        >
          <Settings2 />
        </button>
        {!readOnly && rows.length > 0 && (
          <button
            className="primary"
            onClick={() =>
              setDraft({ ...blank(now), items: [suggested(now, prefs)] })
            }
          >
            <Plus />
            Nuevo ticket
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <>
          <div className="stats">
            {[Undo2, ShieldCheck, Clock3].map((Icon, j) => (
              <button
                key={j}
                aria-pressed={filter === j + 1}
                onClick={() => setFilter(filter === j + 1 ? 0 : j + 1)}
              >
                <Icon />
                <strong>{list.filter((x) => x.matches[j + 1]).length}</strong>
                <span>
                  {
                    [
                      "Devolución",
                      "En garantía",
                      +prefs.notice === 0
                        ? "Vencen hoy"
                        : "En " +
                          prefs.notice +
                          (+prefs.notice === 1 ? " día" : " días"),
                    ][j]
                  }
                </span>
              </button>
            ))}
          </div>
          <div className="tkbar">
            <label className="finder">
              <Search />
              <input
                type="search"
                aria-label="Buscar compras"
                placeholder="Buscar compras…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label="Filtrar"
              value={filter}
              onChange={(e) => setFilter(+e.target.value)}
            >
              {filters.map((s, k) => (
                <option key={s} value={k}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
      {!open && error && (
        <p role="alert">
          {error} <button onClick={load}>Reintentar</button>
        </p>
      )}
      <div className="tklist" ref={results}>
        {shown.length > 0 && (
          <div className="caption">
            <b aria-live="polite">
              {shown.length} {shown.length === 1 ? "producto" : "productos"}
            </b>
            <span>
              {filter === 0 && shown[0].matches[3]
                ? "Vencen antes"
                : filter >= 1 && filter <= 3
                  ? "Por vencimiento"
                  : "Más recientes primero"}
            </span>
          </div>
        )}
        {!shown.length ? (
          <div className="empty">
            <div className="illustration">
              {rows.length ? <Search /> : <ReceiptText />}
            </div>
            <h2>
              {rows.length
                ? "Sin coincidencias"
                : readOnly
                  ? "Sin compras"
                  : "Guarda tu primer ticket"}
            </h2>
            {rows.length ? (
              <button
                onClick={() => {
                  setFilter(0);
                  setQuery("");
                }}
              >
                Quitar filtros
              </button>
            ) : (
              !readOnly && (
                <>
                  <p>
                    Añade una foto o un PDF. Consulta en un solo lugar cuándo
                    puedes devolver cada producto y hasta cuándo está cubierto.
                  </p>
                  <button
                    className="primary"
                    onClick={() =>
                      setDraft({
                        ...blank(now),
                        items: [suggested(now, prefs)],
                      })
                    }
                  >
                    <Plus />
                    Nuevo ticket
                  </button>
                  <button
                    className="setup"
                    onClick={() => setSettings({ ...prefs })}
                  >
                    <Settings2 />
                    Configurar plazos
                  </button>
                </>
              )
            )}
          </div>
        ) : (
          shown.map(({ t, i, index, matches }) => (
            <article className="receipt" key={t.id + "-" + index}>
              <button
                className="purchase"
                onClick={() => {
                  setDraft(t);
                  setDetail(index);
                }}
              >
                <span className="storeIcon">
                  <Store />
                </span>
                <span className="identity">
                  <b>{i.name}</b>
                  <small>
                    {t.shop} · {dateLabel(t.date)}
                  </small>
                </span>
                <b>{i.price && money(i.price)}</b>
                <ChevronRight />
              </button>
              <div className="lower">
                {matches[6] ? (
                  <span className="returned">Devuelto</span>
                ) : (
                  <div className="dates">
                    {[i.until, i.warranty].map((v, k) => {
                      const n = remaining(v, now);
                      const soon = matches[k + 1] && n <= Number(prefs.notice);
                      const Icon = k ? ShieldCheck : Undo2;
                      return (
                        <div
                          key={k}
                          className={
                            soon ? "soon" : matches[k + 1] ? "live" : ""
                          }
                        >
                          <span>
                            <Icon />
                            {k ? "Garantía" : "Devolución"}
                          </span>
                          <b title={dateLabel(v)}>
                            {soon && n > 1
                              ? "En " + n + " días"
                              : n < 0
                                ? "Vencida"
                                : deadline(v, now)}
                          </b>
                        </div>
                      );
                    })}
                  </div>
                )}
                {t.file && (
                  <button
                    className="fileButton"
                    disabled={busy}
                    onClick={() => download(t)}
                    aria-label={"Descargar justificante de " + i.name}
                    title="Descargar justificante"
                  >
                    <Download />
                    <span>Ticket</span>
                  </button>
                )}
              </div>
              {matches[5] && <span className="claim">En reclamación</span>}
            </article>
          ))
        )}
      </div>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        aria-label={selected ? "Mi compra" : "Gestión de compras"}
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (selected) return;
            save(settings ? "settings" : "save");
          }}
        >
          <div className="tkbar">
            <h2 style={{ flex: 1 }}>
              {settings
                ? "Configuración"
                : draft?.id
                  ? selected
                    ? "Mi compra"
                    : "Editar ticket"
                  : "Nuevo ticket"}
            </h2>
            <button type="button" aria-label="Cerrar" onClick={() => close()}>
              <X />
            </button>
          </div>
          <div className="tkbody">
            {settings && (
              <>
                <p>
                  Los plazos se aplican a nuevas compras desde la entrega o, si
                  falta, desde la compra. Déjalos vacíos si dependen de la
                  tienda.
                </p>
                {(["days", "months", "notice"] as const).map((k, j) => (
                  <label key={k}>
                    {
                      [
                        "Devolución en días (opcional)",
                        "Garantía en meses (opcional)",
                        "Antelación del aviso en días (obligatorio)",
                      ][j]
                    }
                    <input
                      disabled={readOnly}
                      inputMode="numeric"
                      pattern="[0-9]{1,3}"
                      required={j === 2}
                      placeholder="Sin definir"
                      value={settings[k]}
                      onChange={(e) => {
                        setDirty(true);
                        setSettings({ ...settings, [k]: e.target.value });
                      }}
                    />
                  </label>
                ))}
              </>
            )}
            {draft && selected && detail !== null && (
              <div className="abDetail">
                {draft.items.length > 1 && (
                  <div className="abNav">
                    <button
                      type="button"
                      aria-label="Producto anterior"
                      disabled={!detail}
                      onClick={() => navigate(detail - 1)}
                    >
                      <ChevronLeft />
                    </button>
                    <b aria-live="polite">
                      Producto {detail + 1} de {draft.items.length}
                    </b>
                    <button
                      type="button"
                      aria-label="Producto siguiente"
                      disabled={detail === draft.items.length - 1}
                      onClick={() => navigate(detail + 1)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
                <div className="abProduct">
                  <div>
                    <h3>{selected.name}</h3>
                    {selected.price && <strong>{money(selected.price)}</strong>}
                  </div>
                  <span
                    className={selected.status === states[1] ? "claim" : ""}
                  >
                    {selected.status}
                  </span>
                  {selected.serial && <small>Serie · {selected.serial}</small>}
                </div>
                {
                  <div className="abDates">
                    {[selected.until, selected.warranty].map((date, k) => {
                      const n = remaining(date, now),
                        Icon = k ? ShieldCheck : Undo2;
                      return (
                        <div
                          key={k}
                          className={
                            !date || n < 0 || selected.status === states[2]
                              ? "past"
                              : n <= +prefs.notice
                                ? "urgent"
                                : k
                                  ? "covered"
                                  : "returnable"
                          }
                        >
                          <Icon />
                          <div>
                            <b>{k ? "Garantía" : "Devolución"}</b>
                            <small>
                              {date ? dateLabel(date) : "Sin fecha"}
                            </small>
                          </div>
                          {date && selected.status !== states[2] && (
                            <b>
                              {n < 0
                                ? "Vencida"
                                : n < 2
                                  ? deadline(date, now)
                                  : "Quedan " + n + " días"}
                            </b>
                          )}
                        </div>
                      );
                    })}
                  </div>
                }
                <div className="abReceipt">
                  <div className="abMerchant">
                    <Store />
                    <b>{draft.shop}</b>
                    <time>{dateLabel(draft.date)}</time>
                  </div>
                  {draft.reference && (
                    <small>Pedido o ticket · {draft.reference}</small>
                  )}
                  {draft.delivery && (
                    <small>Entrega · {dateLabel(draft.delivery)}</small>
                  )}
                </div>
                {selected.notes && (
                  <div className="abNotes">
                    <b>Seguimiento</b>
                    <p>{selected.notes}</p>
                  </div>
                )}
                {draft.file ? (
                  <button
                    className="abDocument"
                    type="button"
                    disabled={busy}
                    onClick={() => download(draft)}
                  >
                    <ReceiptText />
                    <span>
                      Descargar justificante<small>{draft.file}</small>
                    </span>
                    <Download />
                  </button>
                ) : (
                  <small>Este ticket no tiene justificante adjunto.</small>
                )}
              </div>
            )}
            {draft && active && !selected && (
              <fieldset className="abEditor" disabled={busy || readOnly}>
                <div className="abPicker">
                  {draft.items.length > 1 ? (
                    <select
                      aria-label="Producto del ticket"
                      value={current}
                      onChange={(e) => choose(+e.target.value)}
                    >
                      {draft.items.map((entry, j) => (
                        <option key={j} value={j}>
                          {j + 1}. {entry.name || "Sin nombre"}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <b>Producto 1</b>
                  )}
                  {draft.items.length < 50 && (
                    <button
                      type="button"
                      aria-label="Otro producto"
                      onClick={() => {
                        edit({
                          items: [...draft.items, suggested(start!, prefs)],
                        });
                        choose(draft.items.length);
                        setPanel(0);
                      }}
                    >
                      <Plus />
                      Añadir
                    </button>
                  )}
                  {draft.items.length > 1 && (
                    <button
                      type="button"
                      className="danger"
                      aria-label="Quitar producto"
                      onClick={() => {
                        if (confirm("¿Quitar este producto del ticket?")) {
                          edit({
                            items: draft.items.filter((_, j) => j !== current),
                          });
                          choose(Math.max(0, current - 1));
                        }
                      }}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
                <div className="abTabs">
                  {["Datos", "Fechas", "Detalles"].map((title, j) => (
                    <button
                      type="button"
                      key={title}
                      aria-pressed={panel === j}
                      onClick={() => {
                        setPanel(j);
                        dialog.current
                          ?.querySelector(".tkbody")
                          ?.scrollTo(0, 0);
                      }}
                    >
                      {title}
                    </button>
                  ))}
                </div>
                {panel === 0 && (
                  <>
                    <small>
                      Solo los campos con <b className="requiredMark">*</b> son
                      obligatorios.
                    </small>
                    <label>
                      Nombre del producto{" "}
                      <b aria-hidden="true" className="requiredMark">
                        *
                      </b>
                      <input
                        aria-label="Nombre"
                        required
                        maxLength={150}
                        placeholder="Ej. Auriculares"
                        value={active.name}
                        onChange={(e) =>
                          item(current, { name: e.target.value })
                        }
                      />
                    </label>
                    <div className="pair">
                      <label>
                        Precio (€)
                        <input
                          inputMode="decimal"
                          placeholder="0,00"
                          value={active.price}
                          onChange={(e) =>
                            item(current, { price: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        Estado
                        <select
                          aria-label="Estado"
                          value={active.status}
                          onChange={(e) =>
                            item(current, { status: e.target.value })
                          }
                        >
                          {states.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="abGroup">Para todo el ticket</div>
                    <label>
                      Tienda{" "}
                      <b aria-hidden="true" className="requiredMark">
                        *
                      </b>
                      <input
                        aria-label="Tienda"
                        required
                        list="tkstores"
                        maxLength={150}
                        placeholder="Nombre del comercio"
                        value={draft.shop}
                        onChange={(e) => edit({ shop: e.target.value })}
                      />
                      <datalist id="tkstores">
                        {Array.from(new Set(rows.map((t) => t.shop))).map(
                          (s) => (
                            <option key={s}>{s}</option>
                          ),
                        )}
                      </datalist>
                    </label>
                    {draft.file && !file && (
                      <button
                        type="button"
                        onClick={() => download(draft)}
                        disabled={busy}
                      >
                        <Download />
                        {draft.file}
                      </button>
                    )}

                    {!readOnly && (
                      <div className="tkbar">
                        <label className="attach">
                          <Camera />
                          {file
                            ? file.name
                            : draft.file
                              ? "Sustituir documento"
                              : "Añadir foto o PDF · 4 MB"}
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (!f) return;
                              setBusy(true);
                              setError("");
                              try {
                                const ready = await prepare(f);
                                setFile(ready);
                                edit({ file: ready.name });
                              } catch {
                                setError(
                                  "No se pudo procesar. Prueba con un JPG, PNG o PDF de hasta 4 MB.",
                                );
                              } finally {
                                setBusy(false);
                              }
                            }}
                          />
                        </label>
                        {draft.file && (
                          <button
                            className="danger"
                            type="button"
                            aria-label="Quitar documento"
                            onClick={() => {
                              setFile(undefined);
                              edit({ file: "" });
                            }}
                          >
                            <Trash2 />
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      className="abNext"
                      onClick={() => setPanel(1)}
                    >
                      <Clock3 />
                      Revisar fechas
                      <ChevronRight />
                    </button>
                  </>
                )}
                {panel === 1 && (
                  <>
                    <small>
                      Todas las fechas son opcionales. Usa la × para borrar una
                      fecha.
                    </small>
                    <div className="abGroup">Para todo el ticket</div>
                    <DateField
                      label="Compra"
                      value={draft.date}
                      change={(date) => changeDate({ date })}
                    />
                    <DateField
                      label="Entrega"
                      value={draft.delivery}
                      change={(delivery) => changeDate({ delivery })}
                    />
                    <div className="abGroup">Para este producto</div>
                    <DateField
                      label="Devolver hasta"
                      value={active.until}
                      change={(until) => item(current, { until })}
                    />
                    <DateField
                      label="Garantía hasta"
                      value={active.warranty}
                      change={(warranty) => item(current, { warranty })}
                    />
                    {(prefs.days || prefs.months) && start && (
                      <button
                        type="button"
                        onClick={() => {
                          const s = suggested(start, prefs);
                          item(current, {
                            until: active.until || s.until,
                            warranty: active.warranty || s.warranty,
                          });
                        }}
                      >
                        Aplicar plazos a fechas vacías
                      </button>
                    )}
                    <small>
                      Confirma los plazos con la tienda. Se calculan desde la
                      entrega o, si falta, desde la compra.
                    </small>
                  </>
                )}
                {panel === 2 && (
                  <>
                    <small>Todos estos datos son opcionales.</small>
                    <label>
                      Número de serie
                      <input
                        maxLength={150}
                        value={active.serial}
                        onChange={(e) =>
                          item(current, { serial: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Notas o seguimiento
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={active.notes}
                        onChange={(e) =>
                          item(current, { notes: e.target.value })
                        }
                      />
                    </label>
                    <div className="abGroup">Para todo el ticket</div>
                    <label>
                      Nº de ticket o pedido
                      <input
                        maxLength={150}
                        value={draft.reference}
                        onChange={(e) => edit({ reference: e.target.value })}
                      />
                    </label>
                  </>
                )}
              </fieldset>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {selected && !readOnly && (
            <div className="tkbar">
              <button
                type="button"
                className="primary"
                style={{ flex: 1 }}
                disabled={busy}
                onClick={beginEdit}
              >
                <PencilLine />
                Editar ticket
              </button>
            </div>
          )}
          {!selected && !readOnly && (
            <div className="tkbar">
              {draft?.id && (
                <button
                  className="danger"
                  type="button"
                  disabled={busy}
                  onClick={() => save("delete")}
                >
                  <Trash2 />
                  Eliminar
                </button>
              )}
              <button disabled={busy} className="primary" style={{ flex: 1 }}>
                {busy ? "Procesando…" : "Guardar"}
              </button>
            </div>
          )}
        </form>
      </dialog>
    </div>
  );
}
