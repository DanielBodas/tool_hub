"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BarChart3, Bell, BellPlus, Calculator, Check, ChevronRight, FileUp, Minus, Package, Pencil, Plus, RotateCcw, ShoppingBag, Store, Tag, Trash2 } from "lucide-react";
import { dateLabel, emptyInventory, estimate, euros, namedProduct, productName, registerShop, removeOffer, removeProduct, shopOptions, stockStatus, today, total, undoPurchase, unitCost, units, type Inventory, type Offer, type OfferAmounts, type Product } from "./model";

import { BabyDialog } from "./BabyDialog";
import { HistoryImportDialog } from "./HistoryImportDialog";
import { prepareHistory } from "./historyImport";
import { NameRegistry } from "./NameRegistry";
import { rebaseStock, setStock } from "./stockBuffer";
import { PriceCalculator } from "./PriceCalculator";
import { OfferCharts } from "./OfferCharts";
import { InventoryEmpty, ProductIcon } from "./InventoryVisuals";

const endpoint = "/api/baby-inventory";
async function persist(next: Inventory, signal?: AbortSignal): Promise<Inventory> {
  const response = await fetch(endpoint, { signal, method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "No se pudo guardar.");
  return result;
}
const field = "min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50";
const compactForm = "space-y-2 p-3";
const surface = "rounded-2xl border border-border bg-card";
const label = "flex min-w-0 flex-col justify-end gap-1 text-sm font-semibold";

type Editor = { kind: "shops" | "import" } | { kind: "product"; item?: Product } | { kind: "alert"; item: Product } | { kind: "offer"; item?: Offer; productId?: string; amounts?: OfferAmounts } | { kind: "purchase"; item: Offer } | { kind: "remove"; item: Product } | { kind: "undo" | "removeOffer"; item: Offer };
function Field({ title, children }: { title: string; children: ReactNode }) { return <label className={label}><span>{title}</span>{children}</label>; }
const asText = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const asNumber = (data: FormData, key: string) => Number(asText(data, key).replace(",", "."));
const cents = (data: FormData, key: string) => Math.round(asNumber(data, key) * 100);
const number = (name: string, value: number | undefined, min: number, max: number, required = false) =>
  <input className={field} name={name} type="number" inputMode="numeric" min={min} max={max} step="1" defaultValue={value} required={required} />;
const money = (name: string, value?: number, required = false) =>
  <input className={field} name={name} type="text" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="0,00" defaultValue={value === undefined ? undefined : String(value / 100).replace(".", ",")} required={required} />;

export function BabyInventoryModule() {
  const [inventory, setInventory] = useState<Inventory>(emptyInventory);
  const [loading, setLoading] = useState(true);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState<"stock" | "offers" | "charts">("stock");
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const calculatorButton = useRef<HTMLButtonElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [detailOffer, setDetailOffer] = useState<string | null>(null);
  const [quantityEditing, setQuantityEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const [stockPending, setStockPending] = useState(false);
  const [stockOutOfSync, setStockOutOfSync] = useState(false);
  const confirmed = useRef<Inventory>(emptyInventory);
  const visible = useRef<Inventory>(emptyInventory);
  const queued = useRef<Inventory | null>(null);
  const stockRequest = useRef(false);
  const reconciling = useRef(false);
  const [stockRecovering, setStockRecovering] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const returnTarget = useRef<{ y: number; tab: typeof tab; key: string | null } | null>(null);
  const stockButtons = useRef(new Map<string, HTMLButtonElement>());


  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal, cache: "no-store" }).then(async r => {
      if (!r.ok) throw Error();
      const data: Inventory = await r.json();
      confirmed.current = visible.current = data;
      setStockOutOfSync(false);
      setInventory(data);
    }).catch(() => { if (!controller.signal.aborted) setLoadFailed(true); }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [loadVersion]);
  useEffect(() => {
    if (!stockPending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [stockPending]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function returnToList(nextTab = tab) {
    const target = returnTarget.current;
    returnTarget.current = null;
    requestAnimationFrame(() => {
      const sameTab = target?.tab === nextTab;
      window.scrollTo({ top: sameTab ? target.y : 0, behavior: "instant" });
      if (sameTab && target.key) {
        const button = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-return-focus]"))
          .find(node => node.dataset.returnFocus === target.key);
        (button ?? document.querySelector<HTMLButtonElement>(nextTab === "offers" ? '[data-return-focus="new-offer"]' : '[data-return-focus="new-product"]'))?.focus({ preventScroll: true });
      }
    });
  }

  function open(next: Editor, rowKey?: string) {
    if (stockRequest.current || queued.current || stockOutOfSync) return;
    if (!editor) returnTarget.current = {
      y: window.scrollY, tab, key: rowKey ?? (document.activeElement instanceof HTMLElement ? document.activeElement.dataset.returnFocus ?? null : null),
    };
    setQuantityEditing(null); setError(""); setNotice(""); setEditor(next);
  }
  function closeEditor() {
    if (lock.current) return;
    setEditor(null); setError(""); returnToList();
  }
  async function save(next: Inventory, message: string, nextTab?: "stock" | "offers") {
    if (lock.current || stockRequest.current || queued.current || stockOutOfSync) return;
    lock.current = true; setSaving(true); setError(""); setNotice("");
    try {
      const result = await persist(next);
      confirmed.current = visible.current = result;
      setInventory(result); setNotice(message); setEditor(null);
      if (nextTab) setTab(nextTab);
      if (editor) returnToList(nextTab ?? tab);
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "No se pudo conectar. Inténtalo otra vez.");
    } finally { lock.current = false; setSaving(false); }
  }
  async function flushStock() {
    timer.current = null;
    if (stockRequest.current || !queued.current) return;
    stockRequest.current = true;
    try {
      while (queued.current) {
        const batch = queued.current;
        queued.current = null;
        const saved = await persist({ ...batch, revision: confirmed.current.revision }, AbortSignal.timeout(10000));
        confirmed.current = saved;
        visible.current = rebaseStock(saved, queued.current);
        setInventory(visible.current);
      }
    } catch {
      queued.current = null;
      reconciling.current = true;
      setStockRecovering(true);
      // Do not retry a write with an unknown outcome or overwrite another device.
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw Error();
        confirmed.current = await response.json();
        setError("Se ha actualizado el stock desde el servidor. Revisa las cantidades antes de repetir los cambios.");
      } catch {
        setStockOutOfSync(true);
        setError("No se pudo confirmar el stock. Recarga los datos antes de cambiarlo de nuevo.");
      }
      visible.current = confirmed.current;
      setInventory(visible.current);
    } finally {
      stockRequest.current = false;
      reconciling.current = false;
      setStockRecovering(false);
      setStockPending(false);
    }
  }

  function closeQuantity(productId: string) {
    setQuantityEditing(null);
    requestAnimationFrame(() => stockButtons.current.get(productId)?.focus({ preventScroll: true }));
  }

  function changeStock(productId: string, value: number, relative = false) {
    if (lock.current || reconciling.current || stockOutOfSync) return false;
    const latest = visible.current.products.find(p => p.id === productId);
    if (!latest) return false;
    const next = setStock(visible.current, productId, relative ? latest.stock + value : value);
    if (!next) return false;
    if (next === visible.current) return true;
    visible.current = next;
    queued.current = next;
    setInventory(next);
    setError("");
    setStockPending(true);
    if (!stockRequest.current && timer.current === null) timer.current = setTimeout(() => { void flushStock(); }, 120);
    return true;
  }

  const activeProducts = inventory.products.filter(p => !p.archived);
  const productById = new Map(inventory.products.map(p => [p.id, p]));
  const shops = shopOptions(inventory);
  const selectedOffer = inventory.offers.find(offer => offer.id === detailOffer);
  const quantityProduct = activeProducts.find(product => product.id === quantityEditing);
  const writesBlocked = saving || stockPending || stockOutOfSync;
  const closeOffer = (offerId: string) => {
    setDetailOffer(null);
    requestAnimationFrame(() => document.getElementById(`baby-offer-${offerId}`)?.focus({ preventScroll: true }));
  };
  const actOnOffer = (next: Editor, offerId: string) => {
    setDetailOffer(null);
    open(next, `offer-${offerId}`);
  };
  const offers = inventory.offers.slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
  const newOffer = () => open({ kind: "offer" });
  const closeCalculator = () => {
    setCalculatorOpen(false);
    requestAnimationFrame(() => calculatorButton.current?.focus({ preventScroll: true }));
  };

  return <section className="mx-auto w-full min-w-0 max-w-2xl space-y-2 pb-6 sm:space-y-3" aria-busy={saving || loading}>
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pt-2">
        <nav className="grid grid-cols-3 gap-0.5 rounded-xl border border-border bg-muted/50 p-0.5" aria-label="Compras de bebé">
          {([["stock", Package, "Inventario"], ["offers", Tag, "Ofertas"], ["charts", BarChart3, "Gráficas"]] as const).map(([id, Icon, text]) =>
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setDetailOffer(null); setQuantityEditing(null); if (!stockOutOfSync) setError(""); setNotice(""); }}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] leading-tight font-bold sm:flex-row sm:gap-2 sm:text-sm ${tab === id ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}>
              <Icon size={15} className="shrink-0" aria-hidden="true" />{text}
            </button>)}
        </nav>
        <button ref={calculatorButton} data-return-focus="calculator" className={`${secondary} w-11 border-primary/25 bg-primary/5 px-2 text-primary min-[360px]:w-auto`} type="button" onClick={() => setCalculatorOpen(true)} aria-haspopup="dialog" aria-label="Calculadora de precio unitario">
          <Calculator size={18} aria-hidden="true" /><span className="hidden min-[360px]:inline">Calcular</span>
        </button>
      </div>
      {calculatorOpen && <PriceCalculator products={activeProducts} offers={inventory.offers} canRecord={!loading && !loadFailed && !writesBlocked} onClose={closeCalculator} onRecord={(amounts, productId) => {
        setCalculatorOpen(false);
        open({ kind: "offer", amounts, productId }, "calculator");
      }} />}
    </>
    {error && !editor && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
      {error}
      {stockOutOfSync && <button type="button" className={`${secondary} mt-2`} onClick={() => { setError(""); setLoading(true); setLoadVersion(v => v + 1); }}>Recargar stock</button>}
    </div>}
    {quantityProduct && <QuantityDialog product={quantityProduct} onClose={() => closeQuantity(quantityProduct.id)}
      onSave={value => { if (changeStock(quantityProduct.id, value)) closeQuantity(quantityProduct.id); }} />}
    {selectedOffer && <OfferDetail offer={selectedOffer} product={productById.get(selectedOffer.productId)!} offers={inventory.offers} disabled={writesBlocked}
      onClose={() => closeOffer(selectedOffer.id)}
      onEdit={() => actOnOffer({ kind: "offer", item: selectedOffer }, selectedOffer.id)}
      onRemove={() => actOnOffer({ kind: "removeOffer", item: selectedOffer }, selectedOffer.id)}
      onPurchase={() => actOnOffer({ kind: selectedOffer.bought ? "undo" : "purchase", item: selectedOffer }, selectedOffer.id)} />}
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-40 flex justify-center px-3">
      {notice && <p className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium shadow-md"><Check size={16} className="shrink-0 text-primary" aria-hidden="true" />{notice}</p>}
    </div>
    {editor?.kind === "product" && <NameRegistry key={editor.item?.id ?? "new-product"} kind="product" initial={editor.item?.name}
      names={activeProducts.map(productName)} saving={saving} error={error} onClose={closeEditor}
      onRemove={editor.item ? () => open({ kind: "remove", item: editor.item! }) : undefined}
      onSave={name => {
        const result = namedProduct(inventory.products, name, editor.item?.id ?? crypto.randomUUID(), editor.item);
        if (!result.product) { setError(result.error); return; }
        const product = result.product;
        const products = editor.item ? inventory.products.map(p => p.id === product.id ? product : p) : [...inventory.products, product];
        void save({ ...inventory, products }, "Producto guardado.", "stock");
      }} />}
    {editor?.kind === "import" && <HistoryImportDialog saving={saving} error={error} onClose={closeEditor} onImport={rows => {
      const prepared = prepareHistory(inventory, rows, () => crypto.randomUUID());
      if (!prepared.added) {
        setError(prepared.rejected.length ? "No se pudieron añadir más ofertas o productos." : "Estas ofertas ya están en el historial."); return;
      }
      const skipped = prepared.duplicates + prepared.rejected.length;
      void save(prepared.inventory, `${prepared.added} ${prepared.added === 1 ? "oferta importada" : "ofertas importadas"}.${skipped ? ` ${skipped} sin añadir.` : ""}`, "offers");
    }} />}
    {editor?.kind === "shops" && <NameRegistry kind="shop" names={shops} saving={saving} error={error} onClose={closeEditor} onSave={name => {
      const registered = registerShop(inventory.shops ?? [], name);
      if (!registered) { setError("Usa un nombre válido. Puedes guardar hasta 250 tiendas."); return; }
      if (registered.shops === inventory.shops) { setError("Esa tienda ya está guardada."); return; }
      void save({ ...inventory, shops: registered.shops }, "Tienda guardada.", "offers");
    }} />}
    {editor?.kind === "alert" && <StockAlertDialog product={editor.item} saving={saving} error={error} onClose={closeEditor} onSave={minimum => {
      if (!Number.isInteger(minimum) || minimum < 0 || minimum > 1000000) { setError("Revisa el mínimo de unidades."); return; }
      const products = inventory.products.map(p => p.id === editor.item.id ? { ...p, minimum } : p);
      void save({ ...inventory, products }, minimum ? "Aviso guardado." : "Aviso de mínimo quitado.", "stock");
    }} />}
    {editor?.kind === "offer" && <OfferForm item={editor.item} amounts={editor.amounts} productId={editor.productId}
      products={inventory.products.filter(p => !p.archived || p.id === editor.item?.productId)} shops={shops} saving={saving} error={error} onClose={closeEditor}
      onSave={(offer, newShop, newName) => {
        const registered = newShop ? registerShop(inventory.shops ?? [], offer.shop) : null;
        if (newShop && !registered) { setError("Usa un nombre válido. Puedes guardar hasta 250 tiendas."); return; }
        const entry = newName !== undefined ? namedProduct(inventory.products, newName, crypto.randomUUID()) : null;
        if (entry && !entry.product) { setError(entry.error); return; }
        const product = entry?.product;
        const nextOffer = { ...offer, shop: registered?.name ?? offer.shop, productId: product?.id ?? offer.productId };
        const offers = editor.item ? inventory.offers.map(o => o.id === offer.id ? nextOffer : o) : [...inventory.offers, nextOffer];
        const products = product ? [...inventory.products, product] : inventory.products;
        void save({ ...inventory, products, offers, ...(registered ? { shops: registered.shops } : {}) }, "Oferta guardada.", "offers");
      }} />}
    {editor?.kind === "removeOffer" && <DeleteDialog kind="oferta" title={productName(productById.get(editor.item.productId)!)}
      metadata={`${editor.item.shop} · ${dateLabel(editor.item.date)}`} saving={saving} error={error} onClose={closeEditor}
      onConfirm={() => {
        const next = removeOffer(inventory, editor.item.id);
        if (!next) { setError("Esa oferta ya no está guardada."); return; }
        void save(next, "Oferta eliminada.", "offers");
      }}>
      Se quitará del historial y de las gráficas. {editor.item.bought && "Tu stock no cambia."}
    </DeleteDialog>}
    {editor?.kind === "remove" && <DeleteDialog kind="producto" title={productName(editor.item)} saving={saving} error={error} onClose={closeEditor}
      onConfirm={() => {
        const next = removeProduct(inventory, editor.item.id);
        if (!next) { setError("Ese producto ya no está en el inventario."); return; }
        void save(next, "Producto eliminado del inventario.", "stock");
      }}>
      Se quitará del inventario. Sus ofertas seguirán en el historial.
    </DeleteDialog>}
    {editor?.kind === "undo" && <BabyDialog title="Deshacer compra" closeLabel="Volver sin guardar" onClose={closeEditor} closeDisabled={saving}>
      <EditorError error={error} />
      <UndoPurchaseForm product={productById.get(editor.item.productId)!} offer={editor.item} saving={saving} onConfirm={count => {
        const next = undoPurchase(inventory, editor.item.id, count);
        if (!next) { setError("Revisa cuántas unidades debes quitar del inventario."); return; }
        void save(next, "Compra deshecha. La oferta sigue guardada.", "offers");
      }} />
    </BabyDialog>}
    {editor?.kind === "purchase" && <BabyDialog title="Registrar compra" subtitle={`${productName(productById.get(editor.item.productId)!)} · ${editor.item.shop}`}
      closeLabel="Volver sin guardar" onClose={closeEditor} closeDisabled={saving}>
      <EditorError error={error} />
      <form className="space-y-2" onSubmit={event => {
        event.preventDefault();
        const count = asNumber(new FormData(event.currentTarget), "purchased");
        const item = editor.item;
        const product = productById.get(item.productId);
        if (!product || product.archived || item.bought || !Number.isInteger(count) || count < 1 || count + product.stock > 1000000) {
          setError("Comprueba las unidades recibidas."); return;
        }
        void save({ ...inventory, products: inventory.products.map(p => p.id === product.id ? { ...p, stock: p.stock + count } : p),
          offers: inventory.offers.map(o => o.id === item.id ? { ...o, bought: true, boughtUnits: count } : o) }, "Compra sumada al inventario.", "offers");
      }}>
        <Field title="Unidades recibidas">{number("purchased", units(editor.item), 1, 1000000, true)}</Field>
        <button className={`${primary} w-full`} disabled={saving}>{saving ? "Guardando…" : "Registrar y sumar"}</button>
      </form>
    </BabyDialog>}
    {loading ? <p role="status" className="p-3 text-sm text-muted-foreground">Cargando tus datos…</p> : loadFailed ? <div className={`${surface} ${compactForm}`}>
      <p role="alert">No se pudo cargar el inventario.</p><button className={secondary} onClick={() => { setLoading(true); setLoadFailed(false); setLoadVersion(v => v + 1); }}>Reintentar</button>
    </div> : tab === "stock" ? <>
      {activeProducts.length > 0 ? <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Lo que tienes<span className="sr-only" aria-live="polite">{stockPending ? " · Guardando stock" : ""}</span></h2>
        <button className={primary} disabled={writesBlocked} data-return-focus="new-product" onClick={() => open({ kind: "product" })}><Plus size={16} aria-hidden="true" />Añadir producto</button>
      </div> : <InventoryEmpty mode="stock" action={<button className={primary} disabled={writesBlocked} data-return-focus="new-product" onClick={() => open({ kind: "product" })}><Plus size={16} aria-hidden="true" />Añadir producto</button>} />}
      {activeProducts.length > 0 && <div className={`${surface} divide-y divide-border`}>
        {activeProducts.map(product => <StockRow key={product.id} product={product} blocked={saving || stockRecovering || stockOutOfSync} editBlocked={writesBlocked}
          quantityRef={node => { if (node) stockButtons.current.set(product.id, node); else stockButtons.current.delete(product.id); }}
          onAdjust={value => changeStock(product.id, value, true)}
          onQuantity={() => setQuantityEditing(product.id)}
          onEdit={() => open({ kind: "product", item: product })}
          onAlert={() => open({ kind: "alert", item: product })} />)}
      </div>}
    </> : tab === "charts" ? <OfferCharts offers={inventory.offers} products={inventory.products} onNewOffer={newOffer} busy={writesBlocked} /> : <>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={secondary} disabled={writesBlocked} data-return-focus="shops" onClick={() => open({ kind: "shops" })}><Store size={16} aria-hidden="true" />Tiendas</button>
        <button type="button" className={primary} disabled={writesBlocked} data-return-focus="new-offer" onClick={newOffer}><Plus size={16} aria-hidden="true" />Nueva oferta</button>
      </div>
      {offers.length === 0 && <div className={`${surface} flex items-center gap-3 p-3`}>
        <Tag size={20} className="shrink-0 text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground"><strong className="block text-foreground">Aún no hay ofertas</strong>Guarda un precio para compararlo la próxima vez.</p>
      </div>}
      {offers.length > 0 && <div className={`${surface} divide-y divide-border`} aria-label="Historial de ofertas">
        {offers.map(offer => <OfferRow key={offer.id} offer={offer} product={productById.get(offer.productId)!} onOpen={() => setDetailOffer(offer.id)} />)}
      </div>}
      <button type="button" className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50"
        data-return-focus="import-offers" disabled={writesBlocked} aria-haspopup="dialog" onClick={() => open({ kind: "import" })}><FileUp size={15} aria-hidden="true" />Importar historial</button>
    </>}
  </section>;
}

