"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, BarChart3, Bell, Calculator, Check, ChevronDown, Minus, Package, Pencil, Plus, RotateCcw, ShoppingBag, Store, Tag, Trash2, X } from "lucide-react";
import { dateLabel, emptyInventory, estimate, euros, productName, registerShop, removeOffer, removeProduct, shopOptions, stockStatus, today, total, undoPurchase, unitCost, units, type Inventory, type Offer, type OfferAmounts, type Product } from "./model";

import { PriceCalculator } from "./PriceCalculator";
import { OfferCharts } from "./OfferCharts";
import { InventoryEmpty, ProductIcon } from "./InventoryVisuals";

const endpoint = "/api/baby-inventory";
const field = "min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50";
const compactForm = "space-y-2 p-3";
const surface = "rounded-2xl border border-border bg-card";
const label = "flex min-w-0 flex-col justify-end gap-1 text-sm font-semibold";

type Editor = { kind: "shops" } | { kind: "product"; item?: Product; nextOffer?: OfferAmounts; continueToOffer?: boolean } | { kind: "offer"; item?: Offer; productId?: string; amounts?: OfferAmounts } | { kind: "purchase"; item: Offer } | { kind: "minimum" | "remove"; item: Product } | { kind: "undo" | "removeOffer"; item: Offer };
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
  const [expandedOffer, setExpandedOffer] = useState<string | null>(null);
  const [quantityEditing, setQuantityEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const returnTarget = useRef<{ y: number; tab: typeof tab; key: string | null } | null>(null);
  const stockButtons = useRef(new Map<string, HTMLButtonElement>());


  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal, cache: "no-store" }).then(async r => {
      if (!r.ok) throw Error();
      const data: Inventory = await r.json();
      setInventory(data);
    }).catch(() => { if (!controller.signal.aborted) setLoadFailed(true); }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [loadVersion]);
  useEffect(() => { if (editor) heading.current?.focus(); }, [editor]);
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

  function open(next: Editor) {
    if (!editor) returnTarget.current = {
      y: window.scrollY, tab, key: document.activeElement instanceof HTMLElement ? document.activeElement.dataset.returnFocus ?? null : null,
    };
    setQuantityEditing(null); setError(""); setNotice(""); setEditor(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function save(next: Inventory, message: string, nextTab?: "stock" | "offers", followup?: Editor) {
    if (lock.current) return;
    lock.current = true; setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo guardar.");
      setInventory(result); setNotice(message); setEditor(followup ?? null);
      if (quantityEditing) {
        setQuantityEditing(null);
        requestAnimationFrame(() => stockButtons.current.get(quantityEditing)?.focus({ preventScroll: true }));
      }
      if (nextTab) setTab(nextTab);
      if (editor && !followup) returnToList(nextTab ?? tab);
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "No se pudo conectar. Inténtalo otra vez.");
    } finally { lock.current = false; setSaving(false); }
  }
  function changeStock(product: Product, change: number) {
    const next = product.stock + change;
    if (!Number.isInteger(next) || next < 0 || next > 1000000) { setError("Esa cantidad dejaría el inventario fuera de rango."); return; }
    void save({ ...inventory, products: inventory.products.map(p => p.id === product.id ? { ...p, stock: next } : p) }, "");
  }

  const activeProducts = inventory.products.filter(p => !p.archived);
  const productById = new Map(inventory.products.map(p => [p.id, p]));
  const shops = shopOptions(inventory);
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
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setExpandedOffer(null); setQuantityEditing(null); setError(""); setNotice(""); }}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] leading-tight font-bold sm:flex-row sm:gap-2 sm:text-sm ${tab === id ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}>
              <Icon size={15} className="shrink-0" aria-hidden="true" />{text}
            </button>)}
        </nav>
        <button ref={calculatorButton} data-return-focus="calculator" className={`${secondary} w-11 border-primary/25 bg-primary/5 px-2 text-primary min-[360px]:w-auto`} type="button" onClick={() => setCalculatorOpen(true)} aria-haspopup="dialog" aria-label="Calculadora de precio unitario">
          <Calculator size={18} aria-hidden="true" /><span className="hidden min-[360px]:inline">Calcular</span>
        </button>
      </div>
      {calculatorOpen && <PriceCalculator products={activeProducts} offers={inventory.offers} canRecord={!loading && !loadFailed && !saving} onClose={closeCalculator} onRecord={(amounts, productId) => {
        setCalculatorOpen(false);
        if (activeProducts.length) open({ kind: "offer", amounts, productId });
        else open({ kind: "product", nextOffer: amounts });
      }} />}
    </>}
    {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-40 flex justify-center px-3">
      {notice && <p className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium shadow-md"><Check size={16} className="shrink-0 text-primary" aria-hidden="true" />{notice}</p>}
    </div>
    {loading ? <p role="status" className="p-3 text-sm text-muted-foreground">Cargando tus datos…</p> : loadFailed ? <div className={`${surface} ${compactForm}`}>
      <p role="alert">No se pudo cargar el inventario.</p><button className={secondary} onClick={() => { setLoading(true); setLoadFailed(false); setLoadVersion(v => v + 1); }}>Reintentar</button>
    </div> : editor ? <>
      <div className="flex items-center gap-2">
        <button type="button" className={secondary} aria-label="Volver sin guardar" disabled={saving} onClick={() => { setEditor(null); setError(""); returnToList(); }}><ArrowLeft size={17} aria-hidden="true" />Volver</button>
        <h1 ref={heading} tabIndex={-1} className="text-xl font-bold">
          {editor.kind === "shops" ? "Tiendas" : editor.kind === "product" ? editor.item ? "Editar producto" : "Nuevo producto" : editor.kind === "purchase" ? "Registrar compra" : editor.kind === "minimum" ? "Aviso de stock" : editor.kind === "remove" ? "Eliminar producto" : editor.kind === "undo" ? "Deshacer compra" : editor.kind === "removeOffer" ? "Eliminar oferta" : editor.kind === "offer" && editor.item ? "Editar oferta" : "Nueva oferta"}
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
      {editor.kind === "minimum" && <form className={`${surface} ${compactForm}`} onSubmit={event => {
        event.preventDefault();
        const minimum = asNumber(new FormData(event.currentTarget), "minimum");
        if (!Number.isInteger(minimum) || minimum < 0 || minimum > 1000000) { setError("Revisa el mínimo de unidades."); return; }
        void save({ ...inventory, products: inventory.products.map(p => p.id === editor.item.id ? { ...p, minimum } : p) }, "Aviso guardado.", "stock");
      }}>
        <p className="font-bold">{productName(editor.item)}</p>
        <Field title="Avisar al quedar (ud.)">{number("minimum", editor.item.minimum, 0, 1000000, true)}</Field>
        <button className={primary} disabled={saving}>Guardar aviso</button>
      </form>}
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
        <h2 className="text-sm font-bold">Lo que tienes</h2>
        <button className={primary} data-return-focus="new-product" onClick={() => open({ kind: "product" })}><Plus size={16} aria-hidden="true" />Añadir producto</button>
      </div> : <InventoryEmpty mode="stock" action={<button className={primary} data-return-focus="new-product" onClick={() => open({ kind: "product" })}><Plus size={16} aria-hidden="true" />Añadir producto</button>} />}
      {activeProducts.length > 0 && <div className={`${surface} divide-y divide-border`}>
            {activeProducts.map(p => {
              const status = stockStatus(p);
              return <article key={p.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-2.5 pt-1.5">
                <h4 className="flex min-w-0 items-center gap-1.5 text-sm font-bold leading-tight"><ProductIcon product={p} /><span className="min-w-0 break-words">{productName(p)}</span></h4>
                <div className="row-span-2 inline-flex items-center overflow-hidden rounded-xl border border-border bg-background" role="group" aria-label={`Unidades en casa: ${productName(p)}`}>
                  <button type="button" className="grid size-11 place-items-center disabled:opacity-40" disabled={saving || quantityEditing === p.id || !p.stock} onClick={() => changeStock(p, -1)} aria-label={`Restar una unidad: ${productName(p)}`}><Minus size={17} aria-hidden="true" /></button>
                  <button type="button" className="grid min-h-11 min-w-11 place-content-center border-x border-border bg-primary/5 px-1.5 text-primary disabled:opacity-40" disabled={saving} ref={node => { if (node) stockButtons.current.set(p.id, node); else stockButtons.current.delete(p.id); }} onClick={() => { setError(""); setQuantityEditing(id => id === p.id ? null : p.id); }} aria-expanded={quantityEditing === p.id} aria-label={`Cambiar cantidad: ${productName(p)}`}>
                    <strong className="text-base font-black leading-4 tabular-nums">{p.stock}</strong><span className="mt-0.5 flex items-center justify-center gap-0.5 text-[10px] font-semibold"><Pencil size={9} aria-hidden="true" /> ud.</span>
                  </button>
                  <button type="button" className="grid size-11 place-items-center text-primary disabled:opacity-40" disabled={saving || quantityEditing === p.id || p.stock >= 1000000} onClick={() => changeStock(p, 1)} aria-label={`Sumar una unidad: ${productName(p)}`}><Plus size={17} aria-hidden="true" /></button>
                </div>
                <div className="flex min-w-0 items-center gap-1">
                  <button type="button" className={`flex min-h-11 min-w-11 items-center gap-1 rounded-md text-left text-xs font-semibold ${status ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground"}`} onClick={() => open({ kind: "minimum", item: p })} data-return-focus={`stock-warning-${p.id}`} aria-label={`Editar aviso de stock: ${productName(p)}`}>
                    <Bell size={13} className="shrink-0" aria-hidden="true" /><span>{status ? <strong>{status}</strong> : "Aviso"}</span>
                  </button>
                  <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground" data-return-focus={`stock-edit-${p.id}`} aria-label={`Editar producto: ${productName(p)}`} onClick={() => open({ kind: "product", item: p })}><Pencil size={14} aria-hidden="true" /></button>
                </div>
                {quantityEditing === p.id && <form className="col-span-2 mb-2 flex min-w-0 items-end gap-1.5 rounded-xl bg-muted/45 p-2" onSubmit={event => {
                  event.preventDefault();
                  const stock = asNumber(new FormData(event.currentTarget), "stock");
                  if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) { setError("Revisa las unidades."); return; }
                  changeStock(p, stock - p.stock);
                }}>
                  <label className="min-w-0 flex-1 text-xs font-semibold">Cantidad actual
                    <input className={`${field} mt-0.5`} name="stock" type="number" inputMode="numeric" min={0} max={1000000} defaultValue={p.stock} step={1} required autoFocus />
                  </label>
                  <button className={primary} disabled={saving}>Guardar cantidad</button>
                  <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-background" disabled={saving} aria-label="Cancelar cantidad" onClick={() => {
                    setQuantityEditing(null);
                    requestAnimationFrame(() => stockButtons.current.get(p.id)?.focus({ preventScroll: true }));
                  }}><X size={17} aria-hidden="true" /></button>
                </form>}
              </article>;
            })}
      </div>}
    </> : tab === "charts" ? <OfferCharts offers={inventory.offers} products={inventory.products} onNewOffer={newOffer} /> : <>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={secondary} data-return-focus="shops" onClick={() => open({ kind: "shops" })}><Store size={16} aria-hidden="true" />Tiendas</button>
        <button type="button" className={primary} data-return-focus="new-offer" onClick={newOffer}><Plus size={16} aria-hidden="true" />Nueva oferta</button>
      </div>
      {offers.length === 0 && <div className={`${surface} flex items-center gap-3 p-3`}>
        <Tag size={20} className="shrink-0 text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground"><strong className="block text-foreground">Aún no hay ofertas</strong>Guarda un precio para compararlo la próxima vez.</p>
      </div>}
      {offers.length > 0 && <div className={`${surface} divide-y divide-border`} aria-label="Historial de ofertas">
        {offers.map(offer => <OfferRow key={offer.id} offer={offer} product={productById.get(offer.productId)!} offers={inventory.offers}
          expanded={expandedOffer === offer.id} onToggle={() => setExpandedOffer(id => id === offer.id ? null : offer.id)}
          onEdit={() => open({ kind: "offer", item: offer })} onRemove={() => open({ kind: "removeOffer", item: offer })} onPurchase={() => open({ kind: offer.bought ? "undo" : "purchase", item: offer })} />)}
      </div>}
    </>}
  </section>;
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
    const name = asText(new FormData(event.currentTarget), "name");
    if (name) onSave(item ? { ...item, name } : { id: crypto.randomUUID(), name, category: "Productos", size: "", stock: 0, minimum: 0 });
  }}>
    <Field title="Nombre del producto"><input className={field} name="name" required maxLength={90} defaultValue={item?.name} placeholder="Ej. Pañales, toallitas…" /></Field>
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

