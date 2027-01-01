'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ImagePlus,
  Plus,
  Rocket,
  Save,
  Star,
  Trash2,
  HardDrive,
} from 'lucide-react';
import { apiBlobFetch, apiFetch, ApiError } from '@/lib/api-client';
import { localFirstStore } from '@/lib/local-store';

export interface ProductVariantForm {
  variantSku: string;
  size: string;
  color: string;
  priceOverride: string;
  stockQuantity: number;
}

export interface ProductImageRecord {
  id: string;
  originalFilename: string;
  isPrimary: boolean;
}

export interface ProductDetailData {
  id: string;
  title: string;
  description: string;
  sku: string;
  category: string;
  subcategory: string | null;
  price: number;
  currency: string;
  stockQuantity: number;
  status: 'DRAFT' | 'READY' | 'ARCHIVED';
  attributes: Record<string, unknown>;
  variants: Array<{
    variantSku: string;
    size: string | null;
    color: string | null;
    priceOverride: number | null;
    stockQuantity: number;
  }>;
  images: ProductImageRecord[];
}

function AuthImagePreview({ productId, imageId, alt }: { productId: string; imageId: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    apiBlobFetch(`/products/${productId}/images/${imageId}`, 'user')
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [productId, imageId]);

  if (failed) {
    return (
      <div className="h-24 w-24 rounded-lg bg-slate-100 flex items-center justify-center text-[10px] text-slate-500">
        Unavailable
      </div>
    );
  }
  if (!src) {
    return <div className="h-24 w-24 rounded-lg bg-slate-100 animate-pulse" />;
  }
  return <img src={src} alt={alt} className="h-24 w-24 rounded-lg object-cover border border-slate-200" />;
}