function StockRow({ product, blocked, editBlocked, quantityRef, onAdjust, onQuantity, onEdit, onAlert }: {
  product: Product; blocked: boolean; editBlocked: boolean; quantityRef: (node: HTMLButtonElement | null) => void;
  onAdjust: (change: number) => void; onQuantity: () => void; onEdit: () => void; onAlert: () => void;
}) {
  const name = productName(product);
  const status = stockStatus(product);
  const step = "grid size-11 shrink-0 place-items-center text-primary active:bg-primary/10 disabled:opacity-35";
  const AlertIcon = product.minimum ? Bell : BellPlus;
  const alertLabel = product.minimum ? "Modificar aviso de stock" : "Añadir aviso de stock";
  return <article className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-1.5 px-2 py-2 sm:gap-x-3 sm:px-3">
    <div className="relative flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg sm:gap-2">
      <span className="hidden shrink-0 min-[360px]:inline-flex"><ProductIcon product={product} /></span>
      <div className="min-w-0">
        <h3 className="truncate text-sm font-bold leading-tight" title={name}>{name}</h3>
        {status && <span className="mt-1 block truncate text-[11px] font-semibold leading-tight text-amber-800 dark:text-amber-300">{status}</span>}
      </div>
      <button type="button" className="absolute inset-0 rounded-lg hover:bg-muted/30" disabled={editBlocked}
        data-return-focus={`stock-edit-${product.id}`} aria-haspopup="dialog" aria-label={`Editar producto: ${name}`} onClick={onEdit} />
    </div>
    <div className="flex items-center overflow-hidden rounded-xl border border-border bg-muted/35" role="group" aria-label={`Unidades en casa: ${name}`}>
      <button type="button" className={step} disabled={blocked || !product.stock} onClick={() => onAdjust(-1)} aria-label={`Restar una unidad: ${name}`}><Minus size={16} aria-hidden="true" /></button>
      <button type="button" className="grid min-h-11 w-[3.1rem] shrink-0 place-items-center border-x border-border bg-card px-1 text-base font-black tabular-nums text-foreground active:bg-primary/10" disabled={blocked}
        ref={quantityRef} onClick={onQuantity} aria-haspopup="dialog" aria-label={`Cambiar cantidad: ${name}`}><span className={product.stock >= 100000 ? "text-xs" : ""}>{product.stock}</span></button>
      <button type="button" className={step} disabled={blocked || product.stock >= 1000000} onClick={() => onAdjust(1)} aria-label={`Sumar una unidad: ${name}`}><Plus size={16} aria-hidden="true" /></button>
    </div>
    <button type="button" className={`grid size-11 shrink-0 place-items-center rounded-xl text-amber-700 hover:bg-amber-500/15 disabled:opacity-40 dark:text-amber-300 ${product.minimum ? "bg-amber-500/12" : ""}`}
      disabled={editBlocked} data-return-focus={`stock-alert-${product.id}`} aria-haspopup="dialog" title={alertLabel} aria-label={`${alertLabel}: ${name}`} onClick={onAlert}>
      <AlertIcon size={18} aria-hidden="true" />
    </button>
  </article>;
}

