"use client";
import { useWorkspace } from "@/components/WorkspaceProvider";

import { ToolOpening } from "@/components/ToolOpening";
import "./workspace.css";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, Bell, BellPlus, Calculator, Check, ChevronRight, CircleAlert, House, Minus, Package, Pencil, Plus, RotateCcw, ShoppingBag, Store, Tag, Trash2 } from "lucide-react";
import { changeQuantityUnit, defaultQuantityUnit, maxOfferQuantity, measureOf, parseQuantity, priceBasis, priceUnit, quantityInputValue, quantityLabel, quantityMeasure, dateLabel, emptyInventory, estimate, euros, namedProduct, productName, registerShop, removeOffer, removeProduct, shopOptions, stockStatus, today, total, undoPurchase, unitCost, units, type Inventory, type Offer, type OfferAmounts, type Product, type QuantityUnit } from "./model";

import { BabyDialog } from "./BabyDialog";
import { BabyField as Field, BabyMetricPair, BabySectionHeading, BabySegments, BabySelector, BabyViewHeader, babyInput as field, babyPrimary as primary, babySecondary as secondary } from "./BabyControls";
import { NameRegistry } from "./NameRegistry";
import { rebaseStock, setStock } from "./stockBuffer";
import { QuantityField, StockAmountInput } from "./QuantityControls";
import { PriceCalculator } from "./PriceCalculator";
import { OfferCharts, type ChartView } from "./OfferCharts";
import { InventoryEmpty, ProductIcon } from "./InventoryVisuals";

