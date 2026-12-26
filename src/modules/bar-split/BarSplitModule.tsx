"use client";

import { useWorkspace } from "@/components/WorkspaceProvider";
import { ToolOpening } from "@/components/ToolOpening";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleDollarSign, Copy, GlassWater, History, Pencil, Plus, Receipt, RefreshCw, Trash2, Users, Wallet, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { calculate, emptyBill, euro, parseCents, totalConsumption, type Bill, type BillData, type Consumption, type Drink, type Payment, type Transfer } from "./model";
import "./workspace.css";

const endpoint = "/api/bar-split";
const makeId = () => crypto.randomUUID();
const amount = (cents: number) => (cents / 100).toFixed(2);
const when = (date: string) => new Date(date).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
const errorText = (error: unknown) => error instanceof Error ? error.message : "No se pudo completar la operación.";
type Tab = "people" | "drinks" | "payments" | "balance";
type DialogName = "new" | "rename" | "person" | "consume" | "payment" | "template";
type Editor = { kind: DialogName; id?: string };

function Dialog({ title, children, close, busy }: { title: string; children: ReactNode; close: () => void; busy: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; if (dialog && !dialog.open) dialog.showModal(); return () => { if (dialog?.open) dialog.close(); }; }, []);
  return <dialog ref={ref} className="bs-dialog" aria-label={title} onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header><h2>{title}</h2><button className="bs-icon" aria-label="Cerrar" type="button" onClick={close} disabled={busy}><X size={20}/></button></header>
    {children}
  </dialog>;
}
function RecordActions({ edit, del, label, busy, readOnly }: { edit: () => void; del: () => void; label: string; busy: boolean; readOnly: boolean }) {
  if (readOnly) return null;
  return <span className="bs-actions">
    <button className="bs-icon" aria-label={`Editar ${label}`} onClick={edit} disabled={busy}><Pencil size={15}/></button>
    <button className="bs-icon bs-danger" aria-label={`Eliminar ${label}`} onClick={del} disabled={busy}><Trash2 size={15}/></button>
  </span>;
}
function Empty({ children }: { children: ReactNode }) { return <div className="bs-empty">{children}</div>; }