function QuantityDialog({ product, onClose, onSave }: { product: Product; onClose: () => void; onSave: (value: number) => void }) {
  return <BabyDialog title="Cambiar cantidad" subtitle={productName(product)} icon={<ProductIcon product={product} />} closeLabel="Cancelar cantidad" onClose={onClose}>
    <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      onSave(asNumber(new FormData(event.currentTarget), "stock"));
    }}>
      <Field title="Cantidad actual">{number("stock", product.stock, 0, 1000000, true)}</Field>
      <button className={`${primary} w-full`}>Guardar cantidad</button>
    </form>
  </BabyDialog>;
}

function UndoPurchaseForm({ product, offer, saving, onConfirm }: { product: Product; offer: Offer; saving: boolean; onConfirm: (count: number) => void }) {
  const recorded = offer.boughtUnits;
  const fullUndo = recorded !== undefined && recorded <= product.stock;
  return <form className="space-y-2" onSubmit={event => {
    event.preventDefault();
    const raw = asText(new FormData(event.currentTarget), "withdraw");
    onConfirm(fullUndo ? recorded : raw ? Number(raw) : NaN);
  }}>
    <p className="font-bold">{productName(product)}</p>
    {fullUndo ? <p className="text-sm text-muted-foreground">Se quitarán <strong>{recorded} unidades</strong> del inventario. La oferta seguirá guardada.</p> : <>
      <p className="text-sm text-muted-foreground">{recorded === undefined ? "No se guardó la cantidad de esta compra." : `Se anotaron ${recorded} unidades, pero ahora quedan ${product.stock}.`} Indica cuántas quieres quitar. Usa 0 para solo desmarcar la compra.</p>
      <Field title="Unidades a quitar">{number("withdraw", undefined, 0, Math.min(recorded ?? product.stock, product.stock), true)}</Field>
    </>}
    <button className={primary} disabled={saving}>Confirmar</button>
  </form>;
}

