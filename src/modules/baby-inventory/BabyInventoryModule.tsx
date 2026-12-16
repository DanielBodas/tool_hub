"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, BarChart3, Bell, Calculator, Check, ChevronRight, Minus, Package, Pencil, Plus, RotateCcw, ShoppingBag, SlidersHorizontal, Store, Tag, Trash2 } from "lucide-react";
import { dateLabel, emptyInventory, estimate, euros, productName, registerShop, removeOffer, removeProduct, shopOptions, stockStatus, today, total, undoPurchase, unitCost, units, type Inventory, type Offer, type OfferAmounts, type Product } from "./model";

import { BabyDialog } from "./BabyDialog";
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

type Editor = { kind: "shops" } | { kind: "product"; item?: Product; nextOffer?: OfferAmounts; continueToOffer?: boolean } | { kind: "offer"; item?: Offer; productId?: string; amounts?: OfferAmounts } | { kind: "purchase"; item: Offer } | { kind: "remove"; item: Product } | { kind: "undo" | "removeOffer"; item: Offer };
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
  const heading = useRef<HTMLHeadingElement>(null);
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
  useEffect(() => { if (editor) heading.current?.focus(); }, [editor]);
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
        button?.focus({ preventScroll: true });
      }
    });
  }

  function open(next: Editor, rowKey?: string) {
    if (stockRequest.current || queued.current || stockOutOfSync) return;
    if (!editor) returnTarget.current = {
      y: window.scrollY, tab, key: rowKey ?? (document.activeElement instanceof HTMLElement ? document.activeElement.dataset.returnFocus ?? null : null),
    };
    setQuantityEditing(null); setError(""); setNotice(""); setEditor(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function save(next: Inventory, message: string, nextTab?: "stock" | "offers", followup?: Editor) {
    if (lock.current || stockRequest.current || queued.current || stockOutOfSync) return;
    lock.current = true; setSaving(true); setError(""); setNotice("");
    try {
      const result = await persist(next);
      confirmed.current = visible.current = result;
      setInventory(result); setNotice(message); setEditor(followup ?? null);
      if (nextTab) setTab(nextTab);
      if (editor && !followup) returnToList(nextTab ?? tab);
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
  const newOffer = () => open(activeProducts.length ? { kind: "offer" } : { kind: "product", continueToOffer: true });
  const closeCalculator = () => {
    setCalculatorOpen(false);
    requestAnimationFrame(() => calculatorButton.current?.focus({ preventScroll: true }));
  };

  return <section className="mx-auto w-full min-w-0 max-w-2xl space-y-2 pb-6 sm:space-y-3" aria-busy={saving || loading}>
    {!editor && <>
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
        if (activeProducts.length) open({ kind: "offer", amounts, productId });
        else open({ kind: "product", nextOffer: amounts });
      }} />}
    </>}
    {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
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
    {loading ? <p role="status" className="p-3 text-sm text-muted-foreground">Cargando tus datos…</p> : loadFailed ? <div className={`${surface} ${compactForm}`}>
      <p role="alert">No se pudo cargar el inventario.</p><button className={secondary} onClick={() => { setLoading(true); setLoadFailed(false); setLoadVersion(v => v + 1); }}>Reintentar</button>
    </div> : editor ? <>
      <div className="flex items-center gap-2">
        <button type="button" className={secondary} aria-label="Volver sin guardar" disabled={saving} onClick={() => { setEditor(null); setError(""); returnToList(); }}><ArrowLeft size={17} aria-hidden="true" />Volver</button>
        <h1 ref={heading} tabIndex={-1} className="text-xl font-bold">
          {editor.kind === "shops" ? "Tiendas" : editor.kind === "product" ? editor.item ? "Editar producto" : "Nuevo producto" : editor.kind === "purchase" ? "Registrar compra" : editor.kind === "remove" ? "Eliminar producto" : editor.kind === "undo" ? "Deshacer compra" : editor.kind === "removeOffer" ? "Eliminar oferta" : editor.kind === "offer" && editor.item ? "Editar oferta" : "Nueva oferta"}
        </h1>
      </div>
      {editor.kind === "product" && (editor.nextOffer || editor.continueToOffer) && <p className="text-sm text-muted-foreground">{editor.nextOffer ? "Primero crea el producto. Mantendré el precio y las unidades." : "Crea el primer producto para guardar su oferta."}</p>}
      {editor.kind === "product" && <ProductForm item={editor.item} saving={saving} onRemove={editor.item ? () => open({ kind: "remove", item: editor.item! }) : undefined} onSave={product => {
        if (activeProducts.some(p => p.id !== product.id && productName(p).toLocaleLowerCase("es") === productName(product).toLocaleLowerCase("es"))) {
          setError("Ya tienes un producto con ese nombre."); return;
        }
        const products = editor.item ? inventory.products.map(p => p.id === product.id ? product : p) : [...inventory.products, product];
        const nextOffer = editor.nextOffer || editor.continueToOffer;
        void save({ ...inventory, products }, "Producto guardado.", nextOffer ? "offers" : "stock",
          nextOffer ? { kind: "offer", productId: product.id, amounts: editor.nextOffer } : undefined);
      }} />}
      {editor.kind === "shops" && <ShopDirectory shops={shops} saving={saving} onSave={name => {
        const registered = registerShop(inventory.shops ?? [], name);
        if (!registered) { setError("Usa un nombre válido. Puedes guardar hasta 250 tiendas."); return; }
        if (registered.shops === inventory.shops) { setError("Esa tienda ya está guardada."); return; }
        void save({ ...inventory, shops: registered.shops }, "Tienda guardada.", "offers");
      }} />}
      {editor.kind === "offer" && <OfferForm item={editor.item} amounts={editor.amounts} productId={editor.productId} products={inventory.products.filter(p => !p.archived || p.id === editor.item?.productId)} shops={shops} saving={saving} onSave={(offer, newShop) => {
        const registered = newShop ? registerShop(inventory.shops ?? [], offer.shop) : null;
        if (newShop && !registered) { setError("Usa un nombre válido. Puedes guardar hasta 250 tiendas."); return; }
        const nextOffer = registered ? { ...offer, shop: registered.name } : offer;
        const offers = editor.item ? inventory.offers.map(o => o.id === offer.id ? nextOffer : o) : [...inventory.offers, nextOffer];
        void save({ ...inventory, offers, ...(registered ? { shops: registered.shops } : {}) }, "Oferta guardada.", "offers");
      }} />}
      {editor.kind === "removeOffer" && <div className={`${surface} ${compactForm}`}>
        <p className="font-bold">{editor.item.shop} · {dateLabel(editor.item.date)}</p>
        <p className="text-sm text-muted-foreground">Se borrará el precio del historial y de las gráficas. {editor.item.bought ? "La cantidad que tienes en casa no cambia." : ""}</p>
        <button type="button" className={`${secondary} border-destructive/30 text-destructive`} disabled={saving} onClick={() => {
          const next = removeOffer(inventory, editor.item.id);
          if (!next) { setError("Esa oferta ya no está guardada."); return; }
          void save(next, "Oferta eliminada.", "offers");
        }}><Trash2 size={16} aria-hidden="true" />Eliminar oferta</button>
      </div>}
      {editor.kind === "remove" && <div className={`${surface} ${compactForm}`}>
        <p className="font-bold">{productName(editor.item)}</p>
        <p className="text-sm text-muted-foreground">Se quitará del inventario. Sus ofertas guardadas seguirán en el historial.</p>
        <button type="button" className={`${secondary} border-destructive/30 text-destructive`} disabled={saving} onClick={() => {
          const next = removeProduct(inventory, editor.item.id);
          if (!next) { setError("Ese producto ya no está en el inventario."); return; }
          void save(next, "Producto eliminado del inventario.", "stock");
        }}><Trash2 size={16} aria-hidden="true" />Eliminar producto</button>
      </div>}
      {editor.kind === "undo" && <UndoPurchaseForm product={productById.get(editor.item.productId)!} offer={editor.item} saving={saving} onConfirm={count => {
        const next = undoPurchase(inventory, editor.item.id, count);
        if (!next) { setError("Revisa cuántas unidades debes quitar del inventario."); return; }
        void save(next, "Compra deshecha. La oferta sigue guardada.", "offers");
      }} />}
      {editor.kind === "purchase" && <form className={`${surface} ${compactForm}`} onSubmit={event => {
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
        <div className="rounded-lg bg-primary/5 px-2.5 py-1.5"><p className="font-bold">{productName(productById.get(editor.item.productId)!)}</p><p className="text-sm text-muted-foreground">{editor.item.shop} · {units(editor.item)} ud. en la oferta</p></div>
        <Field title="Unidades recibidas">{number("purchased", units(editor.item), 1, 1000000, true)}</Field>
        <button className={`${primary} w-full sm:w-auto`} disabled={saving}>{saving ? "Guardando…" : "Registrar y sumar"}</button>
      </form>}
    </> : tab === "stock" ? <>
      {activeProducts.length > 0 ? <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Lo que tienes<span className="sr-only" aria-live="polite">{stockPending ? " · Guardando stock" : ""}</span></h2>
        <button className={primary} disabled={writesBlocked} data-return-focus="new-product" onClick={() => open({ kind: "product" })}><Plus size={16} aria-hidden="true" />Añadir producto</button>
      </div> : <InventoryEmpty mode="stock" action={<button className={primary} disabled={writesBlocked} data-return-focus="new-product" onClick={() => open({ kind: "product" })}><Plus size={16} aria-hidden="true" />Añadir producto</button>} />}
      {activeProducts.length > 0 && <div className={`${surface} divide-y divide-border`}>
        {activeProducts.map(product => <StockRow key={product.id} product={product} blocked={saving || stockRecovering || stockOutOfSync} editBlocked={writesBlocked}
          quantityRef={node => { if (node) stockButtons.current.set(product.id, node); else stockButtons.current.delete(product.id); }}
          onAdjust={value => changeStock(product.id, value, true)}
          onQuantity={() => setQuantityEditing(product.id)}
          onEdit={() => open({ kind: "product", item: product })} />)}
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
    </>}
  </section>;
}

function StockRow({ product, blocked, editBlocked, quantityRef, onAdjust, onQuantity, onEdit }: {
  product: Product; blocked: boolean; editBlocked: boolean; quantityRef: (node: HTMLButtonElement | null) => void;
  onAdjust: (change: number) => void; onQuantity: () => void; onEdit: () => void;
}) {
  const name = productName(product);
  const status = stockStatus(product);
  const step = "grid size-11 shrink-0 place-items-center text-primary active:bg-primary/10 disabled:opacity-35";
  return <article className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-2 py-2 sm:gap-x-3 sm:px-3">
    <div className="relative flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg sm:gap-2">
      <ProductIcon product={product} />
      <div className="min-w-0 flex-1">
        <h3 className="wrap-anywhere text-sm font-bold leading-tight">{name}</h3>
        {status && <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold leading-tight text-amber-800 dark:text-amber-300"><Bell size={12} className="shrink-0" aria-hidden="true" />{status}</span>}
      </div>
      <SlidersHorizontal size={13} className="shrink-0 text-muted-foreground" aria-hidden="true" />
      <button type="button" className="absolute inset-0 rounded-lg hover:bg-muted/30" disabled={editBlocked}
        data-return-focus={`stock-edit-${product.id}`} aria-label={`Editar producto: ${name}`} onClick={onEdit} />
    </div>
    <div className="flex items-center overflow-hidden rounded-xl border border-border bg-muted/35" role="group" aria-label={`Unidades en casa: ${name}`}>
      <button type="button" className={step} disabled={blocked || !product.stock} onClick={() => onAdjust(-1)} aria-label={`Restar una unidad: ${name}`}><Minus size={16} aria-hidden="true" /></button>
      <button type="button" className="grid min-h-11 w-[3.1rem] shrink-0 place-items-center border-x border-border bg-card px-1 text-base font-black tabular-nums text-foreground active:bg-primary/10" disabled={blocked}
        ref={quantityRef} onClick={onQuantity} aria-haspopup="dialog" aria-label={`Cambiar cantidad: ${name}`}><span className={product.stock >= 100000 ? "text-xs" : ""}>{product.stock}</span></button>
      <button type="button" className={step} disabled={blocked || product.stock >= 1000000} onClick={() => onAdjust(1)} aria-label={`Sumar una unidad: ${name}`}><Plus size={16} aria-hidden="true" /></button>
    </div>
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
  return <form className={`${surface} ${compactForm}`} onSubmit={event => {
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

function ProductForm({ item, saving, onSave, onRemove }: { item?: Product; saving: boolean; onSave: (p: Product) => void; onRemove?: () => void }) {
  return <form className={`${surface} ${compactForm}`} onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = asText(data, "name");
    const minimum = asNumber(data, "minimum");
    if (name) onSave(item ? { ...item, name, minimum } : { id: crypto.randomUUID(), name, category: "Productos", size: "", stock: 0, minimum: 0 });
  }}>
    <Field title="Nombre del producto"><input className={field} name="name" required maxLength={90} defaultValue={item?.name} placeholder="Ej. Pañales, toallitas…" /></Field>
    {item && <Field title="Avisar al quedar (ud.)">{number("minimum", item.minimum, 0, 1000000, true)}</Field>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button className={primary} disabled={saving}>{saving ? "Guardando…" : "Guardar producto"}</button>
      {onRemove && <button type="button" className={`${secondary} text-destructive`} disabled={saving} onClick={onRemove}><Trash2 size={15} aria-hidden="true" />Eliminar</button>}
    </div>
  </form>;
}

function ShopDirectory({ shops, saving, onSave }: { shops: string[]; saving: boolean; onSave: (name: string) => void }) {
  return <div className="space-y-2">
    <form className={`${surface} ${compactForm}`} onSubmit={event => {
      event.preventDefault();
      onSave(asText(new FormData(event.currentTarget), "shopName"));
    }}>
      <Field title="Nombre de la tienda o web"><input className={field} name="shopName" required maxLength={90} placeholder="Ej. Carrefour" /></Field>
      <button className={primary} disabled={saving}><Plus size={16} aria-hidden="true" />{saving ? "Guardando…" : "Guardar tienda"}</button>
    </form>
    {shops.length > 0 && <ul aria-label="Tiendas disponibles" className={`${surface} divide-y divide-border`}>
      {shops.map(shop => <li key={shop} className="flex min-h-11 items-center gap-2 px-3 py-1 text-sm font-medium">
        <Store size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 wrap-anywhere">{shop}</span>
      </li>)}
    </ul>}
  </div>;
}

function OfferForm({ item, amounts, productId, products, shops, saving, onSave }: { item?: Offer; amounts?: OfferAmounts; productId?: string; products: Product[]; shops: string[]; saving: boolean; onSave: (o: Offer, newShop: boolean) => void }) {
  const [selected, setSelected] = useState(item?.productId || productId || (products.length === 1 ? products[0].id : ""));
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
    const shop = !shopChoices.length || choice === "new" ? asText(data, "shop") : choice ? shopChoices[Number(choice)] ?? "" : "";
    return {
      id: item?.id || "draft", productId: asText(data, "productId"), shop,
      date, until: item?.until && item.until >= date ? item.until : "", url: item?.url ?? "",
      packs: keepPacking ? initialAmounts.packs : 1,
      unitsPerPack: keepPacking ? initialAmounts.unitsPerPack : count,
      freeUnits: keepPacking ? initialAmounts.freeUnits : 0,
      price: keepPrice ? initialAmounts.price : amount, shipping: keepPrice ? initialAmounts.shipping : 0,
      gift: item?.gift ?? "", terms: item?.terms ?? "", regular: item?.regular ?? false,
      bought: item?.bought ?? false, boughtUnits: item?.boughtUnits,
    };
  }
  const invalidQuantity = !!shown && shown.unitsPerPack > 10000;
  const invalidPrice = !!shown && Number.isFinite(shown.price) && shown.price > 10000000;

  return <form className="space-y-2" onChange={event => {
    setDraft(read(new FormData(event.currentTarget)));
  }} onSubmit={event => {
    event.preventDefault();
    const o = read(new FormData(event.currentTarget));
    if (!o.shop || o.unitsPerPack > 10000 || o.price > 10000000) return;
    onSave({ ...o, id: item?.id || crypto.randomUUID() }, isNewShop);
  }}>
    <div className={`${surface} ${compactForm}`}>
      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-2">
      <Field title="Fecha">
        <span className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-border bg-background px-2 focus-within:ring-2 focus-within:ring-ring">
          <input className="block h-11 w-0 min-w-0 max-w-full flex-1 appearance-none rounded-md border-0 bg-transparent p-0 text-left text-base text-foreground outline-none [&::-webkit-date-and-time-value]:text-left"
            name="date" type="date" required defaultValue={item?.date || today()} />
        </span>
      </Field>
      <Field title="Producto"><select className={field} name="productId" value={selected} disabled={item?.bought} onChange={event => setSelected(event.target.value)} required>
        {!selected && <option value="" disabled>Elige un producto</option>}
        {products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}
      </select></Field>
      </div>
      {item?.bought && <input type="hidden" name="productId" value={selected} />}
      <div className="grid grid-cols-2 gap-2">
        <Field title="Precio total (€)">{money("price", initialTotal, true)}</Field>
        <Field title="Unidades totales">{number("units", initialUnits, 1, Math.max(10000, initialUnits ?? 0), true)}</Field>
      </div>
      {shopChoices.length > 0 && <Field title="Tienda o web">
        <select className={field} name="shopChoice" value={shopChoice} onChange={event => setShopChoice(event.target.value)} required>
          <option value="" disabled>Elige una tienda</option>
          {shopChoices.map((shop, index) => <option key={shop} value={index}>{shop}</option>)}
          <option value="new">+ Añadir otra tienda</option>
        </select>
      </Field>}
      {isNewShop && <Field title={shopChoices.length ? "Nombre de la nueva tienda" : "Tienda o web"}><input className={field} name="shop" required maxLength={90} placeholder="Ej. Carrefour" /></Field>}
      {invalidQuantity && <p role="alert" className="text-sm text-destructive">Usa hasta 10.000 unidades o conserva la cantidad anterior.</p>}
      {invalidPrice && <p role="alert" className="text-sm text-destructive">El precio no puede superar 100.000 €.</p>}
      <div className="flex min-w-0 items-center justify-between gap-2 border-t border-border pt-2">
        <output className="min-w-0 text-xs text-muted-foreground" aria-live="polite">
          <span className="block">Precio por unidad</span>
          <strong className="block text-base font-black tabular-nums text-primary">{hasPrice ? `${euros(unitCost(shown), 4)} / ud.` : "—"}</strong>
        </output>
        <button className={`${primary} shrink-0`} disabled={saving || invalidQuantity || invalidPrice}>{saving ? "Guardando…" : "Guardar oferta"}</button>
      </div>
    </div>
  </form>;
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
          <span className="truncate">{offer.shop}</span><span aria-hidden="true">·</span><time dateTime={offer.date} className="shrink-0 tabular-nums">{dateLabel(offer.date)}</time>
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
    {(ref || offer.bought) && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
      {ref && <p className={`text-xs font-semibold ${(ref.change ?? 0) <= -1 ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"}`}>{comparisonText(ref).split(" · ")[0]}</p>}
      {offer.bought && <p className="flex items-center gap-1 text-xs font-bold text-primary"><Check size={13} aria-hidden="true" />{offer.boughtUnits === undefined ? "Compra registrada" : `Compradas: ${offer.boughtUnits} ud.`}</p>}
    </div>}
  </BabyDialog>;
}