export function BarSplitModule() {
  const { scopedFetch, readOnly } = useWorkspace();
  const [bills, setBills] = useState<Bill[]>([]), [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(""), [feedback, setFeedback] = useState("");
  const [tab, setTab] = useState<Tab>("drinks"), [editor, setEditor] = useState<Editor | null>(null);
  const [name, setName] = useState(""), [price, setPrice] = useState(""), [quantity, setQuantity] = useState("1");
  const [participants, setParticipants] = useState<string[]>([]), [payer, setPayer] = useState(""), [split, setSplit] = useState<Consumption["split"]>("each");
  const [formError, setFormError] = useState(""), [initialPeople, setInitialPeople] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const lock = useRef(false);
  const active = bills.find(bill => bill.id === selected);
  const totals = active && calculate(active);
  const names = new Map(active?.people.map(p => [p.id, p.name]));
  const personName = (id: string) => names.get(id) ?? "Participante";
  const disabled = busy || readOnly;
  const request = useCallback(async <T,>(method = "GET", data?: object): Promise<T> => {
    const response = await scopedFetch(endpoint, { method, ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(result.error || "No se pudo completar la operación.");
    return result as T;
  }, [scopedFetch]);
  const refresh = useCallback(async () => {
    try {
      const result = await request<{ bills: Bill[] }>();
      setBills(result.bills);
      setSelected(id => result.bills.some(b => b.id === id) ? id : result.bills[0]?.id ?? "");
      setError("");
    } catch (e) { setError(errorText(e)); }
    finally { setLoading(false); }
  }, [request]);
  useEffect(() => { const frame = requestAnimationFrame(() => { void refresh(); }); return () => cancelAnimationFrame(frame); }, [refresh]);

  async function save(data: BillData, newBill = false) {
    if (lock.current || readOnly || (!newBill && !active)) return false;
    lock.current = true; setBusy(true); setError(""); setFormError(""); setFeedback("");
    try {
      const { bill } = await request<{ bill: Bill }>(newBill ? "POST" : "PUT", newBill ? data : { ...data, id: active!.id, revision: active!.revision });
      setBills(previous => [bill, ...previous.filter(b => b.id !== bill.id)]);
      setSelected(bill.id);
      if (newBill) setTab("drinks");
      setEditor(null); setFeedback("Guardado");
      return true;
    } catch (e) {
      const message = errorText(e); setError(message); setFormError(message); return false;
    } finally { lock.current = false; setBusy(false); }
  }
  async function deleteBill() {
    if (!active || disabled || !window.confirm(`¿Eliminar la cuenta «${active.name}» y todas sus consumiciones y pagos?`)) return;
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await request("DELETE", { id: active.id, revision: active.revision }); await refresh(); setHistoryOpen(false); }
    catch (e) { setError(errorText(e)); }
    finally { lock.current = false; setBusy(false); }
  }
  function open(kind: DialogName, item?: Consumption | Payment | Drink | { id: string; name: string }, quick?: Drink) {
    if (disabled) return;
    setFormError(""); setName(""); setPrice(""); setQuantity("1"); setParticipants(active?.people.length === 1 ? [active.people[0].id] : []); setPayer(active?.people[0]?.id ?? ""); setSplit("each"); setInitialPeople("");
    if (kind === "new") setName(`Salida · ${new Date().toLocaleDateString("es-ES", { day: "numeric", month: "short" })}`);
    if (kind === "rename") setName(active?.name ?? "");
    if (item && "name" in item) setName(item.name);
    if (item && "cents" in item) setPrice(amount(item.cents));
    if (item && "people" in item) { setParticipants(item.people); setQuantity(String(item.quantity)); setSplit(item.split); }
    if (item && "person" in item) setPayer(item.person);
    if (quick) { setName(quick.name); setPrice(amount(quick.cents)); }
    setEditor({ kind, id: item?.id });
  }
  const close = () => { if (!busy) setEditor(null); };
  function togglePerson(id: string) { setParticipants(previous => previous.includes(id) ? previous.filter(p => p !== id) : [...previous, id]); }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!editor || busy || readOnly) return;
    const trimmed = name.trim(), cents = parseCents(price), id = editor.id ?? makeId();
    if (editor.kind === "new") {
      const people = [...new Set(initialPeople.split(/[,;\n]/).map(s => s.trim()).filter(Boolean))];
      if (!trimmed || people.length > 50 || people.some(p => p.length > 50)) { setFormError("Revisa el nombre y los participantes (máximo 50)."); return; }
      await save({ ...emptyBill(trimmed), people: people.map(name => ({ id: makeId(), name })) }, true); return;
    }
    if (!active) return;
    if (editor.kind === "rename") { if (trimmed) await save({ ...active, name: trimmed }); return; }
    if (editor.kind === "person") {
      if (!trimmed) return;
      if (active.people.some(p => p.id !== id && p.name.toLowerCase() === trimmed.toLowerCase())) { setFormError("Ya hay un participante con ese nombre."); return; }
      await save({ ...active, people: editor.id ? active.people.map(p => p.id === id ? { id, name: trimmed } : p) : [...active.people, { id, name: trimmed }] }); return;
    }
    if (!cents) { setFormError("Introduce un importe válido mayor que cero."); return; }
    if (editor.kind === "payment") {
      if (!payer) { setFormError("Selecciona quién pagó."); return; }
      const payment = { id, person: payer, cents };
      await save({ ...active, payments: editor.id ? active.payments.map(p => p.id === id ? payment : p) : [...active.payments, payment] }); return;
    }
    if (!trimmed) { setFormError("Introduce el nombre de la consumición."); return; }
    if (editor.kind === "template") {
      const drink = { id, name: trimmed, cents };
      await save({ ...active, drinks: editor.id ? active.drinks.map(d => d.id === id ? drink : d) : [...active.drinks, drink] }); return;
    }
    const units = Number(quantity);
    if (!participants.length || !Number.isInteger(units) || units < 1 || units > 99) { setFormError("Selecciona participantes y una cantidad entre 1 y 99."); return; }
    const item: Consumption = { id, name: trimmed, cents, quantity: units, people: participants, split };
    const existing = active.drinks.find(d => d.name.toLowerCase() === trimmed.toLowerCase());
    const drinks = existing ? active.drinks.map(d => d.id === existing.id ? { ...d, cents } : d) : [...active.drinks, { id: makeId(), name: trimmed, cents }];
    await save({ ...active, drinks, consumptions: editor.id ? active.consumptions.map(c => c.id === id ? item : c) : [...active.consumptions, item] });
  }
  function remove(kind: "people" | "consumptions" | "payments" | "drinks" | "transfers", id: string) {
    if (!active || disabled) return;
    if (kind === "people" && (active.consumptions.some(c => c.people.includes(id)) || active.payments.some(p => p.person === id) || active.transfers.some(t => t.from === id || t.to === id))) {
      setError("Esta persona tiene movimientos. Elimina o corrige sus consumiciones, pagos y transferencias antes de quitarla."); return;
    }
    if (!window.confirm("¿Eliminar este registro? El balance se actualizará.")) return;
    switch (kind) {
      case "people": return void save({ ...active, people: active.people.filter(p => p.id !== id) });
      case "consumptions": return void save({ ...active, consumptions: active.consumptions.filter(c => c.id !== id) });
      case "payments": return void save({ ...active, payments: active.payments.filter(p => p.id !== id) });
      case "drinks": return void save({ ...active, drinks: active.drinks.filter(d => d.id !== id) });
      case "transfers": return void save({ ...active, transfers: active.transfers.filter(t => t.id !== id) });
    }
  }
  function settle(transfer: Omit<Transfer, "id">) {
    if (!active || disabled || !window.confirm(`¿Confirmas que ${personName(transfer.from)} ya ha pagado ${euro(transfer.cents)} a ${personName(transfer.to)}?`)) return;
    void save({ ...active, transfers: [...active.transfers, { ...transfer, id: makeId() }] });
  }
  async function copyBalance() {
    if (!active || !totals) return;
    const lines = [active.name, `Total: ${euro(totals.total)} · pagado al bar: ${euro(totals.paid)}`, ...totals.people.map(p => `${p.name}: consumido ${euro(p.consumed)} · adelantado ${euro(p.paid)}`), ...(totals.remaining ? [`Diferencia con el bar: ${euro(totals.remaining)}`] : totals.suggestions.length ? ["Pagos pendientes:", ...totals.suggestions.map(t => `${personName(t.from)} → ${personName(t.to)}: ${euro(t.cents)}`)] : ["Sin pagos pendientes."])];
    try { await navigator.clipboard.writeText(lines.join("\n")); setFeedback("Resumen copiado"); } catch { setError("No se pudo copiar el resumen."); }
  }
  if (loading) return <ToolOpening />;
  const dialogTitle = editor ? { new: "Nueva cuenta", rename: "Editar cuenta", person: editor.id ? "Editar participante" : "Añadir participante", consume: editor.id ? "Editar consumición" : "Añadir consumición", payment: editor.id ? "Editar pago" : "Registrar pago al bar", template: editor.id ? "Editar bebida" : "Añadir bebida a la carta" }[editor.kind] : "";
  const draftCents = parseCents(price) ?? 0;
  const draftTotal = draftCents * (Number(quantity) || 0) * (split === "each" ? participants.length : 1);

  return <div className="barsplit">
    <div className="bs-toolbar">
      <button className="bs-account" onClick={() => setHistoryOpen(v => !v)} aria-expanded={historyOpen} disabled={busy}>
        <span className="bs-account-icon"><Receipt size={22}/></span><span className="bs-account-copy"><small>Cuenta actual</small><strong>{active?.name ?? "Mis cuentas"}</strong></span><ChevronDown size={18}/>
      </button>
      <button className="bs-primary" onClick={() => open("new")} disabled={disabled}><Plus size={19}/> Nueva</button>
    </div>
    {historyOpen && <section className="bs-history" aria-label="Historial de cuentas"><div className="bs-section-title"><h2><History size={17}/> Mis cuentas</h2><button className="bs-icon" aria-label="Cerrar historial" onClick={() => setHistoryOpen(false)}><X size={17}/></button></div>
      <div className="bs-history-list">{bills.length ? bills.map(b => { const info = calculate(b); return <button key={b.id} className="bs-history-row" aria-pressed={selected === b.id} onClick={() => { setSelected(b.id); setHistoryOpen(false); setTab("drinks"); setError(""); }}><span><strong>{b.name}</strong><small>{when(b.createdAt)} · {b.people.length} personas</small></span><span><strong>{euro(info.total)}</strong><small>{info.settled ? "Liquidada" : "Abierta"}</small></span></button>; }) : <Empty>No hay cuentas guardadas.</Empty>}</div>
      {active && !readOnly && <div className="bs-history-actions"><button className="bs-secondary" disabled={busy} onClick={() => { setHistoryOpen(false); open("rename"); }}><Pencil size={15}/> Renombrar</button><button className="bs-secondary bs-danger" disabled={busy} onClick={() => void deleteBill()}><Trash2 size={15}/> Eliminar cuenta</button></div>}
    </section>}
    {error && <div className="bs-alert" role="alert"><span>{error}</span><button className="bs-icon" aria-label="Actualizar datos" onClick={() => void refresh()} disabled={busy}><RefreshCw size={17}/></button><button className="bs-icon" aria-label="Cerrar aviso" onClick={() => setError("")}><X size={17}/></button></div>}
    {!active || !totals ? <section className="bs-welcome"><div className="bs-welcome-icon"><GlassWater size={42}/></div><h1>No hay cuentas</h1><p>Crea una cuenta para repartir consumiciones y adelantos entre todos.</p><button className="bs-primary" disabled={disabled} onClick={() => open("new")}><Plus size={20}/> Crear primera cuenta</button></section> : <>
      <div className="bs-metrics">
        <div className="bs-metric bs-total"><span><Receipt size={16}/> Total consumido</span><strong>{euro(totals.total)}</strong></div>
        <div className="bs-metric"><span><Wallet size={16}/> Pagado al bar</span><strong>{euro(totals.paid)}</strong></div>
        <div className={`bs-metric ${totals.remaining === 0 && totals.total > 0 ? "bs-good" : totals.remaining ? "bs-warn" : ""}`}><span><CircleDollarSign size={16}/> {totals.remaining < 0 ? "De más" : "Pendiente bar"}</span><strong>{euro(Math.abs(totals.remaining))}</strong></div>
      </div>
      <div className="bs-tabs" aria-label="Secciones de la cuenta">
        {([{ id: "drinks", title: "Consumos", Icon: GlassWater }, { id: "people", title: "Grupo", Icon: Users }, { id: "payments", title: "Pagos", Icon: Wallet }, { id: "balance", title: "Balance", Icon: CircleDollarSign }] as const).map(({ id, title, Icon }) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={18}/>{title}</button>)}
      </div>
      <div className="bs-content">
        {tab === "drinks" && <div className="bs-columns">
          <section className="bs-panel"><div className="bs-section-title"><h2>Registrar</h2><button className="bs-primary" disabled={disabled || !active.people.length} onClick={() => open("consume")}><Plus size={17}/> Consumo</button></div>
            {!active.people.length ? <Empty><Users size={26}/><strong>Añade a quienes estáis en la mesa</strong><button className="bs-secondary" disabled={disabled} onClick={() => open("person")}><Plus size={17}/> Persona</button></Empty> : <><div className="bs-subtitle">Carta rápida <button className="bs-text-button" disabled={disabled} onClick={() => open("template")}><Plus size={14}/> Bebida</button></div><div className="bs-drink-grid">
              {active.drinks.map(d => <div className="bs-drink-card" key={d.id}><button className="bs-drink-main" disabled={disabled} onClick={() => open("consume", undefined, d)}><GlassWater size={22}/><strong>{d.name}</strong><b>{euro(d.cents)}</b></button>{!readOnly && <div className="bs-drink-tools"><button className="bs-icon" aria-label={`Editar bebida ${d.name}`} disabled={busy} onClick={() => open("template", d)}><Pencil size={13}/></button><button className="bs-icon bs-danger" aria-label={`Eliminar bebida ${d.name}`} disabled={busy} onClick={() => remove("drinks", d.id)}><Trash2 size={13}/></button></div>}</div>)}
              {!active.drinks.length && <Empty>Las bebidas que registres aparecerán aquí para repetirlas con un toque.</Empty>}
            </div></>}
          </section>
          <section className="bs-panel bs-list-panel"><div className="bs-section-title"><h2>Consumos <span className="bs-count">{active.consumptions.length}</span></h2></div><div className="bs-list">
            {[...active.consumptions].reverse().map(c => <div className="bs-record" key={c.id}><span className="bs-record-icon"><GlassWater size={19}/></span><div className="bs-record-copy"><strong>{c.name} <span>×{c.quantity}</span></strong><small>{c.people.map(personName).join(", ")} · {c.split === "shared" ? "Compartido" : "Por persona"}</small></div><b>{euro(totalConsumption(c))}</b><RecordActions edit={() => open("consume", c)} del={() => remove("consumptions", c.id)} label={c.name} busy={busy} readOnly={readOnly}/></div>)}
            {!active.consumptions.length && <Empty><GlassWater size={25}/> Todavía no hay consumiciones.</Empty>}
          </div></section>
        </div>}
        {tab === "people" && <section className="bs-panel bs-list-panel"><div className="bs-section-title"><h2>Participantes <span className="bs-count">{active.people.length}</span></h2><button className="bs-primary" disabled={disabled} onClick={() => open("person")}><Plus size={17}/> Persona</button></div><div className="bs-list">
          {totals.people.map(p => <div className="bs-record" key={p.id}><span className="bs-avatar">{p.name.slice(0, 2).toUpperCase()}</span><div className="bs-record-copy"><strong>{p.name}</strong><small>Adelantado: {euro(p.paid)}</small></div><div className="bs-record-amount"><b>{euro(p.consumed)}</b><small>Consumido</small></div><RecordActions edit={() => open("person", p)} del={() => remove("people", p.id)} label={p.name} busy={busy} readOnly={readOnly}/></div>)}
          {!active.people.length && <Empty><Users size={26}/> Añade a las personas que participan en la cuenta.</Empty>}
        </div></section>}
        {tab === "payments" && <section className="bs-panel bs-list-panel"><div className="bs-section-title"><h2>Pagos al bar <span className="bs-count">{active.payments.length}</span></h2><button className="bs-primary" disabled={disabled || !active.people.length} onClick={() => open("payment")}><Plus size={17}/> Pago</button></div><div className="bs-info">Registra solo lo que cada persona ha pagado al camarero, no los Bizums entre amigos.</div><div className="bs-list">
          {[...active.payments].reverse().map(p => <div className="bs-record" key={p.id}><span className="bs-record-icon"><Wallet size={19}/></span><div className="bs-record-copy"><strong>{personName(p.person)}</strong><small>Adelanto al bar</small></div><b>{euro(p.cents)}</b><RecordActions edit={() => open("payment", p)} del={() => remove("payments", p.id)} label="pago" busy={busy} readOnly={readOnly}/></div>)}
          {!active.payments.length && <Empty><Wallet size={26}/> Aún no se ha registrado ningún pago.</Empty>}
        </div></section>}
        {tab === "balance" && <div className="bs-columns bs-balance-columns">
          <section className="bs-panel bs-list-panel"><div className="bs-section-title"><h2>Balance del grupo</h2><button className="bs-secondary" onClick={() => void copyBalance()}><Copy size={16}/> Copiar</button></div><div className="bs-list">
            {totals.people.map(p => <div className="bs-record" key={p.id}><span className="bs-avatar">{p.name.slice(0, 2).toUpperCase()}</span><div className="bs-record-copy"><strong>{p.name}</strong><small>{euro(p.consumed)} consumidos · {euro(p.paid)} pagados</small></div><div className={`bs-record-amount ${p.balance > 0 ? "bs-credit" : p.balance < 0 ? "bs-debt" : "bs-neutral"}`}><b>{p.balance > 0 ? <ArrowDownLeft size={14}/> : p.balance < 0 ? <ArrowUpRight size={14}/> : <Check size={14}/>} {euro(Math.abs(p.balance))}</b><small>{p.balance > 0 ? "A favor" : p.balance < 0 ? "Pendiente" : "Al día"}</small></div></div>)}
            {!totals.people.length && <Empty>No hay participantes.</Empty>}
          </div></section>
          <section className="bs-panel bs-list-panel"><div className="bs-section-title"><h2>Liquidación</h2></div>
            {totals.remaining !== 0 ? <div className="bs-info bs-warning">{totals.remaining > 0 ? `Faltan ${euro(totals.remaining)} por pagar al bar.` : `Se han registrado ${euro(-totals.remaining)} de más. Corrige el pago o añade el concepto que falta.`} <button className="bs-text-button" onClick={() => setTab("payments")}>Ver pagos <ArrowRight size={15}/></button></div> : totals.suggestions.length ? <div className="bs-list">{totals.suggestions.map(t => <div key={t.from + t.to} className="bs-transfer"><div><strong>{personName(t.from)} <ArrowRight size={15}/> {personName(t.to)}</strong><small>Transferencia pendiente</small></div><b>{euro(t.cents)}</b><button className="bs-secondary" disabled={disabled} onClick={() => settle(t)}><Check size={16}/> Pagado</button></div>)}</div> : <Empty><Check size={28}/><strong>{totals.settled ? "¡Cuenta liquidada!" : "Sin pagos pendientes"}</strong></Empty>}
            {!!active.transfers.length && <><div className="bs-subtitle">Transferencias registradas</div><div className="bs-list">{[...active.transfers].reverse().map(t => <div key={t.id} className="bs-transfer"><div><strong>{personName(t.from)} <ArrowRight size={15}/> {personName(t.to)}</strong><small>Confirmada</small></div><b>{euro(t.cents)}</b>{!readOnly && <button className="bs-icon bs-danger" disabled={busy} aria-label="Anular transferencia" onClick={() => remove("transfers", t.id)}><Trash2 size={16}/></button>}</div>)}</div></>}
          </section>
        </div>}
      </div>
      <div className="bs-status" role="status">{busy ? "Guardando…" : feedback || (totals.settled ? "Cuenta liquidada" : "")}</div>
    </>}
    {editor && <Dialog title={dialogTitle} close={close} busy={busy}><form className="bs-form" onSubmit={submit}>
      {editor.kind !== "payment" && <label>{editor.kind === "person" ? "Nombre de la persona" : editor.kind === "new" || editor.kind === "rename" ? "Nombre de la cuenta" : "Bebida o concepto"}<input required maxLength={editor.kind === "new" || editor.kind === "rename" ? 80 : 50} value={name} onChange={e => setName(e.target.value)} placeholder={editor.kind === "consume" ? "Ej. Caña, agua o tapa" : ""}/></label>}
      {editor.kind === "new" && <label>Participantes (opcional)<textarea rows={2} placeholder="Daniel, Ana, Pablo…" value={initialPeople} onChange={e => setInitialPeople(e.target.value)}/><small>Sepáralos por comas. También puedes añadirlos después.</small></label>}
      {["consume", "template", "payment"].includes(editor.kind) && <label>{editor.kind === "payment" ? "Importe pagado (€)" : "Precio unitario (€)"}<input required inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="0,00"/></label>}
      {editor.kind === "consume" && <>
        <label>Cantidad{split === "each" ? " por persona" : " total"}<div className="bs-stepper"><button type="button" onClick={() => setQuantity(String(Math.max(1, (Number(quantity) || 1) - 1)))} aria-label="Reducir cantidad">−</button><input required inputMode="numeric" type="number" min={1} max={99} value={quantity} onChange={e => setQuantity(e.target.value)}/><button type="button" onClick={() => setQuantity(String(Math.min(99, (Number(quantity) || 0) + 1)))} aria-label="Aumentar cantidad">+</button></div></label>
        <fieldset><legend>Forma de reparto</legend><div className="bs-segments"><button type="button" aria-pressed={split === "each"} onClick={() => setSplit("each")}>Cada persona</button><button type="button" aria-pressed={split === "shared"} onClick={() => setSplit("shared")}>Compartido</button></div><small>{split === "each" ? "Cada seleccionado consume la cantidad indicada." : "El precio total se divide entre los seleccionados."}</small></fieldset>
        <fieldset><legend>¿Quién consume?</legend><div className="bs-select-all"><button type="button" className="bs-text-button" onClick={() => setParticipants(active?.people.map(p => p.id) ?? [])}>Todos</button><button type="button" className="bs-text-button" onClick={() => setParticipants([])}>Ninguno</button></div><div className="bs-person-chips">{active?.people.map(p => <button type="button" className="bs-person-chip" key={p.id} aria-pressed={participants.includes(p.id)} onClick={() => togglePerson(p.id)}>{participants.includes(p.id) && <Check size={15}/>} {p.name}</button>)}</div></fieldset>
        <div className="bs-draft-total"><span>Importe de la consumición</span><strong>{euro(draftTotal)}</strong></div>
      </>}
      {editor.kind === "payment" && <label>¿Quién pagó?<select required value={payer} onChange={e => setPayer(e.target.value)}><option value="">Selecciona una persona</option>{active?.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {formError && <p className="bs-form-error" role="alert">{formError}</p>}
      <footer><button type="button" className="bs-secondary" onClick={close} disabled={busy}>Cancelar</button><button type="submit" className="bs-primary" disabled={busy}>{busy ? "Guardando…" : editor.kind === "new" ? "Crear cuenta" : "Guardar"}</button></footer>
    </form></Dialog>}
  </div>;
}