function EditorError({ error }: { error: string }) {
  return error ? <p role="alert" className="rounded-lg bg-destructive/5 px-2 py-1 text-sm font-medium text-destructive">{error}</p> : null;
}

function StockAlertDialog({ product, saving, error, onClose, onSave }: {
  product: Product; saving: boolean; error: string; onClose: () => void; onSave: (count: number) => void;
}) {
  const id = useId();
  return <BabyDialog title="Aviso de stock" subtitle={productName(product)} closeLabel="Cerrar aviso" onClose={onClose} closeDisabled={saving}
    icon={<span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300"><Bell size={18} aria-hidden="true" /></span>}
    footer={<div className="flex gap-2">
      {product.minimum > 0 && <button type="button" className={secondary} disabled={saving} onClick={() => onSave(0)}>Quitar aviso</button>}
      <button type="submit" form={id} className={`${primary} flex-1`} disabled={saving}>{saving ? "Guardando…" : "Guardar aviso"}</button>
    </div>}>
    <form id={id} className="space-y-2" onSubmit={event => {
      event.preventDefault();
      onSave(asNumber(new FormData(event.currentTarget), "minimum"));
    }}>
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/6 p-2.5">
        <Field title="Avisar al quedar (ud.)">{number("minimum", product.minimum || undefined, 1, 1000000, true)}</Field>
        <p className="mt-1.5 text-xs text-muted-foreground">En inventario verás «Reponer» al llegar a este mínimo.</p>
      </div>
      <EditorError error={error} />
    </form>
  </BabyDialog>;
}

function DeleteDialog({ kind, title, metadata, saving, error, children, onClose, onConfirm }: {
  kind: "producto" | "oferta"; title: string; metadata?: string; saving: boolean; error: string; children: ReactNode; onClose: () => void; onConfirm: () => void;
}) {
  return <BabyDialog title={`Eliminar ${kind}`} closeLabel="Volver sin guardar" onClose={onClose} closeDisabled={saving}
    icon={<span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300"><Trash2 size={17} aria-hidden="true" /></span>}
    footer={<div className="grid grid-cols-2 gap-2">
      <button type="button" className={secondary} onClick={onClose} disabled={saving}>Cancelar</button>
      <button type="button" className="min-h-11 rounded-xl bg-rose-700 px-2 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-50" onClick={onConfirm} disabled={saving}>{saving ? "Eliminando…" : "Eliminar"}</button>
    </div>}>
    <div className="space-y-2">
      <div className="rounded-xl border border-border bg-muted/40 px-2.5 py-2"><p className="wrap-anywhere text-sm font-bold">{title}</p>{metadata && <p className="wrap-anywhere text-xs text-muted-foreground">{metadata}</p>}</div>
      <p className="text-sm text-muted-foreground">{children}</p>
      <EditorError error={error} />
    </div>
  </BabyDialog>;
}

const newProductValue = "__new_product__";

function OfferForm({ item, amounts, productId, products, shops, saving, error, onClose, onSave }: {
  item?: Offer; amounts?: OfferAmounts; productId?: string; products: Product[]; shops: string[]; saving: boolean; error: string;
  onClose: () => void; onSave: (o: Offer, newShop: boolean, newName?: string) => void;
}) {
  const id = useId();
  const [selected, setSelected] = useState(item?.productId || productId || (products.length === 1 ? products[0].id : products.length ? "" : newProductValue));
  const isNewProduct = selected === newProductValue;
  const shopChoices = item && !shops.includes(item.shop) ? [item.shop, ...shops] : shops;
  const [shopChoice, setShopChoice] = useState(item ? String(shopChoices.indexOf(item.shop)) : shopChoices.length ? "" : "new");
  const isNewShop = shopChoice === "new";
  const [draft, setDraft] = useState<Offer | null>(null);
  const initialAmounts = item ?? amounts;
  const initialUnits = initialAmounts ? units(initialAmounts) : undefined;
  const initialTotal = initialAmounts ? total(initialAmounts) : undefined;
  const prefilled: Offer | undefined = initialAmounts && selected ? item ?? { ...initialAmounts, id:"draft", productId:selected, shop:"", date:today(), until:"", url:"", gift:"", terms:"", regular:false, bought:false } : undefined;
  const shown = draft ?? prefilled;
  const hasPrice = shown && Number.isFinite(shown.price) && Number.isFinite(shown.shipping) && total(shown) >= 0 && units(shown) > 0;

  function read(data: FormData): Offer {
    const count = asNumber(data, "units");
    const amount = asText(data, "price") ? cents(data, "price") : NaN;
    const keepPacking = initialAmounts && count === initialUnits;
    const keepPrice = initialAmounts && amount === initialTotal;
    const date = asText(data, "date");
    const choice = asText(data, "shopChoice");
    const shop = isNewShop ? asText(data, "shop") : choice ? shopChoices[Number(choice)] ?? "" : "";
    return {
      id: item?.id || "draft", productId: asText(data, "productId"), shop,
      date, until: item?.until && item.until >= date ? item.until : "", url: item?.url ?? "",
      packs: keepPacking ? initialAmounts.packs : 1,
      unitsPerPack: keepPacking ? initialAmounts.unitsPerPack : count,
      freeUnits: keepPacking ? initialAmounts.freeUnits : 0,
      price: keepPrice ? initialAmounts.price : amount, shipping: keepPrice ? initialAmounts.shipping : 0,
      gift: item?.gift ?? "", terms: item?.terms ?? "", regular: item?.regular ?? false,
      bought: item?.bought ?? false, boughtUnits: item?.boughtUnits, historical: item?.historical,
    };
  }
  const invalidQuantity = !!shown && shown.unitsPerPack > 10000;
  const invalidPrice = !!shown && Number.isFinite(shown.price) && shown.price > 10000000;

  return <BabyDialog title={item ? "Editar oferta" : "Nueva oferta"} closeLabel="Volver sin guardar" onClose={onClose} closeDisabled={saving} fixed
    icon={<span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Tag size={18} aria-hidden="true" /></span>}
    footer={<div className="flex items-center justify-between gap-2">
      <output className="min-w-0 px-1 text-[11px] font-medium text-muted-foreground" aria-live="polite">
        <span className="block">Precio por unidad</span>
        <strong className="block truncate text-base font-black tabular-nums text-primary">{hasPrice ? `${euros(unitCost(shown), 4)} / ud.` : "—"}</strong>
      </output>
      <button form={id} type="submit" className={`${primary} shrink-0`} disabled={saving || invalidQuantity || invalidPrice}>{saving ? "Guardando…" : "Guardar oferta"}</button>
    </div>}>
    <form id={id} className="space-y-2.5" onChange={event => {
      setDraft(read(new FormData(event.currentTarget)));
    }} onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const offer = read(data);
      if (!offer.shop || offer.unitsPerPack > 10000 || offer.price > 10000000) return;
      onSave({ ...offer, id: item?.id || crypto.randomUUID() }, isNewShop, isNewProduct ? asText(data, "productName") : undefined);
    }}>
      <EditorError error={error} />
      <div className="grid grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] gap-2">
        <Field title="Fecha">
          <span className="flex min-h-11 w-full min-w-0 items-center rounded-xl border border-border bg-background px-2 focus-within:ring-2 focus-within:ring-ring">
            <input className="block h-11 w-0 min-w-0 max-w-full flex-1 appearance-none rounded-md border-0 bg-transparent p-0 text-left text-base text-foreground outline-none [&::-webkit-date-and-time-value]:text-left"
              name="date" type="date" required={!item?.historical} defaultValue={item ? item.date : today()} />
          </span>
        </Field>
        {isNewProduct ? <div className="flex min-w-0 flex-col justify-end gap-1">
          <div className="flex items-center justify-between gap-1">
            <label htmlFor={`${id}-product`} className="truncate text-sm font-semibold">Nuevo producto</label>
            {!!products.length && <button type="button" className="shrink-0 rounded px-0.5 text-xs font-bold text-primary" aria-label="Elegir producto guardado" onClick={() => setSelected("")}>Elegir</button>}
          </div>
          <input id={`${id}-product`} className={`${field} border-primary/30 bg-primary/5`} name="productName" aria-label={products.length ? "Nombre del nuevo producto" : "Nombre del producto"} required maxLength={90} placeholder="Ej. Pañales" />
        </div> : <Field title="Producto">
          <select className={`${field} truncate px-2`} name="productId" value={selected} disabled={item?.bought} onChange={event => setSelected(event.target.value)} required>
            <option value="" disabled>Elige producto</option>
            {products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}
            {!item?.bought && <option value={newProductValue}>+ Nuevo producto</option>}
          </select>
        </Field>}
      </div>
      {(item?.bought || isNewProduct) && <input type="hidden" name="productId" value={selected} />}
      {isNewShop ? <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center justify-between gap-1">
          <label htmlFor={`${id}-shop`} className="text-sm font-semibold">{shopChoices.length ? "Nueva tienda o web" : "Tienda o web"}</label>
          {!!shopChoices.length && <button type="button" className="shrink-0 rounded px-1 text-xs font-bold text-primary" aria-label="Elegir tienda guardada" onClick={() => setShopChoice("")}>Elegir tienda</button>}
        </div>
        <input id={`${id}-shop`} className={`${field} ${shopChoices.length ? "border-primary/30 bg-primary/5" : ""}`} name="shop" aria-label={shopChoices.length ? "Nombre de la nueva tienda" : "Tienda o web"} required maxLength={90} placeholder="Ej. Carrefour" />
      </div> : <Field title="Tienda o web">
        <select className={`${field} truncate px-2`} name="shopChoice" value={shopChoice} onChange={event => setShopChoice(event.target.value)} required>
          <option value="" disabled>Elige una tienda</option>
          {shopChoices.map((shop, index) => <option key={shop} value={index}>{shop}</option>)}
          <option value="new">+ Añadir otra tienda</option>
        </select>
      </Field>}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/35 p-2.5">
        <Field title="Precio total (€)">{money("price", initialTotal, true)}</Field>
        <Field title="Unidades totales">{number("units", initialUnits, 1, Math.max(10000, initialUnits ?? 0), true)}</Field>
      </div>
      {invalidQuantity && <p role="alert" className="text-sm text-destructive">Usa hasta 10.000 unidades o conserva la cantidad anterior.</p>}
      {invalidPrice && <p role="alert" className="text-sm text-destructive">El precio no puede superar 100.000 €.</p>}
    </form>
  </BabyDialog>;
}