const endpoint = "/api/baby-inventory";
async function persist(scopedFetch: typeof fetch, next: Inventory, signal?: AbortSignal): Promise<Inventory> {
  const response = await scopedFetch(endpoint, { signal, method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "No se pudo guardar.");
  return result;
}
const compactForm = "space-y-2 p-3";
const surface = "baby-panel";

type Editor = { kind: "shops" } | { kind: "product"; item?: Product } | { kind: "alert"; item: Product } | { kind: "offer"; item?: Offer; productId?: string; amounts?: OfferAmounts } | { kind: "purchase"; item: Offer } | { kind: "remove"; item: Product } | { kind: "undo" | "removeOffer"; item: Offer };
const asText = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const stockAmount = (data: FormData, key: string, product: Product, min = 0, max = 1000000) => parseQuantity(asText(data, key), defaultQuantityUnit(product), min, max);


export function BabyInventoryModule() {
  const { scopedFetch } = useWorkspace();
  const purchaseFormId = useId();
  const [inventory, setInventory] = useState<Inventory>(emptyInventory);
  const [loading, setLoading] = useState(true);
  const [initialLoad, setInitialLoad] = useState(true);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState<"stock" | "offers" | "charts">("stock");
  const workspace = useRef<HTMLElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const positions = useRef({ stock: 0, offers: 0, charts: 0 });
  const switchPosition = useRef<number | null>(null);
  const [lowOnly, setLowOnly] = useState(false);
  const [keptLowIds, setKeptLowIds] = useState<ReadonlySet<string>>(() => new Set());
  const [offerFilter, setOfferFilter] = useState("");
  const [chartFilter, setChartFilter] = useState("");
  const [chartView, setChartView] = useState<ChartView>("prices");
  const [trendShops, setTrendShops] = useState<Record<string, string>>({});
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
  const pendingReturn = useRef<{ y: number; key: string | null } | null>(null);
  const stockButtons = useRef(new Map<string, HTMLButtonElement>());


  useLayoutEffect(() => {
    const head = pinned.current;
    const root = workspace.current;
    if (!head || !root) return;
    const measure = () => root.style.setProperty("--baby-pinned-height", `${head.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(head);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (switchPosition.current === null) return;
    const frame = requestAnimationFrame(() => {
      const top = switchPosition.current;
      if (top === null) return;
      switchPosition.current = null;
      window.scrollTo({ top, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [tab]);

  useEffect(() => {
    const controller = new AbortController();
    scopedFetch(endpoint, { signal: controller.signal, cache: "no-store" }).then(async r => {
      if (!r.ok) throw Error();
      const data: Inventory = await r.json();
      confirmed.current = visible.current = data;
      setStockOutOfSync(false);
      setInventory(data);
    }).catch(() => { if (!controller.signal.aborted) setLoadFailed(true); }).finally(() => {
      if (!controller.signal.aborted) { setLoading(false); setInitialLoad(false); }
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

  // Wait for React to remove the modal before trying to focus its trigger.
  useEffect(() => {
    if (editor || saving || !pendingReturn.current) return;
    const frame = requestAnimationFrame(() => {
      const target = pendingReturn.current;
      if (!target) return;
      pendingReturn.current = null;
      window.scrollTo({ top: target.y, behavior: "instant" });
      if (target.key) {
        const button = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-return-focus]"))
          .find(node => node.dataset.returnFocus === target.key);
        (button ?? document.querySelector<HTMLButtonElement>(tab !== "stock" ? '[data-return-focus="new-offer"]' : '[data-return-focus="new-product"]'))?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, saving, tab]);

  function returnToList(nextTab = tab) {
    const target = returnTarget.current;
    returnTarget.current = null;
    pendingReturn.current = target?.tab === nextTab ? {y: target.y, key: target.key} : {y: 0, key: null};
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
  async function save(next: Inventory, message: string, nextTab?: typeof tab, onSaved?: () => void) {
    if (lock.current || stockRequest.current || queued.current || stockOutOfSync) return;
    lock.current = true; setSaving(true); setError(""); setNotice("");
    try {
      const result = await persist(scopedFetch, next);
      confirmed.current = visible.current = result;
      setInventory(result); setNotice(message); setEditor(null);
      if (nextTab) setTab(nextTab);
      onSaved?.();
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
        const saved = await persist(scopedFetch, { ...batch, revision: confirmed.current.revision }, AbortSignal.timeout(10000));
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
        const response = await scopedFetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(10000) });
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
    // A row being adjusted must not slide out from under a second tap.
    if (lowOnly && stockStatus(latest)) {
      setKeptLowIds(ids => ids.has(productId) ? ids : new Set([...ids, productId]));
    }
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

  const lowCount = activeProducts.filter(p => stockStatus(p)).length;
  const stockRows = lowOnly ? activeProducts.filter(p => stockStatus(p) || keptLowIds.has(p.id)) : activeProducts;
  const offeredIds = new Set(offers.map(offer => offer.productId));
  const offeredProducts = inventory.products.filter(p => offeredIds.has(p.id));
  const activeOfferFilter = offeredProducts.some(p => p.id === offerFilter) ? offerFilter : "";
  const visibleOffers = activeOfferFilter ? offers.filter(offer => offer.productId === activeOfferFilter) : offers;
  const chartProduct = offeredProducts.find(product => product.id === chartFilter)
    ?? offeredProducts.find(product => product.id === activeOfferFilter) ?? offeredProducts[0];
  const title = tab === "stock" ? "Inventario" : tab === "offers" ? "Ofertas" : "Gráficas";
  const description = tab === "stock" ? "Controla lo que queda en casa." :
    tab === "offers" ? "Guarda y compara tus ofertas." : "Sigue la evolución de los precios.";
  const isStock = tab === "stock";
  const addLabel = isStock ? "Añadir producto" : "Nueva oferta";
  const add = isStock ? () => open({ kind: "product" }) : newOffer;
  const formDisabled = loading || loadFailed || writesBlocked;
  const shopButton = <button type="button" className="baby-choice baby-inline-action" disabled={formDisabled}
    data-return-focus="shops" onClick={() => open({ kind: "shops" })}><Store size={16} aria-hidden="true" />Tiendas</button>;
  function show(next: typeof tab) {
    if (tab === next) return;
    positions.current[tab] = window.scrollY;
    switchPosition.current = positions.current[next];
    setTab(next);
    setKeptLowIds(new Set());
    setDetailOffer(null);
    setQuantityEditing(null);
    if (!stockOutOfSync) setError("");
    setNotice("");
  }

  return <section ref={workspace} data-view={tab} className="baby-workspace mx-auto w-full min-w-0 max-w-2xl space-y-3" aria-busy={saving || loading}>
    <div ref={pinned} className="baby-pinned" data-testid="baby-pinned">
    <nav className="baby-dock" aria-label="Compras de bebé">
      <button type="button" aria-pressed={tab === "stock"} onClick={() => show("stock")}><House size={18} aria-hidden="true" />Inventario</button>
      <button type="button" aria-pressed={tab === "offers"} onClick={() => show("offers")}><Tag size={18} aria-hidden="true" />Ofertas</button>
      <button type="button" aria-pressed={tab === "charts"} onClick={() => show("charts")}><BarChart3 size={18} aria-hidden="true" />Gráficas</button>
      <button ref={calculatorButton} className="baby-dock-calc" data-return-focus="calculator" type="button" onClick={() => setCalculatorOpen(true)} aria-haspopup="dialog" aria-label="Calculadora de precio unitario">
        <Calculator size={18} aria-hidden="true" />Calcular
      </button>
    </nav>
    <BabyViewHeader title={title} description={description}
      action={<button className={`${primary} baby-quick-action baby-view-add`} disabled={formDisabled}
        data-return-focus={isStock ? "new-product" : "new-offer"} aria-label={addLabel} onClick={add}>
        <Plus size={18} aria-hidden="true" /><span className="hidden sm:inline">{addLabel}</span>
      </button>}
      controls={isStock ? <BabySegments label="Filtrar inventario">
        <button type="button" className="baby-choice" aria-pressed={!lowOnly} onClick={() => { setLowOnly(false); setKeptLowIds(new Set()); }}>Todos <span className="baby-tally">{activeProducts.length}</span></button>
        <button type="button" className="baby-choice" aria-pressed={lowOnly} onClick={() => setLowOnly(true)}>Para reponer <span className="baby-tally">{lowCount}</span></button>
      </BabySegments> : <>
        {tab === "offers" ? <BabySelector label="Producto" aria-label="Filtrar ofertas por producto" value={activeOfferFilter}
          onChange={event => setOfferFilter(event.target.value)} disabled={!offeredProducts.length}>
          <option value="">Todos</option>
          {offeredProducts.map(product => <option key={product.id} value={product.id}>{productName(product)}</option>)}
        </BabySelector> : <BabySelector label="Producto" aria-label="Producto de la gráfica" value={chartProduct?.id ?? ""}
          onChange={event => setChartFilter(event.target.value)} disabled={!chartProduct}>
          {!chartProduct && <option value="">Sin precios</option>}
          {offeredProducts.map(product => <option key={product.id} value={product.id}>{productName(product)}</option>)}
        </BabySelector>}
        {tab === "offers" && shopButton}
      </>} />
    </div>
    {calculatorOpen && <PriceCalculator products={activeProducts} offers={inventory.offers} initialProductId={tab === "charts" ? chartProduct?.id : tab === "offers" ? activeOfferFilter : undefined} canRecord={!loading && !loadFailed && !writesBlocked} onClose={closeCalculator} onRecord={(amounts, productId) => {
      setCalculatorOpen(false);
      open({ kind: "offer", amounts, productId }, "calculator");
    }} />}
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
    <div role="status" className="baby-toast pointer-events-none fixed inset-x-0 z-30 flex justify-center px-3">
      {notice && <p className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium shadow-md"><Check size={16} className="shrink-0 text-primary" aria-hidden="true" />{notice}</p>}
    </div>
    {editor?.kind === "product" && <NameRegistry key={editor.item?.id ?? "new-product"} kind="product" initial={editor.item?.name} measure={measureOf(editor.item)}
      canChangeMeasure={!editor.item || (!editor.item.stock && !editor.item.minimum && !inventory.offers.some(o => o.productId === editor.item?.id))}
      names={activeProducts.map(productName)} saving={saving} error={error} onClose={closeEditor}
      onRemove={editor.item ? () => open({ kind: "remove", item: editor.item! }) : undefined}
      onSave={(name, measure) => {
        const result = namedProduct(inventory.products, name, editor.item?.id ?? crypto.randomUUID(), editor.item, measure);
        if (!result.product) { setError(result.error); return; }
        const product = result.product;
        const products = editor.item ? inventory.products.map(p => p.id === product.id ? product : p) : [...inventory.products, product];
        void save({ ...inventory, products }, "Producto guardado.", "stock");
      }} />}
    {editor?.kind === "shops" && <NameRegistry kind="shop" names={shops} saving={saving} error={error} onClose={closeEditor} onSave={name => {
      const registered = registerShop(inventory.shops ?? [], name);
      if (!registered) { setError("Usa un nombre válido. Puedes guardar hasta 250 tiendas."); return; }
      if (registered.shops === inventory.shops) { setError("Esa tienda ya está guardada."); return; }
      void save({ ...inventory, shops: registered.shops }, "Tienda guardada.", tab);
    }} />}
    {editor?.kind === "alert" && <StockAlertDialog product={editor.item} saving={saving} error={error} onClose={closeEditor} onSave={minimum => {
      if (!Number.isInteger(minimum) || minimum < 0 || minimum > 1000000) { setError("Revisa la cantidad mínima."); return; }
      const products = inventory.products.map(p => p.id === editor.item.id ? { ...p, minimum } : p);
      void save({ ...inventory, products }, minimum ? "Aviso guardado." : "Aviso de mínimo quitado.", "stock");
    }} />}
    {editor?.kind === "offer" && <OfferForm item={editor.item} amounts={editor.amounts} productId={editor.productId}
      products={inventory.products.filter(p => !p.archived || p.id === editor.item?.productId)} shops={shops} saving={saving} error={error} onClose={closeEditor}
      onSave={(offer, newShop, newName) => {
        const registered = newShop ? registerShop(inventory.shops ?? [], offer.shop) : null;
        if (newShop && !registered) { setError("Usa un nombre válido. Puedes guardar hasta 250 tiendas."); return; }
        const entry = newName !== undefined ? namedProduct(inventory.products, newName, crypto.randomUUID(), undefined, measureOf(offer)) : null;
        if (entry && !entry.product) { setError(entry.error); return; }
        const product = entry?.product;
        const nextOffer = { ...offer, shop: registered?.name ?? offer.shop, productId: product?.id ?? offer.productId };
        const offers = editor.item ? inventory.offers.map(o => o.id === offer.id ? nextOffer : o) : [...inventory.offers, nextOffer];
        const products = product ? [...inventory.products, product] : inventory.products;
        void save({ ...inventory, products, offers, ...(registered ? { shops: registered.shops } : {}) }, "Oferta guardada.", "offers", () => {
          if (activeOfferFilter && activeOfferFilter !== nextOffer.productId) setOfferFilter("");
        });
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
    {editor?.kind === "undo" && <UndoPurchaseForm error={error} onClose={closeEditor} product={productById.get(editor.item.productId)!} offer={editor.item} saving={saving} onConfirm={count => {
        const next = undoPurchase(inventory, editor.item.id, count);
        if (!next) { setError("Revisa la cantidad que debes quitar del inventario."); return; }
        void save(next, "Compra deshecha. La oferta sigue guardada.", "offers");
      }} />}
    {editor?.kind === "purchase" && <BabyDialog title="Registrar compra" icon={ShoppingBag} subtitle={`${productName(productById.get(editor.item.productId)!)} · ${editor.item.shop}`}
      closeLabel="Volver sin guardar" onClose={closeEditor} closeDisabled={saving}
      footer={<button form={purchaseFormId} type="submit" className={`${primary} w-full`} disabled={saving}>{saving ? "Guardando…" : "Registrar y sumar"}</button>}>
      <form id={purchaseFormId} className="space-y-2" onSubmit={event => {
        event.preventDefault();
        const item = editor.item;
        const product = productById.get(item.productId);
        const count = product ? stockAmount(new FormData(event.currentTarget), "purchased", product, 1) : NaN;
        if (!product || product.archived || item.bought || !Number.isInteger(count) || count < 1 || count + product.stock > 1000000) {
          setError("Comprueba la cantidad recibida."); return;
        }
        void save({ ...inventory, products: inventory.products.map(p => p.id === product.id ? { ...p, stock: p.stock + count } : p),
          offers: inventory.offers.map(o => o.id === item.id ? { ...o, bought: true, boughtUnits: count } : o) }, "Compra sumada al inventario.", "offers");
      }}>
        <Field title={measureOf(editor.item) === "volume" ? "Cantidad recibida (L)" : "Unidades recibidas"}><StockAmountInput name="purchased" value={units(editor.item)} min={1} max={1000000} measure={editor.item.measure} /></Field>
        <EditorError error={error} />
      </form>
    </BabyDialog>}
    {loading ? (initialLoad ? <ToolOpening /> : <div className={`${surface} ${compactForm}`} role="status" aria-busy="true"><p className="text-sm text-muted-foreground">Actualizando inventario…</p></div>) : loadFailed ? <div className={`${surface} ${compactForm}`}>
      <p role="alert">No se pudo cargar el inventario.</p><button className={secondary} onClick={() => { setLoading(true); setLoadFailed(false); setLoadVersion(v => v + 1); }}>Reintentar</button>
    </div> : tab === "stock" ? <>
      <span className="sr-only" aria-live="polite">{stockPending ? "Guardando stock" : ""}</span>
      <div className="baby-pinned-caption"><BabySectionHeading count={stockRows.length}>{lowOnly ? "Productos para reponer" : "Productos en casa"}</BabySectionHeading></div>
      {activeProducts.length === 0 ? <InventoryEmpty mode="stock" /> :
        stockRows.length === 0 ? <p className="baby-panel baby-empty-message text-sm text-muted-foreground"><Check size={16} className="mr-1 inline text-primary" aria-hidden="true" />No tienes productos por reponer.</p> :
          <div className="baby-stock-list" role="group" aria-label="Productos en inventario">
            {stockRows.map(product => <StockRow key={product.id} product={product} keptInRestock={lowOnly && keptLowIds.has(product.id)} blocked={saving || stockRecovering || stockOutOfSync} editBlocked={writesBlocked}
              quantityRef={node => { if (node) stockButtons.current.set(product.id, node); else stockButtons.current.delete(product.id); }}
              onAdjust={value => changeStock(product.id, value, true)}
              onQuantity={() => setQuantityEditing(product.id)}
              onEdit={() => open({ kind: "product", item: product })}
              onAlert={() => open({ kind: "alert", item: product })} />)}
          </div>}
    </> : tab === "charts" ? <OfferCharts offers={inventory.offers} productId={chartProduct?.id ?? ""} view={chartView} onChange={setChartView}
      trendShop={chartProduct ? trendShops[chartProduct.id] ?? "" : ""}
      onTrendShopChange={shop => {
        if (chartProduct) setTrendShops(shops => ({ ...shops, [chartProduct.id]: shop }));
      }} /> : <>
      {!offers.length && <><BabySectionHeading count={0}>Ofertas guardadas</BabySectionHeading><InventoryEmpty mode="offers" /></>}
      {visibleOffers.length > 0 && <OfferHistory offers={visibleOffers} products={productById} onOpen={setDetailOffer} />}
    </>}
  </section>;
}

function StockRow({ product, keptInRestock, blocked, editBlocked, quantityRef, onAdjust, onQuantity, onEdit, onAlert }: {
  product: Product; keptInRestock: boolean; blocked: boolean; editBlocked: boolean; quantityRef: (node: HTMLButtonElement | null) => void;
  onAdjust: (change: number) => void; onQuantity: () => void; onEdit: () => void; onAlert: () => void;
}) {
  const name = productName(product);
  const status = stockStatus(product);
  const volume = measureOf(product) === "volume";
  const step = volume ? 100 : 1;
  const AlertIcon = product.minimum ? Bell : BellPlus;
  const alertLabel = product.minimum ? "Modificar aviso de stock" : "Añadir aviso de stock";
  return <article className="baby-panel baby-record baby-stock-row">
    <div className="baby-stock-head">
      <h3 className="min-w-0" aria-label={name}>
        <button type="button" className="baby-product-title baby-stock-title rounded-md hover:underline"
          disabled={editBlocked} data-return-focus={`stock-edit-${product.id}`} aria-haspopup="dialog" aria-label={`Editar producto: ${name}`} onClick={onEdit}>
          <ProductIcon product={product} /><span className="min-w-0">{name}</span>
        </button>
      </h3>
      <button type="button" className="baby-bell grid size-11 shrink-0 place-items-center rounded-xl hover:bg-muted disabled:opacity-40"
        data-enabled={!!product.minimum} disabled={editBlocked} data-return-focus={`stock-alert-${product.id}`} aria-haspopup="dialog" title={alertLabel} aria-label={`${alertLabel}: ${name}`} onClick={onAlert}>
        <AlertIcon size={17} aria-hidden="true" />
      </button>
    </div>
    <div className="baby-stock-meta">
      <div className="baby-stepper" role="group" aria-label={`${volume ? "Volumen" : "Unidades"} en casa: ${name}`} data-volume={volume || undefined}>
        <button type="button" disabled={blocked || !product.stock} onClick={() => onAdjust(-Math.min(product.stock, step))} aria-label={`Restar ${volume ? "hasta 100 ml" : "una unidad"}: ${name}`}><Minus size={16} aria-hidden="true" /></button>
        <button type="button" disabled={blocked} ref={quantityRef} onClick={onQuantity} aria-haspopup="dialog" aria-label={`Cambiar cantidad: ${name}`}><span className={product.stock >= 100000 ? "text-xs" : ""}>{volume ? quantityLabel(product.stock, product) : product.stock}</span></button>
        <button type="button" disabled={blocked || product.stock >= 1000000} onClick={() => onAdjust(Math.min(1000000 - product.stock, step))} aria-label={`Sumar ${volume ? "100 ml" : "una unidad"}: ${name}`}><Plus size={16} aria-hidden="true" /></button>
      </div>
      {status && <span className="baby-stock-badge" data-tone={product.stock ? "low" : "empty"}><CircleAlert size={13} className="shrink-0" aria-hidden="true" />{status}</span>}
      {!status && keptInRestock && <span className="baby-stock-badge bg-muted text-muted-foreground"><Check size={13} className="shrink-0" aria-hidden="true" />Repuesto</span>}
    </div>
  </article>;
}

function QuantityDialog({ product, onClose, onSave }: { product: Product; onClose: () => void; onSave: (value: number) => void }) {
  const id = useId();
  return <BabyDialog title="Cambiar cantidad" subtitle={productName(product)} icon={Package} closeLabel="Cancelar cantidad" onClose={onClose}
    footer={<button form={id} type="submit" className={`${primary} w-full`}>Guardar cantidad</button>}>
    <form id={id} className="space-y-2" onSubmit={event => {
      event.preventDefault();
      onSave(stockAmount(new FormData(event.currentTarget), "stock", product));
    }}>
      <Field title={measureOf(product) === "volume" ? "Cantidad actual (L)" : "Cantidad actual"}><StockAmountInput name="stock" value={product.stock} min={0} max={1000000} measure={product.measure} /></Field>
    </form>
  </BabyDialog>;
}

function UndoPurchaseForm({ product, offer, saving, error, onClose, onConfirm }: { product: Product; offer: Offer; saving: boolean; error: string; onClose: () => void; onConfirm: (count: number) => void }) {
  const id = useId();
  const recorded = offer.boughtUnits;
  const fullUndo = recorded !== undefined && recorded <= product.stock;
  return <BabyDialog title="Deshacer compra" subtitle={productName(product)} icon={RotateCcw} closeLabel="Volver sin guardar" onClose={onClose} closeDisabled={saving}
    footer={<button form={id} type="submit" className={`${primary} w-full`} disabled={saving}>{saving ? "Guardando…" : "Confirmar"}</button>}>
    <form id={id} className="space-y-2" onSubmit={event => {
    event.preventDefault();
    onConfirm(fullUndo ? recorded : stockAmount(new FormData(event.currentTarget), "withdraw", product, 0, Math.min(recorded ?? product.stock, product.stock)));
  }}>
    {fullUndo ? <p className="text-sm text-muted-foreground">Se quitarán <strong>{measureOf(product) === "volume" ? quantityLabel(recorded, product) : `${recorded} unidades`}</strong> del inventario. La oferta seguirá guardada.</p> : <>
      <p className="text-sm text-muted-foreground">{recorded === undefined ? "No se guardó la cantidad de esta compra." : `Se anotaron ${measureOf(product) === "volume" ? quantityLabel(recorded, product) : `${recorded} unidades`}, pero ahora quedan ${measureOf(product) === "volume" ? quantityLabel(product.stock, product) : product.stock}.`} Indica cuántas quieres quitar. Usa 0 para solo desmarcar la compra.</p>
      <Field title={measureOf(product) === "volume" ? "Cantidad a quitar (L)" : "Unidades a quitar"}><StockAmountInput name="withdraw" min={0} max={Math.min(recorded ?? product.stock, product.stock)} measure={product.measure} /></Field>
    </>}
    <EditorError error={error} />
    </form>
  </BabyDialog>;
}

function EditorError({ error }: { error: string }) {
  return error ? <p role="alert" className="rounded-lg bg-destructive/5 px-2 py-1 text-sm font-medium text-destructive">{error}</p> : null;
}

function StockAlertDialog({ product, saving, error, onClose, onSave }: {
  product: Product; saving: boolean; error: string; onClose: () => void; onSave: (count: number) => void;
}) {
  const id = useId();
  return <BabyDialog title="Aviso de stock" subtitle={productName(product)} closeLabel="Cerrar aviso" onClose={onClose} closeDisabled={saving}
    icon={Bell} tone="amber"
    footer={<div className="flex gap-2">
      {product.minimum > 0 && <button type="button" className={secondary} disabled={saving} onClick={() => onSave(0)}>Quitar aviso</button>}
      <button type="submit" form={id} className={`${primary} flex-1`} disabled={saving}>{saving ? "Guardando…" : "Guardar aviso"}</button>
    </div>}>
    <form id={id} className="space-y-2" onSubmit={event => {
      event.preventDefault();
      onSave(stockAmount(new FormData(event.currentTarget), "minimum", product, 1));
    }}>
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/6 p-2.5">
        <Field title={`Avisar al quedar (${priceUnit(product)})`}><StockAmountInput name="minimum" value={product.minimum || undefined} min={1} max={1000000} measure={product.measure} /></Field>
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
    icon={Trash2} tone="danger"
    footer={<div className="grid grid-cols-2 gap-2">
      <button type="button" className={secondary} onClick={onClose} disabled={saving}>Cancelar</button>
      <button type="button" className="baby-button baby-button-danger" onClick={onConfirm} disabled={saving}>{saving ? "Eliminando…" : "Eliminar"}</button>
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
  const initialAmounts = item ?? amounts;
  const initialUnits = initialAmounts ? units(initialAmounts) : undefined;
  const initialTotal = initialAmounts ? total(initialAmounts) : undefined;
  const [selected, setSelected] = useState(item?.productId || productId || (products.length === 1 && (!initialAmounts || measureOf(products[0]) === measureOf(initialAmounts)) ? products[0].id : products.length ? "" : newProductValue));
  const isNewProduct = selected === newProductValue;
  const selectedProduct = products.find(p => p.id === selected);
  const [unit, setUnit] = useState<QuantityUnit>(() => defaultQuantityUnit(initialAmounts ?? selectedProduct));
  const [quantity, setQuantity] = useState(initialUnits === undefined ? "" : quantityInputValue(initialUnits, unit));
  const [price, setPrice] = useState(initialTotal === undefined ? "" : String(initialTotal / 100).replace(".", ","));
  const measure = quantityMeasure(unit);
  const maxQuantity = maxOfferQuantity({ measure });
  const shopChoices = item && !shops.includes(item.shop) ? [item.shop, ...shops] : shops;
  const [shopChoice, setShopChoice] = useState(item ? String(shopChoices.indexOf(item.shop)) : shopChoices.length ? "" : "new");
  const isNewShop = shopChoice === "new";

  function changeUnit(next: QuantityUnit) {
    setQuantity(changeQuantityUnit(quantity, unit, next));
    setUnit(next);
  }
  function changeProduct(next: string) {
    const product = products.find(p => p.id === next);
    if (product && measureOf(product) !== measure) changeUnit(defaultQuantityUnit(product));
    setSelected(next);
  }
  const count = parseQuantity(quantity, unit, 1, Math.max(maxQuantity, initialUnits && measureOf(initialAmounts) === measure ? initialUnits : 0));
  const amount = /^\d{1,6}([.,]\d{1,2})?$/.test(price.trim()) ? Math.round(Number(price.replace(",", ".")) * 100) : NaN;
  const keepPacking = initialAmounts && measureOf(initialAmounts) === measure && count === initialUnits;
  const keepPrice = initialAmounts && amount === initialTotal;
  const shown: OfferAmounts = {
    ...(measure === "volume" ? { measure } : {}),
    packs: keepPacking ? initialAmounts.packs : 1,
    unitsPerPack: keepPacking ? initialAmounts.unitsPerPack : count,
    freeUnits: keepPacking ? initialAmounts.freeUnits : 0,
    price: keepPrice ? initialAmounts.price : amount,
    shipping: keepPrice ? initialAmounts.shipping : 0,
  };
  const invalidQuantity = !!quantity && (!Number.isFinite(count) || shown.unitsPerPack > maxQuantity);
  const invalidPrice = !!price && (!Number.isFinite(amount) || amount > 10000000);
  const hasPrice = !invalidQuantity && !invalidPrice && Number.isFinite(count) && count > 0 && Number.isFinite(amount);

  function read(data: FormData): Offer {
    const date = asText(data, "date");
    const choice = asText(data, "shopChoice");
    const shop = isNewShop ? asText(data, "shop") : choice ? shopChoices[Number(choice)] ?? "" : "";
    return {
      ...shown,
      id: item?.id || "draft", productId: asText(data, "productId"), shop,
      date, until: item?.until && item.until >= date ? item.until : "", url: item?.url ?? "",
      gift: item?.gift ?? "", terms: item?.terms ?? "", regular: item?.regular ?? false,
      bought: item?.bought ?? false, boughtUnits: item?.boughtUnits, historical: item?.historical,
    };
  }

  return <BabyDialog title={item ? "Editar oferta" : "Nueva oferta"} closeLabel="Volver sin guardar" onClose={onClose} closeDisabled={saving} fixed
    icon={Tag}
    footer={<div className="flex items-center justify-between gap-2">
      <output className="min-w-0 px-1 text-[11px] font-medium text-muted-foreground" aria-live="polite">
        <span className="block">Precio por {priceBasis({ measure })}</span>
        <strong className="block truncate text-base font-black tabular-nums text-primary">{hasPrice ? `${euros(unitCost(shown), 4)} / ${priceUnit(shown)}` : "—"}</strong>
      </output>
      <button form={id} type="submit" className={`${primary} shrink-0`} disabled={saving || !hasPrice}>{saving ? "Guardando…" : "Guardar oferta"}</button>
    </div>}>
    <form id={id} className="space-y-2.5" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const offer = read(data);
      if (!offer.shop || !hasPrice || (selectedProduct && measureOf(selectedProduct) !== measure)) return;
      onSave({ ...offer, id: item?.id || crypto.randomUUID() }, isNewShop, isNewProduct ? asText(data, "productName") : undefined);
    }}>
      <EditorError error={error} />
      <div className="grid gap-2">
        <Field title="Fecha">
          <span className="baby-date-field flex min-h-11 w-full min-w-0 items-center rounded-xl border border-border bg-background px-2 focus-within:ring-2 focus-within:ring-ring">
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
          <select className={`${field} truncate px-2`} name="productId" value={selected} disabled={item?.bought} onChange={event => changeProduct(event.target.value)} required>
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
        <Field title="Precio total (€)"><input className={field} name="price" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="0,00" required value={price} onChange={event => setPrice(event.target.value)} /></Field>
        <QuantityField value={quantity} unit={unit} measure={selectedProduct ? measureOf(selectedProduct) : undefined} onChange={setQuantity} onUnitChange={changeUnit} />
      </div>
      {invalidQuantity && <p role="alert" className="text-sm text-destructive">Introduce una cantidad válida ({measure === "volume" ? "hasta 1.000 L" : "hasta 10.000 unidades"}).</p>}
      {invalidPrice && <p role="alert" className="text-sm text-destructive">Introduce un precio válido de hasta 100.000 €.</p>}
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

function OfferHistory({ offers, products, onOpen }: { offers: Offer[]; products: ReadonlyMap<string, Product>; onOpen: (id: string) => void }) {
  const dates = new Map<string, Offer[]>();
  for (const offer of offers) {
    const group = dates.get(offer.date);
    if (group) group.push(offer);
    else dates.set(offer.date, [offer]);
  }

  return <div className="baby-offer-feed" role="group" aria-label="Historial de ofertas">
    <div className="baby-offer-caption baby-pinned-caption"><BabySectionHeading count={offers.length}>Ofertas guardadas</BabySectionHeading></div>
    {[...dates].map(([date, group]) => <section key={date} className="baby-offer-day">
      <h3 className="baby-offer-day-heading">
        {date ? <time dateTime={date}>{dateLabel(date)}</time> : "Sin fecha"}
      </h3>
      <div className="baby-offer-day-rows">
        {group.map(offer => <OfferRow key={offer.id} offer={offer} product={products.get(offer.productId)!} onOpen={() => onOpen(offer.id)} />)}
      </div>
    </section>)}
  </div>;
}

function OfferRow({ offer, product, onOpen }: { offer: Offer; product: Product; onOpen: () => void }) {
  const name = productName(product);
  return <article>
    <button type="button" id={`baby-offer-${offer.id}`} data-return-focus={`offer-${offer.id}`}
      className="baby-panel baby-record baby-offer-row"
      aria-haspopup="dialog" aria-label={`Ver oferta: ${offer.shop}, ${name}, ${euros(unitCost(offer), 4)} por ${priceBasis(offer)}, ${dateLabel(offer.date)}${offer.bought ? ", compra registrada" : ""}`} onClick={onOpen}>
      <ProductIcon product={product} />
      <span className="baby-offer-info">
        <span className="baby-offer-title">
          <span className="min-w-0 wrap-anywhere">{name}</span>
          {offer.bought && <Check size={14} className="shrink-0 baby-positive" aria-hidden="true" />}
        </span>
        <span className="baby-offer-meta">
          <span className="baby-offer-price"><strong>{euros(unitCost(offer), 4)}</strong><span>/{priceUnit(offer)}</span></span>
          <span className="baby-offer-shop">{offer.shop}</span>
        </span>
      </span>
      <span className="baby-offer-arrow" aria-hidden="true"><ChevronRight size={15} /></span>
    </button>
  </article>;
}

function OfferDetail({ offer, product, offers, disabled, onClose, onEdit, onRemove, onPurchase }: {
  offer: Offer; product: Product; offers: Offer[]; disabled: boolean; onClose: () => void; onEdit: () => void; onRemove: () => void; onPurchase: () => void;
}) {
  const ref = estimate(offer, offers);
  const PurchaseIcon = offer.bought ? RotateCcw : ShoppingBag;
  const canPurchase = offer.bought || !product.archived;
  return <BabyDialog title={productName(product)} subtitle={`${offer.shop} · ${dateLabel(offer.date)}`} icon={Tag}
    closeLabel="Cerrar oferta" onClose={onClose}
    footer={<div className="flex flex-wrap items-center gap-2">
      {canPurchase && <button type="button" className={`${primary} flex-1`} disabled={disabled} onClick={onPurchase}>
        <PurchaseIcon size={16} className="shrink-0" aria-hidden="true" />{offer.bought ? "Deshacer compra" : "Registrar compra"}
      </button>}
      <button type="button" className={canPurchase ? "baby-icon-button" : `${secondary} flex-1`} disabled={disabled} onClick={onEdit}
        aria-label={`Editar oferta: ${offer.shop}`} title="Editar oferta"><Pencil size={16} aria-hidden="true" />{!canPurchase && "Editar"}</button>
      <button type="button" className="baby-icon-button baby-icon-danger" disabled={disabled}
        onClick={onRemove} aria-label={`Eliminar oferta: ${offer.shop}`}><Trash2 size={16} aria-hidden="true" /></button>
    </div>}>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/8 px-3 py-2">
      <span className="text-xs font-semibold text-muted-foreground">Precio por {priceBasis(offer)}</span>
      <strong className="text-2xl font-black tabular-nums text-primary">{euros(unitCost(offer), 4)}{measureOf(offer) === "volume" ? " / L" : ""}</strong>
    </div>
    <div className="mt-2"><BabyMetricPair>
      <div className="baby-metric"><dt className="text-xs text-muted-foreground">Precio total</dt><dd className="wrap-anywhere text-sm font-bold tabular-nums">{euros(total(offer))}</dd></div>
      <div className="baby-metric"><dt className="text-xs text-muted-foreground">{measureOf(offer) === "volume" ? "Cantidad" : "Unidades"}</dt><dd className="text-sm font-bold tabular-nums">{measureOf(offer) === "volume" ? quantityLabel(units(offer), offer) : units(offer)}</dd></div>
    </BabyMetricPair></div>
    {(offer.terms || offer.gift) && <div className="mt-2 rounded-xl border border-border bg-muted/25 px-2.5 py-1.5 text-xs">
      <p className="font-semibold">Comentario</p>
      <p className="wrap-anywhere text-muted-foreground">{[offer.terms, offer.gift].filter(Boolean).join(" · ")}</p>
    </div>}
    {(ref || offer.bought) && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
      {ref && <p className={`text-xs font-semibold ${(ref.change ?? 0) <= -1 ? "baby-positive" : "text-muted-foreground"}`}>{comparisonText(ref).split(" · ")[0]}</p>}
      {offer.bought && <p className="flex items-center gap-1 text-xs font-bold text-primary"><Check size={13} aria-hidden="true" />{offer.boughtUnits === undefined ? "Compra registrada" : `Compradas: ${quantityLabel(offer.boughtUnits, offer)}`}</p>}
    </div>}
  </BabyDialog>;
}