function LocalFilePreview({ file }: { file: File }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setSrc(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (!src) {
    return <div className="h-24 w-24 rounded-lg bg-slate-100 animate-pulse" />;
  }
  return <img src={src} alt={file.name} className="h-24 w-24 rounded-lg object-cover border border-blue-300" />;
}

export function ProductForm({ initialProduct }: { initialProduct?: ProductDetailData }) {
  const router = useRouter();
  const isEdit = Boolean(initialProduct?.id);

  const [title, setTitle] = useState(initialProduct?.title || '');
  const [sku, setSku] = useState(initialProduct?.sku || '');
  const [category, setCategory] = useState(initialProduct?.category || 'APPAREL');
  const [subcategory, setSubcategory] = useState(initialProduct?.subcategory || '');
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [price, setPrice] = useState(initialProduct ? String(initialProduct.price) : '');
  const [currency, setCurrency] = useState(initialProduct?.currency || 'INR');
  const [stockQuantity, setStockQuantity] = useState(initialProduct?.stockQuantity ?? 10);

  const attrs = (initialProduct?.attributes || {}) as Record<string, string>;
  const [brand, setBrand] = useState(attrs.brand || '');
  const [hsnCode, setHsnCode] = useState(attrs.hsn_code || '');
  const [gstPercent, setGstPercent] = useState(attrs.gst_percent || '12');
  const [weightGrams, setWeightGrams] = useState(attrs.weight_grams || '250');
  const [countryOfOrigin, setCountryOfOrigin] = useState(attrs.country_of_origin || 'India');
  const [gtin, setGtin] = useState(attrs.gtin || '');
  const [modelNumber, setModelNumber] = useState(attrs.model_number || '');
  const [material, setMaterial] = useState(attrs.material || '');

  const [variants, setVariants] = useState<ProductVariantForm[]>(
    initialProduct?.variants?.map((v) => ({
      variantSku: v.variantSku,
      size: v.size || '',
      color: v.color || '',
      priceOverride: v.priceOverride !== null ? String(v.priceOverride) : '',
      stockQuantity: v.stockQuantity,
    })) || [],
  );

  const [existingImages, setExistingImages] = useState<ProductImageRecord[]>(initialProduct?.images || []);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [localDraftAvailable, setLocalDraftAvailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const draftId = initialProduct?.id || 'new-manual-product';

  useEffect(() => {
    if (isEdit) return;
    localFirstStore
      .getAllProductDrafts()
      .then((drafts) => {
        if (drafts.some((d) => d.id === draftId && d.title)) {
          setLocalDraftAvailable(true);
        }
      })
      .catch(() => undefined);
  }, [draftId, isEdit]);

  // Auto-backup working copy in IndexedDB (PRD 8.1 local-first)
  useEffect(() => {
    if (!title && !sku) return;
    const timer = setTimeout(() => {
      localFirstStore
        .saveProductDraft({
          id: draftId,
          title,
          description,
          sku,
          category,
          subcategory,
          price: Number(price || 0),
          currency,
          stockQuantity: Number(stockQuantity || 0),
          attributes: {
            brand,
            hsn_code: hsnCode,
            gst_percent: gstPercent,
            weight_grams: weightGrams,
            country_of_origin: countryOfOrigin,
            gtin,
            model_number: modelNumber,
            material,
          },
          updatedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }, 600);
    return () => clearTimeout(timer);
  }, [
    draftId,
    title,
    description,
    sku,
    category,
    subcategory,
    price,
    currency,
    stockQuantity,
    brand,
    hsnCode,
    gstPercent,
    weightGrams,
    countryOfOrigin,
    gtin,
    modelNumber,
    material,
  ]);

  async function restoreLocalDraft() {
    const drafts = await localFirstStore.getAllProductDrafts();
    const match = drafts.find((d) => d.id === draftId);
    if (!match) return;
    setTitle(match.title);
    setDescription(match.description);
    setSku(match.sku);
    setCategory(match.category);
    setSubcategory(match.subcategory || '');
    setPrice(String(match.price));
    setCurrency(match.currency);
    setStockQuantity(match.stockQuantity);
    const a = match.attributes as Record<string, string>;
    setBrand(a.brand || '');
    setHsnCode(a.hsn_code || '');
    setGstPercent(a.gst_percent || '12');
    setWeightGrams(a.weight_grams || '250');
    setCountryOfOrigin(a.country_of_origin || 'India');
    setGtin(a.gtin || '');
    setModelNumber(a.model_number || '');
    setMaterial(a.material || '');
    setLocalDraftAvailable(false);
  }

  async function submitProduct(targetStatus: 'DRAFT' | 'READY', redirectToPublish = false) {
    setError(null);
    setSaving(true);
    try {
      const payload = {
        title,
        description,
        sku,
        category,
        subcategory: subcategory.trim() || null,
        price: Number(price || 0),
        currency,
        stockQuantity: Number(stockQuantity || 0),
        status: targetStatus,
        attributes: {
          brand: brand.trim() || undefined,
          hsn_code: hsnCode.trim() || undefined,
          gst_percent: gstPercent.trim() || undefined,
          weight_grams: weightGrams ? Number(weightGrams) : undefined,
          country_of_origin: countryOfOrigin.trim() || undefined,
          gtin: gtin.trim() || undefined,
          model_number: modelNumber.trim() || undefined,
          material: material.trim() || undefined,
        },
        variants: variants
          .filter((v) => v.variantSku.trim())
          .map((v) => ({
            variantSku: v.variantSku.trim(),
            size: v.size.trim() || null,
            color: v.color.trim() || null,
            priceOverride: v.priceOverride ? Number(v.priceOverride) : null,
            stockQuantity: Number(v.stockQuantity || 0),
          })),
      };

      const saved = isEdit
        ? await apiFetch<{ id: string }>(`/products/${initialProduct!.id}`, {
            method: 'PATCH',
            scope: 'user',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ id: string }>('/products', {
            method: 'POST',
            scope: 'user',
            body: JSON.stringify(payload),
          });

      if (pendingFiles.length > 0) {
        const form = new FormData();
        pendingFiles.forEach((f) => form.append('images', f));
        await apiFetch(`/products/${saved.id}/images`, {
          method: 'POST',
          scope: 'user',
          body: form,
        });
      }

      await localFirstStore.deleteProductDraft(draftId).catch(() => undefined);

      if (redirectToPublish) {
        router.push(`/publish?productIds=${saved.id}`);
      } else {
        router.push('/products');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteExistingImage(imageId: string) {
    if (!initialProduct) return;
    try {
      await apiFetch(`/products/${initialProduct.id}/images/${imageId}`, {
        method: 'DELETE',
        scope: 'user',
      });
      setExistingImages((imgs) => imgs.filter((i) => i.id !== imageId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete product image.');
    }
  }

  async function handleSetPrimary(imageId: string) {
    if (!initialProduct) return;
    try {
      await apiFetch(`/products/${initialProduct.id}/images/${imageId}/primary`, {
        method: 'PATCH',
        scope: 'user',
      });
      setExistingImages((imgs) => imgs.map((i) => ({ ...i, isPrimary: i.id === imageId })));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update primary image.');
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitProduct('READY', true);
      }}
      className="space-y-6"
    >
      {localDraftAvailable && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-blue-900">
            <HardDrive className="h-4 w-4 text-blue-600" /> Found an unsaved local-first product draft in your browser.
          </span>
          <button
            type="button"
            onClick={restoreLocalDraft}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Restore Local Draft
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* Common Product Info */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900">Common Product Information</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Men's Slim Fit Cotton Oxford Shirt"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Master SKU *</label>
            <input
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="OX-204"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            >
              <option value="APPAREL">Apparel & Fashion</option>
              <option value="ELECTRONICS">Electronics & Gadgets</option>
              <option value="HOME_KITCHEN">Home & Kitchen</option>
              <option value="BEAUTY">Beauty & Personal Care</option>
              <option value="GENERAL">General Merchandise</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subcategory</label>
            <input
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              placeholder="Casual Shirts"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Price *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="1299"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              >
                <option value="INR">INR</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Quantity *</label>
            <input
              type="number"
              min="0"
              required
              value={stockQuantity}
              onChange={(e) => setStockQuantity(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed product features, fabric/material, care instructions..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Required Marketplace Attributes */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900">Marketplace Attributes (Shared Mapping Pool)</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Brand Name</label>
            <input value={brand} onChange={(e) => setBrand(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">HSN Code</label>
            <input value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} placeholder="62052000" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GST %</label>
            <select value={gstPercent} onChange={(e) => setGstPercent(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="0">0%</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Weight (grams)</label>
            <input type="number" value={weightGrams} onChange={(e) => setWeightGrams(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Country of Origin</label>
            <input value={countryOfOrigin} onChange={(e) => setCountryOfOrigin(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GTIN / EAN / UPC</label>
            <input value={gtin} onChange={(e) => setGtin(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Model Number</label>
            <input value={modelNumber} onChange={(e) => setModelNumber(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Material</label>
            <input value={material} onChange={(e) => setMaterial(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>
      </div>

      {/* Variants */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Product Variants (Size & Color)</h2>
            <p className="text-xs text-slate-500">Optional variants published where supported by the target marketplace.</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setVariants((v) => [
                ...v,
                {
                  variantSku: `${sku || 'SKU'}-VAR-${v.length + 1}`,
                  size: 'M',
                  color: 'Black',
                  priceOverride: '',
                  stockQuantity: 10,
                },
              ])
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Variant
          </button>
        </div>

        {variants.length === 0 ? (
          <p className="text-xs text-slate-500">No variants added. The product will list as a standalone SKU.</p>
        ) : (
          <div className="space-y-2.5">
            {variants.map((v, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-6 items-center rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                <input
                  placeholder="Variant SKU"
                  value={v.variantSku}
                  onChange={(e) => setVariants((arr) => arr.map((x, i) => (i === idx ? { ...x, variantSku: e.target.value } : x)))}
                  className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
                <input
                  placeholder="Size (e.g. M)"
                  value={v.size}
                  onChange={(e) => setVariants((arr) => arr.map((x, i) => (i === idx ? { ...x, size: e.target.value } : x)))}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  placeholder="Color (e.g. Blue)"
                  value={v.color}
                  onChange={(e) => setVariants((arr) => arr.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)))}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="Stock"
                  value={v.stockQuantity}
                  onChange={(e) =>
                    setVariants((arr) =>
                      arr.map((x, i) => (i === idx ? { ...x, stockQuantity: Number(e.target.value) } : x)),
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    placeholder="Price"
                    value={v.priceOverride}
                    onChange={(e) =>
                      setVariants((arr) =>
                        arr.map((x, i) => (i === idx ? { ...x, priceOverride: e.target.value } : x)),
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setVariants((arr) => arr.filter((_, i) => i !== idx))}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Product Images */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Product Images (Max 10)</h2>
          <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <ImagePlus className="h-4 w-4" /> Select Images
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const picked = Array.from(e.target.files || []);
                e.target.value = '';
                const remaining = Math.max(0, 10 - existingImages.length);
                setPendingFiles((prev) => {
                  const combined = [...prev, ...picked];
                  if (combined.length > remaining) {
                    setError('Maximum 10 images allowed per product.');
                  }
                  return combined.slice(0, remaining);
                });
              }}
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4">
          {existingImages.map((img) => (
            <div key={img.id} className="relative group">
              <AuthImagePreview productId={initialProduct!.id} imageId={img.id} alt={img.originalFilename} />
              <div className="mt-1 flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => handleSetPrimary(img.id)}
                  className={`inline-flex items-center gap-0.5 ${img.isPrimary ? 'text-amber-600 font-bold' : 'text-slate-500'}`}
                >
                  <Star className="h-3 w-3" /> {img.isPrimary ? 'Primary' : 'Set Primary'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteExistingImage(img.id)}
                  className="text-red-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          {pendingFiles.map((file, idx) => (
            <div key={`${file.name}-${idx}`} className="relative">
              <LocalFilePreview file={file} />
              <button
                type="button"
                onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                className="mt-1 text-[11px] text-red-600 hover:underline"
              >
                Remove queued
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Form Actions */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={() => submitProduct('DRAFT', false)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Save className="h-4 w-4" /> Save as Draft
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        >
          <Rocket className="h-4 w-4" /> {saving ? 'Saving...' : 'Save & Publish'}
        </button>
      </div>
    </form>
  );
}