function comparisonText(ref: NonNullable<ReturnType<typeof estimate>>) {
  const base = ref.regular ? "tu precio habitual" : "tus precios guardados";
  const n = `${ref.count} ${ref.count === 1 ? "referencia" : "referencias"}`;
  if (ref.change === null) return `Referencia de 0 € · ${n}`;
  if (Math.abs(ref.change) < 1) return `Similar a ${base} · ${n}`;
  return `${Math.abs(Math.round(ref.change))}% ${ref.change < 0 ? "menos" : "más"} frente a ${base} · ${n}`;
}

function OfferRow({ offer, product, onOpen }: { offer: Offer; product: Product; onOpen: () => void }) {
  const name = productName(product);
  return <article>
    <button type="button" id={`baby-offer-${offer.id}`} data-return-focus={`offer-${offer.id}`}
      className="grid min-h-12 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1.5 rounded-lg px-2.5 py-1 text-left hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-3"
      aria-haspopup="dialog" aria-label={`Ver oferta: ${offer.shop}, ${name}, ${euros(unitCost(offer), 4)} por unidad`} onClick={onOpen}>
      <ProductIcon product={product} />
      <span className="min-w-0">
        <span className="flex items-center gap-1">
          <span className="truncate text-sm font-bold leading-tight">{name}</span>
          {offer.bought && <Check size={14} className="shrink-0 text-emerald-700 dark:text-emerald-300" aria-label="Compra registrada" />}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <span className="truncate">{offer.shop}</span><span aria-hidden="true">·</span><time dateTime={offer.date || undefined} className="shrink-0 tabular-nums">{dateLabel(offer.date)}</time>
        </span>
      </span>
      <span className="whitespace-nowrap text-right text-primary">
        <strong className="text-sm font-black tabular-nums">{euros(unitCost(offer), 4)}</strong><span className="ml-0.5 text-[10px] font-semibold">/ud.</span>
      </span>
      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
    </button>
  </article>;
}