function OfferRow({ offer, product, offers, expanded, onToggle, onEdit, onRemove, onPurchase }: {
  offer: Offer;
  product: Product;
  offers: Offer[];
  expanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onPurchase: () => void;
}) {
  const ref = expanded ? estimate(offer, offers) : null;
  const detailsId = `offer-details-${offer.id}`;
  const name = productName(product);
  const PurchaseIcon = offer.bought ? RotateCcw : ShoppingBag;
  return <article>
    <button type="button" className={`grid min-h-12 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1.5 rounded-lg px-2.5 py-1 text-left hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-3 ${expanded ? "bg-muted/35" : ""}`}
      aria-expanded={expanded} aria-controls={detailsId} aria-label={`Ver oferta: ${offer.shop}, ${name}, ${euros(unitCost(offer), 4)} por unidad`} onClick={onToggle}>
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
      <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-muted-foreground ${expanded ? "rotate-180" : ""}`} />
    </button>
    <div id={detailsId} hidden={!expanded} className="border-t border-border/70 bg-muted/20 px-2.5 pt-1.5 sm:px-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="text-xs font-semibold tabular-nums">{euros(total(offer))} · {units(offer)} ud.</p>
        {ref && <p className={`text-xs font-semibold ${(ref.change ?? 0) <= -1 ? "text-emerald-700 dark:text-emerald-300" : (ref.change ?? 0) >= 1 ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground"}`}>
          {comparisonText(ref).split(" · ")[0]}
        </p>}
        {offer.bought && <p className="text-xs font-bold text-primary">{offer.boughtUnits === undefined ? "Compra registrada" : `Compradas: ${offer.boughtUnits} ud.`}</p>}
      </div>
      <div className="flex min-w-0 items-center gap-1">
        {(offer.bought || !product.archived) && <button type="button" className="flex min-h-11 items-center gap-1 rounded-md px-1 text-xs font-semibold text-primary" onClick={onPurchase} data-return-focus={`offer-purchase-${offer.id}`}>
          <PurchaseIcon size={14} className="shrink-0" aria-hidden="true" />{offer.bought ? "Deshacer compra" : "Registrar compra"}
        </button>}
        <button type="button" className="ml-auto flex min-h-11 min-w-11 items-center gap-1 rounded-md px-1 text-xs font-semibold text-primary" onClick={onEdit} aria-label={`Editar oferta: ${offer.shop}`} data-return-focus={`offer-edit-${offer.id}`}><Pencil size={14} aria-hidden="true" />Editar</button>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-destructive" onClick={onRemove} aria-label={`Eliminar oferta: ${offer.shop}`} data-return-focus={`offer-remove-${offer.id}`}><Trash2 size={16} aria-hidden="true" /></button>
      </div>
    </div>
  </article>;
}
