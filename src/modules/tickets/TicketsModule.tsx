"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import {
  Plus,
  Settings2,
  ReceiptText,
  Search,
  ChevronRight,
  ChevronDown,
  PencilLine,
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
function timeLeft(days: number) {
  if (days < 0) return "Vencida";
  if (days === 0) return "Vence hoy";
  if (days === 1) return "Queda 1 día";
  return "Quedan " + days + " días";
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
function Deadlines({
  entry,
  now,
  notice,
  full = false,
}: {
  entry: Item;
  now: string;
  notice: number;
  full?: boolean;
}) {
  return (
    <span className="terms">
      {entry.status !== states[0] && (
        <span className={entry.status === states[2] ? "returned" : "claim"}>
          {entry.status}
        </span>
      )}
      {(full || entry.status !== states[2]) &&
        [entry.until, entry.warranty].map((value, k) => {
          const n = remaining(value, now);
          const status =
            !value || entry.status === states[2]
              ? "inactive"
              : n < 0
                ? "past"
                : n <= Math.min(1, notice)
                  ? "critical"
                  : n <= notice
                    ? "warning"
                    : "safe";
          if (!full && !value) return null;
          return (
            <span
              key={k}
              data-deadline={k ? "warranty" : "return"}
              className={status}
            >
              <i aria-hidden="true" className="termDot" />
              <span>{k ? "Garantía" : "Devolución"}</span>
              <b title={status === "inactive" ? undefined : timeLeft(n)}>
                {value ? (
                  <time
                    dateTime={value}
                    aria-label={
                      dateLabel(value) +
                      (status === "inactive" || full ? "" : ", " + timeLeft(n))
                    }
                  >
                    {dateLabel(value)}
                  </time>
                ) : (
                  "Sin fecha"
                )}
              </b>
              {full && value && entry.status !== states[2] && (
                <small>{timeLeft(n)}</small>
              )}
            </span>
          );
        })}
      {!full &&
        !entry.until &&
        !entry.warranty &&
        entry.status === states[0] && <small>Sin plazos registrados</small>}
    </span>
  );
}
const shopName = (value: string) => value.trim().replace(/\s+/g, " ");
const shopKey = (value: string) => shopName(value).toLocaleLowerCase("es");
function shopOptions(rows: Ticket[]) {
  const shops = new Map<string, string>();
  for (const row of rows) {
    const key = shopKey(row.shop);
    if (key && !shops.has(key)) shops.set(key, shopName(row.shop));
  }
  return shops;
}
function ShopPicker({
  rows,
  value,
  change,
  shared,
}: {
  rows: Ticket[];
  value: string;
  change: (name: string) => void;
  shared: boolean;
}) {
  const options = shopOptions(rows);
  const [adding, setAdding] = useState(
    () => !options.size || (!!value && !options.has(shopKey(value))),
  );
  const input = useRef<HTMLInputElement>(null);
  const selected = options.get(shopKey(value));
  const label = (
    <>
      Tienda{shared ? " (todo el ticket)" : ""}{" "}
      <b className="requiredMark" aria-hidden="true">
        *
      </b>
    </>
  );
  return (
    <div className="shopControl">
      {adding ? (
        <div className="newShop">
          <label>
            {label}
            <input
              ref={input}
              aria-label="Tienda"
              required
              maxLength={150}
              placeholder="Nombre de la tienda"
              value={value}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          {!!options.size && (
            <button
              type="button"
              aria-label="Volver a la lista de tiendas"
              onClick={() => {
                change(selected || "");
                setAdding(false);
              }}
            >
              <ChevronDown />
            </button>
          )}
        </div>
      ) : (
        <label>
          {label}
          <span className="shopSelect">
            <span
              aria-hidden="true"
              className={selected ? "shopTag" : "placeholder"}
            >
              {selected || "Selecciona una tienda"}
            </span>
            <ChevronDown aria-hidden="true" />
            <select
              aria-label="Tienda"
              required
              value={selected ? "shop:" + selected : ""}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "new") {
                  change("");
                  setAdding(true);
                  requestAnimationFrame(() => input.current?.focus());
                } else change(v.slice(5));
              }}
            >
              <option value="" disabled>
                Selecciona una tienda
              </option>
              <option value="new">＋ Añadir tienda</option>
              {Array.from(options.values())
                .sort((a, b) => a.localeCompare(b, "es"))
                .map((name) => (
                  <option key={name} value={"shop:" + name}>
                    {name}
                  </option>
                ))}
            </select>
          </span>
        </label>
      )}
      {adding && selected && <small>Se usará la etiqueta «{selected}».</small>}
    </div>
  );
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
  const [current, setCurrent] = useState(0);
  const manual = useRef(new WeakMap<Item, Set<string>>());
  function choose(k: number) {
    setCurrent(k);
    setError("");
  }
  const [question, ask] = useState<{
    title: string;
    description: string;
    label: string;
    run: () => void;
  }>();
  const promptDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (question) promptDialog.current?.showModal();
    else promptDialog.current?.close();
  }, [question]);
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
    if (!force && busy) return;
    if (!force && dirty) {
      ask({
        title: "¿Descartar los cambios?",
        description: settings
          ? "La configuración seguirá como estaba."
          : "Se perderán los cambios que no hayas guardado.",
        label: "Descartar",
        run: () => close(true),
      });
      return;
    }
    setDirty(false);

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
    if (settings && !checkSettings(settings)) {
      setError("Usa de 0 a 999. El aviso es obligatorio.");
      return;
    } else if (op !== "delete" && draft && !checkTicket(draft)) {
      const fail = (msg: string, page: number, index = current) => {
        requestAnimationFrame(() => {
          const target = dialog.current?.querySelector<HTMLInputElement>(
            page === 1
              ? "input[type=date]"
              : msg.includes("tienda")
                ? '[aria-label="Tienda"]'
                : '[aria-label="Producto"]',
          );
          target?.scrollIntoView({ block: "center" });
        });
        setCurrent(index);
        setError(msg);
      };
      const missing = draft.items.findIndex((entry) => !entry.name.trim());
      if (missing >= 0)
        return fail(
          "Producto " + (missing + 1) + " · Falta el nombre.",
          0,
          missing,
        );
      if (!draft.shop.trim()) return fail("Indica la tienda.", 0);
      if (draft.delivery && draft.delivery < draft.date) {
        const extras = dialog.current?.querySelector("details");
        if (extras) extras.open = true;
        return fail("La entrega no puede ser anterior a la compra.", 1);
      }
      for (const [k, i] of draft.items.entries()) {
        const prefix = "Producto " + (k + 1) + " · ";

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
      const record =
        draft && op === "save"
          ? {
              ...draft,
              shop:
                shopOptions(rows).get(shopKey(draft.shop)) ||
                shopName(draft.shop),
            }
          : settings || draft;
      form.set("record", JSON.stringify(record));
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
  function beginEdit(index: number) {
    choose(index);
    setDetail(null);
    dialog.current?.querySelector(".tkbody")?.scrollTo(0, 0);
  }
  const groups = new Map<string, typeof shown>();
  for (const entry of shown) {
    const key = entry.t.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(entry);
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
            {[0, 1, 2].map((j) => (
              <button
                key={j}
                aria-pressed={filter === j + 1}
                onClick={() => setFilter(filter === j + 1 ? 0 : j + 1)}
              >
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
                ? "Vencimientos próximos primero"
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
          Array.from(groups.values()).map((entries) => {
            const t = entries[0].t;
            return (
              <article className="receipt" key={t.id}>
                <div className="shopRow">
                  <b className="shopTag">{t.shop}</b>{" "}
                  <time>{dateLabel(t.date)}</time>
                  {t.file && (
                    <button
                      className="getFile"
                      aria-label={"Descargar ticket de " + t.shop}
                      disabled={busy}
                      onClick={() => download(t)}
                    >
                      <Download />
                    </button>
                  )}
                </div>
                {entries.map(({ i, index }) => (
                  <button
                    className="purchase"
                    key={index}
                    onClick={() => {
                      setDraft(t);
                      setDetail(index);
                    }}
                  >
                    <span className="productLine">
                      <b>{i.name}</b>
                      {i.price && <b>{money(i.price)}</b>}
                      <ChevronRight />
                    </span>
                    <Deadlines entry={i} now={now} notice={+prefs.notice} />
                  </button>
                ))}
              </article>
            );
          })
        )}
      </div>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        aria-label={selected ? "Ticket de compra" : "Gestión de compras"}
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
                    ? draft.shop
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
              <div className="ticketView">
                <div className="amountBlock">
                  {draft.items.every((x) => x.price) ? (
                    <>
                      <small>Total del ticket</small>
                      <strong>
                        {money(
                          String(
                            draft.items.reduce(
                              (sum, x) =>
                                sum +
                                Math.round(
                                  Number(x.price.replace(",", ".")) * 100,
                                ),
                              0,
                            ) / 100,
                          ),
                        )}
                      </strong>
                    </>
                  ) : (
                    <small>Importe total sin completar</small>
                  )}
                  <div className="ticketLine">
                    <time>{dateLabel(draft.date)}</time>
                    {draft.reference && (
                      <span title={draft.reference}>Nº {draft.reference}</span>
                    )}
                    {draft.delivery && (
                      <time>Entrega {dateLabel(draft.delivery)}</time>
                    )}
                  </div>
                </div>
                {(draft.file || !readOnly) && (
                  <div className="ticketActions">
                    {draft.file && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => download(draft)}
                        title={draft.file}
                      >
                        <Download />
                        Justificante
                      </button>
                    )}
                    {!readOnly && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => beginEdit(detail)}
                      >
                        <PencilLine />
                        Editar ticket
                      </button>
                    )}
                  </div>
                )}
                <div className="itemList">
                  {draft.items.map((entry, j) => {
                    const opened = j === detail;
                    const title = (
                      <>
                        <b>{entry.name}</b>
                        {draft.items.length > 1 && entry.price && (
                          <b>{money(entry.price)}</b>
                        )}
                      </>
                    );
                    return (
                      <div
                        key={j}
                        className={opened ? "focusItem" : "otherItem"}
                      >
                        {draft.items.length === 1 ? (
                          <h3 className="productLine">{title}</h3>
                        ) : (
                          <button
                            className="productLine"
                            type="button"
                            aria-expanded={opened}
                            onClick={(e) => {
                              const target = e.currentTarget;
                              setDetail(j);
                              requestAnimationFrame(() =>
                                target.scrollIntoView({ block: "nearest" }),
                              );
                            }}
                          >
                            {title}
                            <ChevronDown />
                          </button>
                        )}
                        {opened && (
                          <>
                            <Deadlines
                              entry={entry}
                              now={now}
                              notice={+prefs.notice}
                              full
                            />
                            {entry.serial && (
                              <small>Serie · {entry.serial}</small>
                            )}
                            {entry.notes && <p>{entry.notes}</p>}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {draft && active && !selected && (
              <fieldset className="abEditor" disabled={busy || readOnly}>
                <div className="itemFields">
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
                      <small>
                        <b className="requiredMark">*</b> Obligatorio
                      </small>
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
                          requestAnimationFrame(() =>
                            dialog.current
                              ?.querySelector<HTMLInputElement>(
                                '[aria-label="Producto"]',
                              )
                              ?.focus(),
                          );
                        }}
                      >
                        <Plus />
                        Otro producto
                      </button>
                    )}
                    {draft.items.length > 1 && (
                      <button
                        type="button"
                        className="danger"
                        aria-label="Quitar producto"
                        onClick={() => {
                          ask({
                            title: "¿Quitar este producto?",
                            description:
                              (active.name || "El producto") +
                              " se quitará del ticket cuando guardes. Los demás productos se conservarán.",
                            label: "Quitar producto",
                            run: () => {
                              edit({
                                items: draft.items.filter(
                                  (_, j) => j !== current,
                                ),
                              });
                              choose(Math.max(0, current - 1));
                            },
                          });
                        }}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </div>
                  <label>
                    Producto{" "}
                    <b aria-hidden="true" className="requiredMark">
                      *
                    </b>
                    <input
                      aria-label="Producto"
                      required
                      maxLength={150}
                      placeholder="Ej. Auriculares"
                      value={active.name}
                      onChange={(e) => item(current, { name: e.target.value })}
                    />
                  </label>
                  <ShopPicker
                    rows={rows}
                    value={draft.shop}
                    shared={draft.items.length > 1}
                    change={(shop) => edit({ shop })}
                  />
                  <div className="pair">
                    {" "}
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
                    <DateField
                      label="Compra"
                      value={draft.date}
                      change={(date) => changeDate({ date })}
                    />
                  </div>
                </div>
                <div className="ticketFields">
                  <div className="pair">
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
                  </div>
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
                            ask({
                              title: "¿Quitar el justificante?",
                              description:
                                "Al guardar, el ticket quedará sin documento adjunto.",
                              label: "Quitar documento",
                              run: () => {
                                setFile(undefined);
                                edit({ file: "" });
                              },
                            });
                          }}
                        >
                          <Trash2 />
                        </button>
                      )}
                    </div>
                  )}
                  <details key={current}>
                    <summary>
                      Más opciones <small>Estado, entrega, serie y notas</small>
                    </summary>
                    <div className="pair">
                      {" "}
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
                      <DateField
                        label="Entrega"
                        value={draft.delivery}
                        change={(delivery) => changeDate({ delivery })}
                      />
                    </div>{" "}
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
                    <label>
                      Nº de ticket o pedido
                      <input
                        maxLength={150}
                        value={draft.reference}
                        onChange={(e) => edit({ reference: e.target.value })}
                      />
                    </label>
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
                        Completar plazos vacíos según configuración
                      </button>
                    )}
                  </details>
                </div>
              </fieldset>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {!selected && !readOnly && (
            <div className="tkbar">
              {draft?.id && (
                <button
                  className="danger"
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    ask({
                      title: "¿Eliminar el ticket?",
                      description:
                        "Se borrará el ticket de " +
                        draft.shop +
                        " con " +
                        draft.items.length +
                        (draft.items.length === 1
                          ? " producto"
                          : " productos") +
                        (draft.file ? " y su justificante" : "") +
                        ". Esta acción no se puede deshacer.",
                      label: "Eliminar ticket",
                      run: () => void save("delete"),
                    })
                  }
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
      <dialog
        ref={promptDialog}
        className="abPrompt"
        role="alertdialog"
        aria-labelledby="abQuestion"
        aria-describedby="abReason"
        onCancel={(e) => {
          e.preventDefault();
          ask(undefined);
        }}
      >
        {question && (
          <>
            <small>AfterBuy</small>
            <h2 id="abQuestion">{question.title}</h2>
            <p id="abReason">{question.description}</p>
            <div>
              <button type="button" onClick={() => ask(undefined)}>
                Cancelar
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  promptDialog.current?.close();
                  ask(undefined);
                  question.run();
                }}
              >
                {question.label}
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
