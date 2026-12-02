import { useMemo, useState } from "react";
import Drawer from "./components/Drawer";
import Icon from "./components/Icon";
import PhotoUploader from "./components/PhotoUploader";
import { useSeller } from "./SellerContext";
import { peso, stockState } from "./sellerData";
import "./SellerInventory.css";

const FILTERS = [
  ["all", "All"], ["active", "In stock"], ["pending", "Pending approval"], ["rejected", "Rejected"], ["low", "Low stock"], ["out", "Out of stock"],
];
const CATEGORIES = [
  "Health & Wellness",
  "Beauty & Personal Care",
  "Fashion & Apparel",
  "Home & Living",
  "Home Improvement & Hardware",
  "Home Appliances & Electronics",
  "Electronics & Gadgets",
  "Automotive & Motorcycle",
  "Food & Grocery",
];
const MAX_VARIANTS = 20;
const STATE = {
  active: ["In stock", ""], pending: ["Pending approval", "sl-badge--warn"], rejected: ["Rejected", "sl-badge--bad"], low: ["Low stock", "sl-badge--warn"], out: ["Out of stock", "sl-badge--bad"],
};
const EMPTY = { id: null, name: "", category: "", variants: [], sku: "", price: "", stock: "0", description: "", status: "active", images: [] };
const createSku = () => `PRD-${Date.now()}`;
const createEmptyProduct = () => ({ ...EMPTY, sku: createSku() });
const parseVolumeMl = (value) => {
  const numericValue = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(numericValue) && numericValue > 0) return numericValue;
  if (typeof value !== "string") return "";
  const match = value.match(/(\d+(?:\.\d+)?)/);
  const parsedValue = match ? Number(match[1]) : "";
  return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : "";
};
const createVariantRow = (variant = {}) => ({
  id: `variant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  name: variant.name || "",
  size: variant.size || "",
  color: variant.color || "",
  volumeMl: parseVolumeMl(variant.volumeMl ?? variant.volumeML)
    ? String(parseVolumeMl(variant.volumeMl ?? variant.volumeML))
    : "",
});
const getProductVariants = (product) => {
  const rawVariants = product.variants;
  const legacyVariantNames = { size: "Size", color: "Color", volume: "Volume", volumeml: "Volume" };
  const isLegacyVariantMap = rawVariants
    && typeof rawVariants === "object"
    && !Array.isArray(rawVariants)
    && Object.keys(rawVariants).length > 0
    && Object.keys(rawVariants).every((key) => Object.hasOwn(legacyVariantNames, key.toLowerCase()));
  const savedVariants = Array.isArray(rawVariants)
    ? rawVariants
    : isLegacyVariantMap
      ? Object.entries(rawVariants).map(([key, value]) => ({ name: legacyVariantNames[key.toLowerCase()], value }))
      : rawVariants && typeof rawVariants === "object"
        ? (typeof rawVariants.name === "string" || typeof rawVariants.variantName === "string"
          ? [rawVariants]
          : Object.values(rawVariants).filter((variant) => variant && typeof variant === "object"))
        : [];
  if (savedVariants.some((variant) => typeof variant?.value === "string")) {
    const size = savedVariants.find((variant) => variant?.name === "Size")?.value || product.size || "";
    const color = savedVariants.find((variant) => variant?.name === "Color")?.value || product.color || "";
    const volumeText = savedVariants.find((variant) => variant?.name === "Volume")?.value;
    const volumeMatch = typeof volumeText === "string" ? volumeText.match(/(\d+(?:\.\d+)?)/) : null;
    const volumeMl = parseVolumeMl(product.volumeMl ?? product.volumeML)
      || parseVolumeMl(volumeText)
      || volumeMatch?.[1]
      || "";
    return size || color || volumeMl ? [{ name: "Standard", size, color, volumeMl }] : [];
  }
  if (savedVariants.length) {
    return savedVariants
      .filter((variant) => typeof variant?.name === "string" || typeof variant?.variantName === "string")
      .map((variant) => ({
        name: variant.name || variant.variantName,
        size: typeof variant.size === "string" ? variant.size : "",
        color: typeof variant.color === "string" ? variant.color : "",
        volumeMl: parseVolumeMl(variant.volumeMl ?? variant.volumeML),
      }));
  }

  const size = typeof product.size === "string" ? product.size : "";
  const color = typeof product.color === "string" ? product.color : "";
  const volumeMl = parseVolumeMl(product.volumeMl ?? product.volumeML);
  return size || color || volumeMl ? [{ name: "Standard", size, color, volumeMl }] : [];
};
const SELLER_MARKUP = 0.15;
const withSellerMarkup = (basePrice) =>
  Math.round((Number(basePrice) * (1 + SELLER_MARKUP) + Number.EPSILON) * 100) / 100;
const variantErrorKey = (id, field) => `variant-${id}-${field}`;

// Defined outside the page component so inputs keep focus while typing.
function Field({ label, error, wide, children }) {
  return (
    <label className={`sl-field ${wide ? "is-wide" : ""} ${error ? "has-error" : ""}`}>
      {label}
      {children}
      {error && <span className="sl-field__error">{error}</span>}
    </label>
  );
}

// autoOpenAdd: lets dashboard shortcuts ("Add product", "Publish listing") land on the open form.
export default function SellerInventory({ autoOpenAdd = false }) {
  const { products, saveProduct, setProductVisibility, removeProduct, adjustStock, notify } = useSeller();
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("newest");
  const [form, setForm] = useState(() => (autoOpenAdd ? createEmptyProduct() : null));
  const [errors, setErrors] = useState({});
  const [toDelete, setToDelete] = useState(null);
  const [publishConfirm, setPublishConfirm] = useState(null);
  const [publishPhase, setPublishPhase] = useState(null);
  const [visibilitySavingId, setVisibilitySavingId] = useState(null);
  const [visibilityErrors, setVisibilityErrors] = useState({});
  const [visibilityPhase, setVisibilityPhase] = useState(null);

  const counts = useMemo(() => {
    const c = { all: products.length, active: 0, pending: 0, rejected: 0, low: 0, out: 0 };
    products.forEach((p) => c[stockState(p)]++);
    return c;
  }, [products]);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = products.filter(
      (p) =>
        (filter === "all" || stockState(p) === filter) &&
        (!term || [p.name, p.sku, p.category, p.type].some((v) => typeof v === "string" && v.toLowerCase().includes(term)))
    );
    const by = {
      "price-high": (a, b) => b.price - a.price,
      "price-low": (a, b) => a.price - b.price,
      "stock-low": (a, b) => a.stock - b.stock,
      name: (a, b) => a.name.localeCompare(b.name),
    }[sort];
    return by ? [...list].sort(by) : list;
  }, [products, filter, q, sort]);

  const openForm = (p) => {
    if (["pending", "rejected"].includes(p?.approvalStatus)) return;
    setErrors({});
    setForm(p ? {
      ...p,
      category: typeof p.category === "string" ? p.category : "",
      variants: getProductVariants(p).map(createVariantRow),
      sku: p.sku || createSku(),
      price: String(p.basePrice ?? p.price),
      stock: String(p.stock),
      images: p.images || [],
    } : createEmptyProduct());
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const updateVariant = (id, field, value) => {
    setForm((current) => ({
      ...current,
      variants: current.variants.map((variant) =>
        variant.id === id ? { ...variant, [field]: value } : variant
      ),
    }));
    setErrors((current) => ({ ...current, [variantErrorKey(id, field)]: undefined }));
  };
  const toggleProductVisibility = async (product) => {
    const nextStatus = product.status === "inactive" ? "active" : "inactive";
    setVisibilitySavingId(product.id);
    setVisibilityPhase({ phase: "loading", status: nextStatus, productName: product.name });
    setVisibilityErrors((current) => ({ ...current, [product.id]: "" }));
    try {
      await setProductVisibility(product.id, nextStatus);
      setVisibilityPhase({ phase: "success", status: nextStatus, productName: product.name });
      window.setTimeout(() => setVisibilityPhase(null), 1800);
    } catch (error) {
      setVisibilityPhase(null);
      setVisibilityErrors((current) => ({
        ...current,
        [product.id]: error?.message || "Marketplace visibility could not be updated.",
      }));
    } finally {
      setVisibilitySavingId(null);
    }
  };

  const validateSubmission = () => {
    const err = {};
    if (!form.name.trim()) err.name = "Enter a product name.";
    if (!(Number(form.price) > 0)) err.price = "Enter a price above ₱0.";
    form.variants.forEach((variant) => {
      if (!variant.name.trim()) err[variantErrorKey(variant.id, "name")] = "Enter a variant name.";
      if (variant.name.length > 80) err[variantErrorKey(variant.id, "name")] = "Variant names must be 80 characters or fewer.";
      if (variant.size.length > 120) err[variantErrorKey(variant.id, "size")] = "Size must be 120 characters or fewer.";
      if (variant.color.length > 120) err[variantErrorKey(variant.id, "color")] = "Color must be 120 characters or fewer.";
      if (variant.volumeMl !== "" && !(Number(variant.volumeMl) > 0)) {
        err[variantErrorKey(variant.id, "volumeMl")] = "Enter a volume above 0 mL.";
      }
    });
    if (form.images.length === 0) err.images = "Add at least one photo to submit this product for approval.";
    setErrors(err);
    return Object.keys(err).length === 0;
  };

  const submit = async () => {
    if (!validateSubmission()) return false;
    const isNew = !form.id;
    const basePrice = Number(form.price);
    const displayPrice = withSellerMarkup(basePrice);
    const firstVariant = form.variants[0];
    try {
      await saveProduct({
        ...form,
        id: form.id || `p${Date.now()}`,
        sku: form.sku.trim() || createSku(),
        name: form.name.trim(),
        category: form.category.trim(),
        variants: form.variants.map(({ name, size, color, volumeMl }) => ({
          name: name.trim(),
          size: size.trim(),
          color: color.trim(),
          volumeMl: volumeMl === "" ? null : Number(volumeMl),
        })),
        size: firstVariant?.size || "",
        color: firstVariant?.color || "",
        volumeMl: firstVariant?.volumeMl ? Number(firstVariant.volumeMl) : null,
        basePrice,
        price: displayPrice,
        stock: form.id ? Number(form.stock) : 0,
        status: "active",
        approvalStatus: "pending",
      });
      notify(isNew
        ? "Product submitted for admin approval"
        : "Product changes updated and sent for admin approval");
      setForm(null);
      return true;
    } catch {
      return false;
    }
  };

  const openPublishConfirm = () => {
    if (validateSubmission()) setPublishConfirm({ type: "form", isEdit: Boolean(form?.id) });
  };

  const confirmPublish = async () => {
    const action = publishConfirm;
    setPublishConfirm(null);
    const isEdit = action?.isEdit === true;
    setPublishPhase(isEdit ? "updating" : "loading");
    const saved = action?.type === "form" && await submit();

    if (!saved) {
      setPublishPhase(null);
      notify(isEdit ? "Could not update product" : "Could not publish product");
      return;
    }

    setPublishPhase(isEdit ? "updated" : "success");
    window.setTimeout(() => setPublishPhase(null), 1800);
  };

  const confirmDelete = async () => {
    if (toDelete?.approvalStatus === "pending") return;
    try {
      await removeProduct(toDelete.id);
      notify("Product and images deleted");
      setToDelete(null);
    } catch (error) {
      console.error("Failed to delete seller product:", error);
      notify(error?.message || "Could not delete product.");
    }
  };

  const text = (k, extra) => <input className="sl-input" value={form[k]} onChange={set(k)} {...extra} />;

  return (
    <div className="sl-page inv-page">
      <div className="sl-page-head">
        <div>
          <p className="sl-kicker">Product management</p>
          <h1>Inventory</h1>
          <p>{counts.all} products · {counts.low + counts.out} need restocking</p>
        </div>
        <button className="sl-btn sl-btn--primary" onClick={() => openForm()}>
          <Icon name="add" size={18} /> Add product
        </button>
      </div>

      <div className="sl-toolbar">
        <div className="sl-tabs" role="tablist">
          {FILTERS.map(([key, label]) => (
            <button key={key} role="tab" aria-selected={filter === key} className={`sl-tab ${filter === key ? "is-active" : ""}`} onClick={() => setFilter(key)}>
              {label} <span>{counts[key]}</span>
            </button>
          ))}
        </div>
        <div className="inv-tools">
          <div className="sl-search">
            <Icon name="search" size={16} />
            <input className="sl-input" placeholder="Search name, SKU or category" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search inventory" />
          </div>
          <select className="sl-select inv-sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort products">
            <option value="newest">Newest first</option>
            <option value="name">Name A–Z</option>
            <option value="price-high">Price: high to low</option>
            <option value="price-low">Price: low to high</option>
            <option value="stock-low">Stock: lowest first</option>
          </select>
        </div>
      </div>

      <div className="sl-card inv-table">
        <div className="inv-row inv-row--head">
          <span>Product</span><span>Category</span><span>Price</span><span>Stock</span><span>Status</span>
        </div>

        {visible.map((p) => {
          const [label, tone] = STATE[stockState(p)];
          const isPendingApproval = p.approvalStatus === "pending";
          const isRejected = p.approvalStatus === "rejected";
          const isReadOnly = isPendingApproval || isRejected;
          const variants = getProductVariants(p);
          const approvalLabel = ({
            approved: "Approved",
            pending: "Pending approval",
            rejected: "Rejected",
          })[p.approvalStatus] || p.approvalStatus || "Not submitted";
          return (
            <div className="inv-row" key={p.id}>
              <div className="inv-product">
                <span className="inv-product-image">
                  {p.images?.[0] ? <img src={p.images[0]} alt="" /> : <Icon name="inventory_2" size={20} />}
                </span>
                <div>
                  <strong>{p.name}</strong>
                  <small>{p.sku}</small>
                </div>
              </div>
              <div className="inv-cell" data-label="Category">{p.category || p.type || "Uncategorized"}</div>
              <div className="inv-cell inv-price" data-label="Price">{peso(p.price)}</div>
              <div className="inv-cell" data-label="Stock">
                <div className="inv-stepper">
                  <button onClick={() => adjustStock(p.id, -1)} disabled={isReadOnly || p.stock === 0} aria-label={`Decrease stock of ${p.name}`}><Icon name="remove" size={14} /></button>
                  <b>{p.stock}</b>
                  <button onClick={() => adjustStock(p.id, 1)} disabled={isReadOnly} aria-label={`Increase stock of ${p.name}`}><Icon name="add" size={14} /></button>
                </div>
              </div>
              <div className="inv-cell" data-label="Status">
                <span className={`sl-badge ${tone}`}>{label}</span>
              </div>
              <div className="inv-details">
                <div className="inv-variant-section">
                  <strong className="inv-details-heading">Variants</strong>
                  {variants.length ? variants.map((variant, index) => (
                    <div className="inv-variant-item" key={`${p.id}-variant-${index}`}>
                      <strong>Variant Name: {variant.name}</strong>
                      <div className="inv-variant-attributes">
                        {variant.size && <span><b>Size:</b> {variant.size}</span>}
                        {variant.color && <span><b>Color:</b> {variant.color}</span>}
                        {Number(variant.volumeMl) > 0 && <span><b>Volume:</b> {variant.volumeMl} mL</span>}
                      </div>
                    </div>
                  )) : <span className="inv-no-variants">No variant data was returned.</span>}
                </div>
                <div className="inv-product-metadata">
                  <span><b>Approval:</b> {approvalLabel}</span>
                  {isRejected && p.rejectionReason && (
                    <span><b>Rejection reason:</b> {p.rejectionReason}</span>
                  )}
                </div>
                {p.description && (
                  <p className="inv-description"><b>Description:</b> {p.description}</p>
                )}
                {p.images?.length > 1 && (
                  <span className="inv-photo-count">{p.images.length} product photos</span>
                )}
              </div>
              <div className="inv-card-actions">
                <div className="inv-visibility">
                  <span className="inv-visibility-label">Marketplace</span>
                  {p.approvalStatus === "approved" ? (
                    <button
                      className={`inv-visibility-toggle ${p.status === "inactive" ? "is-inactive" : "is-active"}`}
                      type="button"
                      role="switch"
                      aria-checked={p.status !== "inactive"}
                      aria-label={`${p.name} marketplace visibility`}
                      disabled={visibilitySavingId !== null}
                      onClick={() => toggleProductVisibility(p)}
                    >
                      <span className="inv-visibility-track" aria-hidden="true">
                        <span />
                      </span>
                      <span>{visibilitySavingId === p.id ? "Updating..." : p.status === "inactive" ? "Inactive" : "Active"}</span>
                    </button>
                  ) : (
                    <span className="inv-visibility-status">
                      {isPendingApproval ? "Available after approval" : "Unavailable"}
                    </span>
                  )}
                  {visibilityErrors[p.id] && (
                    <span className="inv-visibility-error" role="alert">{visibilityErrors[p.id]}</span>
                  )}
                </div>
                <div className="inv-actions">
                  <button className="sl-icon-btn" onClick={() => openForm(p)} disabled={isReadOnly} aria-label={`Edit ${p.name}`} title={isPendingApproval ? "Waiting for admin approval" : isRejected ? "Rejected products are read-only" : "Edit"}><Icon name="edit" size={17} /></button>
                  <button className="sl-icon-btn is-danger" onClick={() => setToDelete(p)} disabled={isPendingApproval} aria-label={`Delete ${p.name}`} title={isPendingApproval ? "Waiting for admin approval" : "Delete"}><Icon name="delete" size={17} /></button>
                </div>
              </div>
            </div>
          );
        })}

        {visible.length === 0 && (
          <div className="sl-empty">
            <Icon name="inventory_2" size={36} />
            <strong>{products.length ? "No products match" : "No products yet"}</strong>
            <span>{products.length ? "Try another filter or search term." : "Add your first product to start selling."}</span>
            {!products.length && <button className="sl-btn sl-btn--primary" onClick={() => openForm()}>Add product</button>}
          </div>
        )}
      </div>

      <Drawer
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit product" : "Add product"}
        subtitle="Buyers see these details on your listing."
        footer={
          <button className="sl-btn sl-btn--primary" onClick={openPublishConfirm}>
            {form?.id ? "Update changes" : "Publish product"}
          </button>
        }
      >
        {form && (
          <div className="sl-form">
            <div className="sl-field is-wide">
              <span>Photos</span>
              <PhotoUploader images={form.images} onChange={(images) => { setForm((f) => ({ ...f, images })); setErrors((e) => ({ ...e, images: undefined })); }} error={errors.images} />
            </div>
            <Field label="Product name" error={errors.name} wide>
              {text("name", { placeholder: "e.g. Cotton T-shirt, Ceramic mug" })}
            </Field>
            <Field label="Category">
              <select className="sl-select" value={form.category} onChange={set("category")}>
                <option value="">Select a category</option>
                {form.category && !CATEGORIES.includes(form.category) && (
                  <option value={form.category} disabled>{form.category} (current category)</option>
                )}
                {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </Field>
            <section className="sl-variants">
              <div className="sl-variants-head">
                <div className="sl-variants-copy">
                  <strong>Variants (optional)</strong>
                  <span className="sl-variant-help">Name each variant and add its size, color, or volume (up to {MAX_VARIANTS} variants).</span>
                </div>
                <button
                  type="button"
                  className="sl-btn sl-btn--ghost sl-btn--sm"
                  onClick={() => setForm((current) => ({
                    ...current,
                    variants: [...current.variants, createVariantRow()],
                  }))}
                  disabled={form.variants.length >= MAX_VARIANTS}
                >
                  <Icon name="add" size={17} /> Add variant
                </button>
              </div>
              {form.variants.map((variant) => (
                <div className="sl-variant-card" key={variant.id}>
                  <div className="sl-variant-card-head">
                    <Field label="Variant Name" error={errors[variantErrorKey(variant.id, "name")]}>
                      <input
                        className="sl-input"
                        value={variant.name}
                        maxLength={80}
                        onChange={(event) => updateVariant(variant.id, "name", event.target.value)}
                        placeholder="e.g. Cloudy"
                      />
                    </Field>
                    <button
                      type="button"
                      className="sl-icon-btn is-danger sl-variant-remove"
                      aria-label={`Remove ${variant.name || "unnamed"} variant`}
                      onClick={() => setForm((current) => ({
                        ...current,
                        variants: current.variants.filter((item) => item.id !== variant.id),
                      }))}
                    >
                      <Icon name="delete" size={17} />
                    </button>
                  </div>
                  <div className="sl-variant-fields">
                    <Field label="Size" error={errors[variantErrorKey(variant.id, "size")]}>
                      <input
                        className="sl-input"
                        value={variant.size}
                        maxLength={120}
                        onChange={(event) => updateVariant(variant.id, "size", event.target.value)}
                        placeholder="e.g. Small or 50"
                      />
                    </Field>
                    <Field label="Color" error={errors[variantErrorKey(variant.id, "color")]}>
                      <input
                        className="sl-input"
                        value={variant.color}
                        maxLength={120}
                        onChange={(event) => updateVariant(variant.id, "color", event.target.value)}
                        placeholder="e.g. Cloudy"
                      />
                    </Field>
                    <Field label="Volume (mL)" error={errors[variantErrorKey(variant.id, "volumeMl")]}>
                      <div className="sl-variant-volume">
                        <input
                          className="sl-input"
                          type="number"
                          min="0.1"
                          step="any"
                          value={variant.volumeMl}
                          onChange={(event) => updateVariant(variant.id, "volumeMl", event.target.value)}
                          placeholder="e.g. 60"
                        />
                        <span>mL</span>
                      </div>
                    </Field>
                  </div>
                </div>
              ))}
            </section>
            <Field label="SKU (auto-generated)">
              {text("sku", { readOnly: true })}
            </Field>
            <Field label="Price (₱)" error={errors.price}>
              {text("price", { type: "number", min: "0", placeholder: "0", step: "0.01" })}
              {Number(form.price) > 0 && (
                <span className="sl-price-preview">
                  Display price: {peso(withSellerMarkup(form.price))} <small>(includes 15% system markup)</small>
                </span>
              )}
            </Field>
            <Field label="Description" wide>
              <textarea className="sl-textarea" value={form.description} onChange={set("description")} placeholder="Add product details, materials, sizing, or care instructions…" />
            </Field>
          </div>
        )}
      </Drawer>

      <Drawer
        variant="dialog"
        className="sl-publish-confirm"
        hideClose
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this product?"
        subtitle={toDelete ? `${toDelete.name} will be removed from your inventory. This can't be undone.` : ""}
        footer={
          <>
            <button className="sl-btn sl-btn--ghost" onClick={() => setToDelete(null)}>Keep product</button>
            <button className="sl-btn sl-btn--danger-solid" onClick={confirmDelete}>Delete product</button>
          </>
        }
      />

      <Drawer
        variant="dialog"
        className="sl-publish-confirm"
        hideClose
        open={!!publishConfirm}
        onClose={() => setPublishConfirm(null)}
        title={publishConfirm?.isEdit ? "Update this product?" : "Publish this product?"}
        subtitle={publishConfirm?.isEdit
          ? "Your changes will be saved and sent for admin approval."
          : "Your product will be sent to the admin for approval before it appears in the marketplace."}
        footer={
          <>
            <button className="sl-btn sl-btn--ghost" onClick={() => setPublishConfirm(null)}>Cancel</button>
            <button className="sl-btn sl-btn--primary" onClick={confirmPublish}>
              {publishConfirm?.isEdit ? "Update changes" : "Publish product"}
            </button>
          </>
        }
      />

      {publishPhase && (
        <div className="sl-publish-screen" role="status" aria-live="polite">
          <div className="sl-publish-card">
            {publishPhase === "loading" || publishPhase === "updating" ? (
              <>
                <span className="sl-publish-spinner" aria-hidden="true" />
                <strong>{publishPhase === "updating" ? "Updating product..." : "Publishing product..."}</strong>
                <p>{publishPhase === "updating" ? "Saving your changes for admin review" : "Submitting your product for admin approval"}</p>
              </>
            ) : (
              <>
                <span className="sl-publish-check" aria-hidden="true">
                  <Icon name="check" size={38} />
                </span>
                <strong>{publishPhase === "updated" ? "Product changes updated" : "Product submitted"}</strong>
                <p>{publishPhase === "updated" ? "Changes sent for admin approval" : "Waiting for admin approval"}</p>
              </>
            )}
          </div>
        </div>
      )}

      {visibilityPhase && (
        <div className="sl-publish-screen inv-visibility-screen" role="status" aria-live="polite">
          <div className="sl-publish-card">
            {visibilityPhase.phase === "loading" ? (
              <>
                <span className="sl-publish-spinner" aria-hidden="true" />
                <strong>Updating marketplace listing...</strong>
                <p>Saving visibility for {visibilityPhase.productName}</p>
              </>
            ) : (
              <>
                <span className="sl-publish-check" aria-hidden="true">
                  <Icon name="check" size={38} />
                </span>
                <strong>
                  Product is now {visibilityPhase.status === "active" ? "Active" : "Inactive"} in the Marketplace
                </strong>
                <p>
                  {visibilityPhase.status === "active"
                    ? "This product is visible to marketplace shoppers."
                    : "This product is hidden from marketplace shoppers."}
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}