function OfferDetail({ offer, product, offers, disabled, onClose, onEdit, onRemove, onPurchase }: {
  offer: Offer; product: Product; offers: Offer[]; disabled: boolean; onClose: () => void; onEdit: () => void; onRemove: () => void; onPurchase: () => void;
}) {
  const ref = estimate(offer, offers);
  const PurchaseIcon = offer.bought ? RotateCcw : ShoppingBag;
  const canPurchase = offer.bought || !product.archived;
  return <BabyDialog title={productName(product)} subtitle={`${offer.shop} · ${dateLabel(offer.date)}`} icon={<ProductIcon product={product} />}
    closeLabel="Cerrar oferta" onClose={onClose}
    footer={<div className="flex flex-wrap items-center gap-2">
      {canPurchase && <button type="button" className={`${primary} flex-1`} disabled={disabled} onClick={onPurchase}>
        <PurchaseIcon size={16} className="shrink-0" aria-hidden="true" />{offer.bought ? "Deshacer compra" : "Registrar compra"}
      </button>}
      <button type="button" className={canPurchase ? "grid size-11 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-muted" : `${secondary} flex-1`} disabled={disabled} onClick={onEdit}
        aria-label={`Editar oferta: ${offer.shop}`} title="Editar oferta"><Pencil size={16} aria-hidden="true" />{!canPurchase && "Editar"}</button>
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:text-destructive" disabled={disabled}
        onClick={onRemove} aria-label={`Eliminar oferta: ${offer.shop}`}><Trash2 size={16} aria-hidden="true" /></button>
    </div>}>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/8 px-3 py-2">
      <span className="text-xs font-semibold text-muted-foreground">Precio por unidad</span>
      <strong className="text-2xl font-black tabular-nums text-primary">{euros(unitCost(offer), 4)}</strong>
    </div>
    <dl className="mt-2 grid grid-cols-2 divide-x divide-border rounded-xl border border-border bg-muted/25 text-center">
      <div className="min-w-0 px-1 py-1.5"><dt className="text-xs text-muted-foreground">Precio total</dt><dd className="wrap-anywhere text-sm font-bold tabular-nums">{euros(total(offer))}</dd></div>
      <div className="min-w-0 px-1 py-1.5"><dt className="text-xs text-muted-foreground">Unidades</dt><dd className="text-sm font-bold tabular-nums">{units(offer)}</dd></div>
    </dl>
    {(offer.terms || offer.gift) && <div className="mt-2 rounded-xl border border-border bg-muted/25 px-2.5 py-1.5 text-xs">
      <p className="font-semibold">Comentario</p>
      <p className="wrap-anywhere text-muted-foreground">{[offer.terms, offer.gift].filter(Boolean).join(" · ")}</p>
    </div>}
    {(ref || offer.bought) && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
      {ref && <p className={`text-xs font-semibold ${(ref.change ?? 0) <= -1 ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"}`}>{comparisonText(ref).split(" · ")[0]}</p>}
      {offer.bought && <p className="flex items-center gap-1 text-xs font-bold text-primary"><Check size={13} aria-hidden="true" />{offer.boughtUnits === undefined ? "Compra registrada" : `Compradas: ${offer.boughtUnits} ud.`}</p>}
    </div>}
  </BabyDialog>;
}
