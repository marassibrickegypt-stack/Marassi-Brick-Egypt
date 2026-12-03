import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  Calculator,
  Check,
  Copy,
  Edit3,
  Eye,
  FileText,
  Image as ImageIcon,
  Lock,
  MapPin,
  Minus,
  Package,
  Pencil,
  Percent,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  AdminPricingPayload,
  DbDeliveryRate,
  DbProduct,
  DeliveryPricingMode,
} from '../../types/marassi';
import {
  ConfirmModal,
  MediaPickerModal,
  formatDateTimeShort,
  type AuthFetchFn,
} from './AdminUi';

interface PricingModuleProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  onDataChanged: () => Promise<void>;
}

interface ProductPriceDraft {
  id: number;
  unitType: string;
  pricePerThousand: number;
  pricePerUnit: number;
  stockStatus: string;
}

interface QuoteLineItem {
  uid: string;
  productId: number;
  inputMode: 'units' | 'area';
  rawAmount: number;
  wastagePct: number;
  effectiveUnits: number;
  effectiveSqm: number;
  totalTons: number;
  customUnitBasePrice: number | null;
}

interface DeliveryRateFormState {
  id?: number;
  zoneNameAr: string;
  zoneNameEn: string;
  governorateAr: string;
  governorateEn: string;
  vehicleTypeAr: string;
  vehicleTypeEn: string;
  pricingMode: DeliveryPricingMode;
  rateEgp: number;
  unloadingFeeEgp: number;
  maxUnitsPerTrip: number;
  maxTonsPerTrip: number;
  estimatedTimeAr: string;
  estimatedTimeEn: string;
  notes: string;
  sortOrder: number;
  isActive: boolean;
}

const EMPTY_DELIVERY_FORM: DeliveryRateFormState = {
  zoneNameAr: '',
  zoneNameEn: '',
  governorateAr: '',
  governorateEn: '',
  vehicleTypeAr: 'شاحنة مرسيدس / تريلا',
  vehicleTypeEn: 'Mercedes Heavy Truck',
  pricingMode: 'per_trip',
  rateEgp: 3500,
  unloadingFeeEgp: 500,
  maxUnitsPerTrip: 12000,
  maxTonsPerTrip: 32,
  estimatedTimeAr: 'نفس اليوم / 24 ساعة',
  estimatedTimeEn: 'Same day / 24h',
  notes: '',
  sortOrder: 10,
  isActive: true,
};

interface ProductModalFormState {
  id?: number;
  slug: string;
  nameAr: string;
  name: string;
  category: string;
  dimensionsMm: string;
  unitType: string;
  pricePerThousand: number;
  pricePerUnit: number;
  compressiveStrengthMpa: number;
  weightKg: number;
  piecesPerSqm: number;
  stockStatus: string;
  sortOrder: number;
  imageUrl: string;
  descriptionAr: string;
  description: string;
  isPublished: boolean;
}

const EMPTY_PRODUCT_FORM: ProductModalFormState = {
  slug: '',
  nameAr: '',
  name: '',
  category: 'Solid Brick',
  dimensionsMm: '250 × 120 × 60 mm',
  unitType: 'per_1000',
  pricePerThousand: 2150,
  pricePerUnit: 2.15,
  compressiveStrengthMpa: 12,
  weightKg: 3.1,
  piecesPerSqm: 56,
  stockStatus: 'In Stock',
  sortOrder: 10,
  imageUrl: '/images/solid-cement-bricks.jpg',
  descriptionAr: '',
  description: '',
  isPublished: true,
};

const CATEGORY_LABELS: Record<string, string> = {
  All: 'جميع المنتجات',
  'Solid Brick': 'طوب مصمت',
  'Hollow Block': 'بلوك مفرغ',
  'Interlock Paver': 'إنترلوك',
  Curbstone: 'بلدورات',
};

function formatEgp(value: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(Math.round((value + Number.EPSILON) * 100) / 100);
}

function getUnitTypeLabel(unitType: string): { ar: string; shortAr: string } {
  if (unitType === 'per_sqm') return { ar: 'لكل متر مربع (م²)', shortAr: 'للمتر²' };
  if (unitType === 'per_piece') return { ar: 'لكل قطعة', shortAr: 'للقطعة' };
  return { ar: 'لكل 1,000 طوبة', shortAr: 'للألف' };
}

function getDeliveryModeLabel(mode: string): { ar: string; shortAr: string } {
  if (mode === 'per_1000') return { ar: 'لكل 1,000 وحدة', shortAr: 'للألف' };
  if (mode === 'per_sqm') return { ar: 'لكل متر مربع (م²)', shortAr: 'للمتر²' };
  if (mode === 'per_ton') return { ar: 'لكل طن', shortAr: 'للطن' };
  return { ar: 'لكل نقلة شاحنة', shortAr: 'بالنقلة' };
}

function computeLineQuantity(
  product: DbProduct,
  inputMode: 'units' | 'area',
  rawAmount: number,
  wastagePct: number
): { effectiveUnits: number; effectiveSqm: number; totalTons: number } {
  const piecesPerSqm = product.piecesPerSqm > 0 ? product.piecesPerSqm : 56;
  const isSqmProduct = product.unitType === 'per_sqm';
  let effectiveUnits = 0;
  let effectiveSqm = 0;

  if (inputMode === 'area') {
    const factor = 1 + Math.max(0, wastagePct) / 100;
    effectiveSqm = Math.max(0, rawAmount) * factor;
    effectiveUnits = Math.ceil(effectiveSqm * piecesPerSqm);
  } else {
    effectiveUnits = Math.max(0, Math.round(rawAmount));
    effectiveSqm = isSqmProduct ? effectiveUnits : effectiveUnits / piecesPerSqm;
  }

  const totalTons = (effectiveUnits * (product.weightKg || 3.1)) / 1000;
  return { effectiveUnits, effectiveSqm, totalTons };
}

function computeProductCost(
  product: DbProduct,
  effectiveUnits: number,
  effectiveSqm: number,
  customBasePrice?: number | null
): number {
  const safeUnits = Math.max(0, effectiveUnits);
  const basePrice =
    customBasePrice !== undefined && customBasePrice !== null
      ? Math.max(0, customBasePrice)
      : product.pricePerThousand;

  if (product.unitType === 'per_sqm') {
    return Math.max(0, effectiveSqm) * (basePrice || 0);
  }
  if (product.unitType === 'per_piece') {
    const unitRate =
      customBasePrice !== undefined && customBasePrice !== null
        ? Math.max(0, customBasePrice)
        : product.pricePerUnit > 0
          ? product.pricePerUnit
          : (product.pricePerThousand || 0) / 1000;
    return safeUnits * unitRate;
  }
  const thousandRate =
    basePrice > 0 ? basePrice : (product.pricePerUnit || 0) * 1000;
  return (safeUnits / 1000) * thousandRate;
}

export function PricingModule({
  authFetch,
  canEdit,
  onDataChanged,
}: PricingModuleProps) {
  const [screen, setScreen] = useState<'board' | 'edit'>('board');
  const [editSection, setEditSection] = useState<'products' | 'delivery'>('products');

  const [products, setProducts] = useState<DbProduct[]>([]);
  const [deliveryRates, setDeliveryRates] = useState<DbDeliveryRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // Interactive catalog & delivery search filters
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [zoneSearch, setZoneSearch] = useState('');
  const [boardViewSection, setBoardViewSection] = useState<'products' | 'delivery'>(
    'products'
  );

  // Interactive Calculator & Quote Builder State
  const [calcProductId, setCalcProductId] = useState<number>(0);
  const [calcInputMode, setCalcInputMode] = useState<'units' | 'area'>('units');
  const [calcUnits, setCalcUnits] = useState<number>(10000);
  const [calcAreaSqm, setCalcAreaSqm] = useState<number>(150);
  const [calcWastagePct, setCalcWastagePct] = useState<number>(5);
  const [calcCustomPriceEnabled, setCalcCustomPriceEnabled] = useState<boolean>(false);
  const [calcCustomPriceValue, setCalcCustomPriceValue] = useState<string>('');
  const [calcDeliveryId, setCalcDeliveryId] = useState<number | 'pickup'>('pickup');
  const [calcIncludeUnloading, setCalcIncludeUnloading] = useState<boolean>(true);
  const [calcTripOverride, setCalcTripOverride] = useState<string>('');
  const [calcDiscountPct, setCalcDiscountPct] = useState<number>(0);

  // Multi-product Quote Basket
  const [quoteBasket, setQuoteBasket] = useState<QuoteLineItem[]>([]);
  const [quotePreviewOpen, setQuotePreviewOpen] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Product bulk price editor state
  const [productDrafts, setProductDrafts] = useState<Record<number, ProductPriceDraft>>({});
  const [savingProducts, setSavingProducts] = useState(false);
  const [bulkCat, setBulkCat] = useState<string>('All');
  const [bulkMode, setBulkMode] = useState<'percent' | 'fixed'>('percent');
  const [bulkDelta, setBulkDelta] = useState<number>(5);

  // Product CRUD modal state (create / full edit / delete inside Pricing tab)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductModalFormState>(EMPTY_PRODUCT_FORM);
  const [savingProductModal, setSavingProductModal] = useState(false);
  const [productMediaOpen, setProductMediaOpen] = useState(false);
  const [productDeleteTarget, setProductDeleteTarget] = useState<DbProduct | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  // Delivery rate editor state
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [deliveryForm, setDeliveryForm] = useState<DeliveryRateFormState>(EMPTY_DELIVERY_FORM);
  const [savingDelivery, setSavingDelivery] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DbDeliveryRate | null>(null);
  const [deletingDelivery, setDeletingDelivery] = useState(false);

  const showNotice = (msg: string) => {
    setErrorMsg('');
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(''), 4000);
  };

  const syncDraftsFromProducts = useCallback((list: DbProduct[]) => {
    const map: Record<number, ProductPriceDraft> = {};
    for (const p of list) {
      map[p.id] = {
        id: p.id,
        unitType: p.unitType || 'per_1000',
        pricePerThousand: Number(p.pricePerThousand) || 0,
        pricePerUnit: Number(p.pricePerUnit) || 0,
        stockStatus: p.stockStatus || 'In Stock',
      };
    }
    setProductDrafts(map);
  }, []);

  const loadPricingData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await authFetch('/api/admin/pricing');
      const body = (await res.json()) as AdminPricingPayload & { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'تعذر تحميل بيانات لوحة التسعير.');
      }
      const nextProducts = body.products || [];
      const nextRates = body.deliveryRates || [];
      setProducts(nextProducts);
      setDeliveryRates(nextRates);
      syncDraftsFromProducts(nextProducts);

      setCalcProductId((prev) =>
        prev && nextProducts.some((p) => p.id === prev)
          ? prev
          : nextProducts[0]?.id || 0
      );
      setCalcDeliveryId((prev) => {
        if (prev === 'pickup') {
          const firstActive = nextRates.find((r) => r.isActive);
          return firstActive ? firstActive.id : 'pickup';
        }
        return nextRates.some((r) => r.id === prev && r.isActive)
          ? prev
          : nextRates.find((r) => r.isActive)?.id || 'pickup';
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر الاتصال بخادم التسعير.'
      );
    } finally {
      setLoading(false);
    }
  }, [authFetch, syncDraftsFromProducts]);

  useEffect(() => {
    loadPricingData().catch(() => {});
  }, [loadPricingData]);

  const modifiedProductIds = useMemo(() => {
    const set = new Set<number>();
    for (const p of products) {
      const d = productDrafts[p.id];
      if (!d) continue;
      if (
        d.unitType !== p.unitType ||
        Number(d.pricePerThousand) !== Number(p.pricePerThousand) ||
        Number(d.pricePerUnit) !== Number(p.pricePerUnit) ||
        d.stockStatus !== p.stockStatus
      ) {
        set.add(p.id);
      }
    }
    return set;
  }, [products, productDrafts]);

  const handleApplyBulkAdjustment = (direction: 1 | -1) => {
    const delta = Math.abs(Number(bulkDelta) || 0) * direction;
    if (delta === 0) return;

    setProductDrafts((prev) => {
      const next = { ...prev };
      for (const p of products) {
        if (bulkCat !== 'All' && p.category !== bulkCat) continue;
        const current = next[p.id];
        if (!current) continue;

        let updatedPrimary = current.pricePerThousand;
        if (bulkMode === 'percent') {
          updatedPrimary = Math.max(
            0,
            Math.round((current.pricePerThousand * (1 + delta / 100)) * 2) / 2
          );
        } else {
          updatedPrimary = Math.max(0, current.pricePerThousand + delta);
        }

        let updatedUnit = current.pricePerUnit;
        if (current.unitType === 'per_1000') {
          updatedUnit = Number((updatedPrimary / 1000).toFixed(2));
        } else if (current.unitType === 'per_sqm' && p.piecesPerSqm > 0) {
          updatedUnit = Number((updatedPrimary / p.piecesPerSqm).toFixed(2));
        } else if (current.unitType === 'per_piece') {
          updatedUnit = updatedPrimary;
        }

        next[p.id] = {
          ...current,
          pricePerThousand: updatedPrimary,
          pricePerUnit: updatedUnit,
        };
      }
      return next;
    });
    showNotice('تم تطبيق التعديل المبدئي على الجدول — اضغط "حفظ الأسعار" لتثبيته.');
  };

  const handleSaveAllProductPrices = async () => {
    if (!canEdit) return;
    setSavingProducts(true);
    setErrorMsg('');
    try {
      const items = Object.values(productDrafts);
      const res = await authFetch('/api/admin/pricing/products', {
        method: 'PUT',
        body: JSON.stringify({ items }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'تعذر حفظ أسعار المنتجات.');
      }
      await Promise.all([loadPricingData(), onDataChanged()]);
      showNotice('تم حفظ وتحديث أسعار جميع المنتجات في قاعدة البيانات بنجاح.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ أسعار المنتجات.'
      );
    } finally {
      setSavingProducts(false);
    }
  };

  const openCreateProduct = () => {
    setErrorMsg('');
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      sortOrder: products.length + 1,
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (p: DbProduct) => {
    setErrorMsg('');
    const draft = productDrafts[p.id];
    setProductForm({
      id: p.id,
      slug: p.slug,
      nameAr: p.nameAr || '',
      name: p.name || '',
      category: p.category || 'Solid Brick',
      dimensionsMm: p.dimensionsMm || '250 × 120 × 60 mm',
      unitType: draft?.unitType || p.unitType || 'per_1000',
      pricePerThousand: Number(draft?.pricePerThousand ?? p.pricePerThousand) || 0,
      pricePerUnit: Number(draft?.pricePerUnit ?? p.pricePerUnit) || 0,
      compressiveStrengthMpa: Number(p.compressiveStrengthMpa) || 12,
      weightKg: Number(p.weightKg) || 3.1,
      piecesPerSqm: Number(p.piecesPerSqm) || 56,
      stockStatus: draft?.stockStatus || p.stockStatus || 'In Stock',
      sortOrder: Number(p.sortOrder) || 1,
      imageUrl: p.imageUrl || '/images/solid-cement-bricks.jpg',
      descriptionAr: p.descriptionAr || '',
      description: p.description || '',
      isPublished: p.isPublished !== false,
    });
    setProductModalOpen(true);
  };

  const handleSaveProductModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const arName = productForm.nameAr.trim();
    const enName = productForm.name.trim() || arName;
    if (!arName && !enName) {
      setErrorMsg('يرجى إدخال اسم المنتج بالعربية أو الإنجليزية.');
      return;
    }

    setSavingProductModal(true);
    setErrorMsg('');
    try {
      const isEdit = Boolean(productForm.id);
      const slugBase =
        productForm.slug.trim() ||
        enName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') ||
        `product-${Date.now()}`;

      const payload = {
        slug: slugBase,
        name: enName,
        nameAr: arName || enName,
        category: productForm.category || 'Solid Brick',
        dimensionsMm: productForm.dimensionsMm.trim() || '250 × 120 × 60 mm',
        unitType: productForm.unitType || 'per_1000',
        pricePerThousand: Math.max(0, Number(productForm.pricePerThousand) || 0),
        pricePerUnit: Math.max(0, Number(productForm.pricePerUnit) || 0),
        compressiveStrengthMpa: Math.max(
          0,
          Number(productForm.compressiveStrengthMpa) || 0
        ),
        weightKg: Math.max(0, Number(productForm.weightKg) || 0),
        piecesPerSqm: Math.max(1, Number(productForm.piecesPerSqm) || 1),
        stockStatus: productForm.stockStatus || 'In Stock',
        sortOrder: Math.max(0, Math.round(Number(productForm.sortOrder) || 0)),
        imageUrl: productForm.imageUrl.trim() || '/images/solid-cement-bricks.jpg',
        descriptionAr: productForm.descriptionAr.trim(),
        description: productForm.description.trim(),
        isPublished: productForm.isPublished,
      };

      const res = await authFetch(
        isEdit ? `/api/admin/products/${productForm.id}` : '/api/admin/products',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'تعذر حفظ بيانات المنتج.');
      }

      setProductModalOpen(false);
      await Promise.all([loadPricingData(), onDataChanged()]);
      showNotice(
        isEdit ? 'تم تعديل المنتج وسعره بنجاح.' : 'تم إنشاء وإضافة المنتج الجديد بنجاح.'
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ بيانات المنتج.');
    } finally {
      setSavingProductModal(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!productDeleteTarget || !canEdit) return;
    setDeletingProduct(true);
    setErrorMsg('');
    try {
      const res = await authFetch(`/api/admin/products/${productDeleteTarget.id}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'تعذر حذف المنتج.');
      }
      setProductDeleteTarget(null);
      await Promise.all([loadPricingData(), onDataChanged()]);
      showNotice('تم حذف المنتج بنجاح.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف المنتج.');
    } finally {
      setDeletingProduct(false);
    }
  };

  const openCreateDelivery = () => {
    setDeliveryForm({
      ...EMPTY_DELIVERY_FORM,
      sortOrder: deliveryRates.length + 1,
    });
    setDeliveryModalOpen(true);
  };

  const openEditDelivery = (rate: DbDeliveryRate) => {
    setDeliveryForm({
      id: rate.id,
      zoneNameAr: rate.zoneNameAr,
      zoneNameEn: rate.zoneNameEn,
      governorateAr: rate.governorateAr,
      governorateEn: rate.governorateEn,
      vehicleTypeAr: rate.vehicleTypeAr,
      vehicleTypeEn: rate.vehicleTypeEn,
      pricingMode:
        rate.pricingMode === 'per_1000' ||
        rate.pricingMode === 'per_sqm' ||
        rate.pricingMode === 'per_ton' ||
        rate.pricingMode === 'per_trip'
          ? rate.pricingMode
          : 'per_trip',
      rateEgp: Number(rate.rateEgp) || 0,
      unloadingFeeEgp: Number(rate.unloadingFeeEgp) || 0,
      maxUnitsPerTrip: Number(rate.maxUnitsPerTrip) || 10000,
      maxTonsPerTrip: Number(rate.maxTonsPerTrip) || 30,
      estimatedTimeAr: rate.estimatedTimeAr,
      estimatedTimeEn: rate.estimatedTimeEn,
      notes: rate.notes,
      sortOrder: Number(rate.sortOrder) || 0,
      isActive: rate.isActive,
    });
    setDeliveryModalOpen(true);
  };

  const handleSaveDeliveryRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSavingDelivery(true);
    setErrorMsg('');
    try {
      const isEdit = Boolean(deliveryForm.id);
      const url = isEdit
        ? `/api/admin/pricing/delivery/${deliveryForm.id}`
        : '/api/admin/pricing/delivery';
      const res = await authFetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        body: JSON.stringify(deliveryForm),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'تعذر حفظ تسعيرة التوصيل.');
      }
      setDeliveryModalOpen(false);
      await Promise.all([loadPricingData(), onDataChanged()]);
      showNotice(
        isEdit ? 'تم تعديل تسعيرة التوصيل بنجاح.' : 'تمت إضافة منطقة توصيل جديدة بنجاح.'
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ تسعيرة التوصيل.'
      );
    } finally {
      setSavingDelivery(false);
    }
  };

  const handleToggleDeliveryActive = async (rate: DbDeliveryRate) => {
    if (!canEdit) return;
    try {
      const res = await authFetch(`/api/admin/pricing/delivery/${rate.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !rate.isActive }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'تعذر تحديث الحالة.');
      }
      await loadPricingData();
      showNotice(
        !rate.isActive
          ? `تم تفعيل تسعيرة "${rate.zoneNameAr}".`
          : `تم إيقاف تسعيرة "${rate.zoneNameAr}" مؤقتاً.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تغيير حالة المنطقة.');
    }
  };

  const handleDeleteDelivery = async () => {
    if (!deleteTarget || !canEdit) return;
    setDeletingDelivery(true);
    try {
      const res = await authFetch(`/api/admin/pricing/delivery/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'تعذر حذف منطقة التوصيل.');
      }
      setDeleteTarget(null);
      await loadPricingData();
      showNotice('تم حذف منطقة التوصيل بنجاح.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف المنطقة.');
    } finally {
      setDeletingDelivery(false);
    }
  };

  // Filtered Lists
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = categoryFilter === 'All' || p.category === categoryFilter;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.nameAr.toLowerCase().includes(q) ||
        p.dimensionsMm.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [products, categoryFilter, productSearch]);

  const filteredDeliveryRates = useMemo(() => {
    const q = zoneSearch.trim().toLowerCase();
    return deliveryRates.filter((r) => {
      if (!q) return true;
      return (
        r.zoneNameAr.toLowerCase().includes(q) ||
        r.zoneNameEn.toLowerCase().includes(q) ||
        r.governorateAr.toLowerCase().includes(q) ||
        r.vehicleTypeAr.toLowerCase().includes(q)
      );
    });
  }, [deliveryRates, zoneSearch]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === calcProductId) || products[0] || null,
    [products, calcProductId]
  );

  const activeDeliveryZones = useMemo(
    () => deliveryRates.filter((r) => r.isActive),
    [deliveryRates]
  );

  const selectedZone = useMemo(
    () =>
      calcDeliveryId === 'pickup'
        ? null
        : deliveryRates.find((r) => r.id === calcDeliveryId) || null,
    [deliveryRates, calcDeliveryId]
  );

  // Active item calculation (used both standalone and as draft before adding to basket)
  const currentDraftCalc = useMemo(() => {
    if (!selectedProduct) {
      return {
        effectiveUnits: 0,
        effectiveSqm: 0,
        totalTons: 0,
        customPrice: null as number | null,
        rawCost: 0,
      };
    }
    const rawAmount = calcInputMode === 'area' ? calcAreaSqm : calcUnits;
    const { effectiveUnits, effectiveSqm, totalTons } = computeLineQuantity(
      selectedProduct,
      calcInputMode,
      rawAmount,
      calcWastagePct
    );
    const parsedCustom = Number(calcCustomPriceValue);
    const customPrice =
      calcCustomPriceEnabled &&
      calcCustomPriceValue.trim() !== '' &&
      Number.isFinite(parsedCustom) &&
      parsedCustom >= 0
        ? parsedCustom
        : null;

    const rawCost = computeProductCost(
      selectedProduct,
      effectiveUnits,
      effectiveSqm,
      customPrice
    );
    return {
      effectiveUnits,
      effectiveSqm,
      totalTons,
      customPrice,
      rawCost,
    };
  }, [
    selectedProduct,
    calcInputMode,
    calcUnits,
    calcAreaSqm,
    calcWastagePct,
    calcCustomPriceEnabled,
    calcCustomPriceValue,
  ]);

  const handleAddToBasket = () => {
    if (!selectedProduct || currentDraftCalc.effectiveUnits <= 0) return;
    const item: QuoteLineItem = {
      uid: `${selectedProduct.id}-${Date.now()}`,
      productId: selectedProduct.id,
      inputMode: calcInputMode,
      rawAmount: calcInputMode === 'area' ? calcAreaSqm : calcUnits,
      wastagePct: calcWastagePct,
      effectiveUnits: currentDraftCalc.effectiveUnits,
      effectiveSqm: currentDraftCalc.effectiveSqm,
      totalTons: currentDraftCalc.totalTons,
      customUnitBasePrice: currentDraftCalc.customPrice,
    };
    setQuoteBasket((prev) => [...prev, item]);
    showNotice(`تمت إضافة "${selectedProduct.nameAr}" إلى عرض السعر المجمع.`);
  };

  const handleRemoveBasketItem = (uid: string) => {
    setQuoteBasket((prev) => prev.filter((item) => item.uid !== uid));
  };

  // Master Quote Computation (Uses basket items if added, otherwise uses live selected product)
  const quoteSummary = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const activeLines: Array<{
      uid: string;
      product: DbProduct;
      effectiveUnits: number;
      effectiveSqm: number;
      totalTons: number;
      rawCost: number;
      customUnitBasePrice: number | null;
      isBasket: boolean;
    }> = [];

    if (quoteBasket.length > 0) {
      for (const b of quoteBasket) {
        const prod = productMap.get(b.productId);
        if (!prod) continue;
        const rawCost = computeProductCost(
          prod,
          b.effectiveUnits,
          b.effectiveSqm,
          b.customUnitBasePrice
        );
        activeLines.push({
          uid: b.uid,
          product: prod,
          effectiveUnits: b.effectiveUnits,
          effectiveSqm: b.effectiveSqm,
          totalTons: b.totalTons,
          rawCost,
          customUnitBasePrice: b.customUnitBasePrice,
          isBasket: true,
        });
      }
    } else if (selectedProduct) {
      activeLines.push({
        uid: 'live-current',
        product: selectedProduct,
        effectiveUnits: currentDraftCalc.effectiveUnits,
        effectiveSqm: currentDraftCalc.effectiveSqm,
        totalTons: currentDraftCalc.totalTons,
        rawCost: currentDraftCalc.rawCost,
        customUnitBasePrice: currentDraftCalc.customPrice,
        isBasket: false,
      });
    }

    const totalUnits = activeLines.reduce((acc, l) => acc + l.effectiveUnits, 0);
    const totalSqm = activeLines.reduce((acc, l) => acc + l.effectiveSqm, 0);
    const totalTons = activeLines.reduce((acc, l) => acc + l.totalTons, 0);
    const rawProductCost = activeLines.reduce((acc, l) => acc + l.rawCost, 0);

    const safeDiscount = Math.max(0, Math.min(50, Number(calcDiscountPct) || 0));
    const discountAmount = rawProductCost * (safeDiscount / 100);
    const netProductCost = Math.max(0, rawProductCost - discountAmount);

    let autoTrips = 0;
    let tripsUsed = 0;
    let transportCost = 0;
    let unloadingCost = 0;

    if (selectedZone && (totalUnits > 0 || totalSqm > 0)) {
      const maxUnits = Math.max(100, selectedZone.maxUnitsPerTrip || 10000);
      const maxTons = Math.max(1, selectedZone.maxTonsPerTrip || 30);
      const tripsByUnits = Math.ceil(totalUnits / maxUnits);
      const tripsByTons = Math.ceil(totalTons / maxTons);
      autoTrips = Math.max(1, tripsByUnits, tripsByTons);

      const parsedOverride = Number(calcTripOverride);
      tripsUsed =
        calcTripOverride.trim() !== '' &&
        Number.isFinite(parsedOverride) &&
        parsedOverride > 0
          ? Math.round(parsedOverride)
          : autoTrips;

      if (selectedZone.pricingMode === 'per_1000') {
        transportCost = (totalUnits / 1000) * selectedZone.rateEgp;
      } else if (selectedZone.pricingMode === 'per_sqm') {
        transportCost = totalSqm * selectedZone.rateEgp;
      } else if (selectedZone.pricingMode === 'per_ton') {
        transportCost = totalTons * selectedZone.rateEgp;
      } else {
        transportCost = tripsUsed * selectedZone.rateEgp;
      }

      unloadingCost = calcIncludeUnloading
        ? tripsUsed * (selectedZone.unloadingFeeEgp || 0)
        : 0;
    }

    const totalDeliveryCost = transportCost + unloadingCost;
    const grandTotal = netProductCost + totalDeliveryCost;
    const productSharePct =
      grandTotal > 0 ? Math.round((netProductCost / grandTotal) * 100) : 100;
    const deliverySharePct = grandTotal > 0 ? 100 - productSharePct : 0;

    const singleLine = activeLines.length === 1 ? activeLines[0] : null;
    const deliveredUnitMetric =
      singleLine && singleLine.effectiveUnits > 0
        ? singleLine.product.unitType === 'per_sqm' && singleLine.effectiveSqm > 0
          ? {
              label: 'تكلفة المتر² واصل للموقع',
              value: grandTotal / singleLine.effectiveSqm,
            }
          : {
              label: 'تكلفة الألف وحدة واصل للموقع',
              value: (grandTotal / singleLine.effectiveUnits) * 1000,
            }
        : totalTons > 0
          ? {
              label: 'متوسط تكلفة الطن واصل للموقع',
              value: grandTotal / totalTons,
            }
          : null;

    return {
      lines: activeLines,
      totalUnits,
      totalSqm,
      totalTons,
      rawProductCost,
      discountAmount,
      netProductCost,
      autoTrips,
      tripsUsed,
      transportCost,
      unloadingCost,
      totalDeliveryCost,
      grandTotal,
      productSharePct,
      deliverySharePct,
      deliveredUnitMetric,
    };
  }, [
    products,
    quoteBasket,
    selectedProduct,
    currentDraftCalc,
    selectedZone,
    calcDiscountPct,
    calcTripOverride,
    calcIncludeUnloading,
  ]);

  const buildFormattedQuoteText = () => {
    const lineItemsText = quoteSummary.lines
      .map((line, idx) => {
        const qtyDisplay =
          line.product.unitType === 'per_sqm'
            ? `${formatEgp(line.effectiveSqm)} م² (${formatEgp(line.effectiveUnits)} قطعة)`
            : `${formatEgp(line.effectiveUnits)} وحدة (~${formatEgp(line.totalTons)} طن)`;
        return `${idx + 1}. ${line.product.nameAr} (${line.product.dimensionsMm}) — الكمية: ${qtyDisplay} — السعر: ${formatEgp(line.rawCost)} ج.م`;
      })
      .join('\n');

    const deliveryText = selectedZone
      ? `التوصيل إلى: ${selectedZone.zoneNameAr} (${quoteSummary.tripsUsed} نقلة - ${selectedZone.vehicleTypeAr})\nتكلفة التوصيل${quoteSummary.unloadingCost > 0 ? ' + التفريغ' : ''}: ${formatEgp(quoteSummary.totalDeliveryCost)} ج.م`
      : 'التسليم: استلام مباشر من مصنع مراسي بالصف (بدون توصيل)';

    return [
      'عرض تسعير مبدئي — شركة مراسي للطوب الإسمنتي الآلي',
      '----------------------------------------',
      lineItemsText,
      quoteSummary.discountAmount > 0
        ? `الخصم (${calcDiscountPct}%): -${formatEgp(quoteSummary.discountAmount)} ج.م`
        : null,
      `صافي تكلفة المنتجات: ${formatEgp(quoteSummary.netProductCost)} ج.م`,
      deliveryText,
      '----------------------------------------',
      `الإجمالي النهائي التقديري: ${formatEgp(quoteSummary.grandTotal)} ج.م`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopyQuoteSummary = async () => {
    if (quoteSummary.lines.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildFormattedQuoteText());
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 3000);
    } catch {
      setErrorMsg('تعذر النسخ التلقائي إلى الحافظة.');
    }
  };

  const handleResetCalculator = () => {
    setCalcInputMode('units');
    setCalcUnits(10000);
    setCalcAreaSqm(150);
    setCalcWastagePct(5);
    setCalcCustomPriceEnabled(false);
    setCalcCustomPriceValue('');
    setCalcDiscountPct(0);
    setCalcTripOverride('');
    setQuoteBasket([]);
    showNotice('تمت إعادة ضبط الحاسبة وعرض السعر.');
  };

  const handleFillFullTruck = () => {
    if (!selectedProduct) return;
    const maxByUnits = selectedZone?.maxUnitsPerTrip || 12000;
    const weightKg = selectedProduct.weightKg || 3.1;
    const maxTons = selectedZone?.maxTonsPerTrip || 32;
    const maxByWeight = Math.floor((maxTons * 1000) / weightKg);
    const fullLoadUnits = Math.max(500, Math.min(maxByUnits, maxByWeight));

    setCalcInputMode('units');
    setCalcUnits(
      selectedProduct.unitType === 'per_sqm' && selectedProduct.piecesPerSqm > 0
        ? Math.round(fullLoadUnits / selectedProduct.piecesPerSqm)
        : Math.floor(fullLoadUnits / 500) * 500
    );
    setCalcTripOverride('1');
  };

  const stepQuantity = (delta: number) => {
    if (calcInputMode === 'area') {
      setCalcAreaSqm((prev) => Math.max(0, prev + delta));
    } else {
      setCalcUnits((prev) => Math.max(0, prev + delta));
    }
  };

  const quantityPresets =
    calcInputMode === 'area'
      ? [50, 100, 250, 500, 1000]
      : selectedProduct?.unitType === 'per_sqm'
        ? [50, 100, 250, 500, 1000]
        : [2000, 5000, 10000, 20000, 50000];

  const quantityStepSize =
    calcInputMode === 'area' || selectedProduct?.unitType === 'per_sqm' ? 25 : 1000;

  return (
    <div dir="rtl" className="space-y-6">
      {/* Top Header & Screen Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900">
              لوحة التسعير وحاسبة التكلفة التفاعلية
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
              <Lock className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>داخلية للإدارة والمبيعات فقط</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            اختر المنتج ومنطقة التوصيل لحساب السعر فوراً أو اجمع عدة منتجات في عرض سعر واحد جاهز للإرسال.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadPricingData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>

          <div className="bg-slate-100 border border-slate-200 rounded-lg p-1 inline-flex gap-1">
            <button
              type="button"
              onClick={() => setScreen('board')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                screen === 'board'
                  ? 'bg-[#0F2942] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>شاشة العرض والحاسبة</span>
            </button>
            <button
              type="button"
              onClick={() => setScreen('edit')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                screen === 'edit'
                  ? 'bg-[#0F2942] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>تعديل الأسعار (المنتجات + التوصيل)</span>
            </button>
          </div>
        </div>
      </div>

      {noticeMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 rounded-lg flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 rounded-lg flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-rose-600 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================================================= */}
      {/* SCREEN 1: INTERACTIVE WORKBENCH (CATALOG + STICKY QUOTE CALCULATOR) */}
      {/* ================================================= */}
      {screen === 'board' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* RIGHT/PRIMARY COLUMN (7/12): INTERACTIVE PRODUCTS & DELIVERY SELECTOR */}
          <div className="xl:col-span-7 space-y-5">
            {/* Switch between Products Sheet & Delivery Rates Sheet */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex bg-slate-100 p-1 rounded-lg gap-1">
                  <button
                    type="button"
                    onClick={() => setBoardViewSection('products')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                      boardViewSection === 'products'
                        ? 'bg-white text-[#0F2942] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>1. أسعار المنتجات ({products.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBoardViewSection('delivery')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                      boardViewSection === 'delivery'
                        ? 'bg-white text-[#0F2942] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>2. أسعار التوصيل ({activeDeliveryZones.length} نشط)</span>
                  </button>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('edit');
                      setEditSection(boardViewSection);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2942] hover:bg-slate-50 border border-slate-300 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3 h-3 text-[#C59B27]" />
                    <span>
                      {boardViewSection === 'products'
                        ? 'تعديل أسعار المنتجات'
                        : 'تعديل أسعار التوصيل'}
                    </span>
                  </button>
                )}
              </div>

              {/* VIEW A: INTERACTIVE PRODUCT PRICE GRID */}
              {boardViewSection === 'products' && (
                <div>
                  {/* Category Segmented Tabs + Search */}
                  <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                            categoryFilter === cat
                              ? 'bg-[#0F2942] text-white'
                              : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {CATEGORY_LABELS[cat] || cat}
                        </button>
                      ))}
                    </div>

                    <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="ابحث بالاسم أو المقاس..."
                        className="w-full pr-8 pl-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
                      />
                    </div>
                  </div>

                  {/* Interactive Clickable Product Rows */}
                  {loading ? (
                    <div className="p-6 space-y-3">
                      {[1, 2, 3, 4].map((idx) => (
                        <div
                          key={idx}
                          className="h-16 rounded-lg bg-slate-100 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="p-10 text-center space-y-3">
                      <p className="text-xs text-slate-500">
                        لا توجد منتجات مطابقة لكلمة البحث الحالية.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setProductSearch('');
                          setCategoryFilter('All');
                        }}
                        className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer"
                      >
                        عرض جميع المنتجات
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {filteredProducts.map((p) => {
                        const unitLbl = getUnitTypeLabel(p.unitType);
                        const isSelected = selectedProduct?.id === p.id;
                        return (
                          <div
                            key={p.id}
                            onClick={() => {
                              setCalcProductId(p.id);
                              setCalcCustomPriceEnabled(false);
                              setCalcCustomPriceValue('');
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setCalcProductId(p.id);
                              }
                            }}
                            className={`p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-[#0F2942]/[0.04]'
                                : 'bg-white hover:bg-slate-50/80'
                            }`}
                          >
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <div
                                className={`w-5 h-5 mt-0.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected
                                    ? 'bg-[#0F2942] border-[#0F2942] text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3" />}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="text-sm font-bold text-slate-900 truncate">
                                  {p.nameAr}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                  <span>{p.dimensionsMm}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>إجهاد {p.compressiveStrengthMpa} MPa</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{p.weightKg} كجم</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{p.piecesPerSqm} قطعة/م²</span>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={
                                      p.stockStatus === 'In Stock'
                                        ? 'text-emerald-700 font-medium'
                                        : 'text-amber-700 font-medium'
                                    }
                                  >
                                    {p.stockStatus === 'In Stock'
                                      ? 'متوفر بالمخزون'
                                      : p.stockStatus}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-4 shrink-0 mr-auto sm:mr-0">
                              <div className="text-left">
                                <div className="text-base font-extrabold text-[#0F2942] font-mono tabular-nums">
                                  {formatEgp(p.pricePerThousand)}{' '}
                                  <span className="text-[11px] font-sans font-semibold text-slate-600">
                                    ج.م / {unitLbl.shortAr}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                  القطعة: {formatEgp(p.pricePerUnit)} ج.م
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCalcProductId(p.id);
                                  setCalcCustomPriceEnabled(false);
                                  setCalcCustomPriceValue('');
                                }}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-[#0F2942] text-white'
                                    : 'bg-slate-100 hover:bg-[#0F2942] text-slate-700 hover:text-white'
                                }`}
                              >
                                {isSelected ? 'مختار بالحاسبة' : 'احسب'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* VIEW B: INTERACTIVE DELIVERY ZONES GRID */}
              {boardViewSection === 'delivery' && (
                <div>
                  <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-600">
                      اضغط على أي منطقة لاختيارها وتطبيق تكلفتها فوراً على عرض السعر.
                    </div>
                    <div className="relative min-w-[220px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={zoneSearch}
                        onChange={(e) => setZoneSearch(e.target.value)}
                        placeholder="ابحث بالمحافظة أو المنطقة..."
                        className="w-full pr-8 pl-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
                      />
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200">
                    {/* Factory Pickup Card */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setCalcDeliveryId('pickup');
                        setCalcTripOverride('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCalcDeliveryId('pickup');
                        }
                      }}
                      className={`p-4 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                        calcDeliveryId === 'pickup'
                          ? 'bg-[#0F2942]/[0.04]'
                          : 'bg-white hover:bg-slate-50/80'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-5 h-5 mt-0.5 rounded-full border flex items-center justify-center shrink-0 ${
                            calcDeliveryId === 'pickup'
                              ? 'bg-[#0F2942] border-[#0F2942] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {calcDeliveryId === 'pickup' && <Check className="w-3 h-3" />}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            استلام مباشر من مصنع مراسي — مدينة الصف (بدون توصيل)
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            تحميل مجاني على سيارات العميل من المنطقة الصناعية بالصف
                          </div>
                        </div>
                      </div>
                      <div className="text-sm font-extrabold text-emerald-700 font-mono tabular-nums">
                        0 ج.م
                      </div>
                    </div>

                    {filteredDeliveryRates.map((zone) => {
                      const modeLbl = getDeliveryModeLabel(zone.pricingMode);
                      const isSelected = calcDeliveryId === zone.id;
                      return (
                        <div
                          key={zone.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            if (!zone.isActive) return;
                            setCalcDeliveryId(zone.id);
                            setCalcTripOverride('');
                          }}
                          onKeyDown={(e) => {
                            if (zone.isActive && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              setCalcDeliveryId(zone.id);
                            }
                          }}
                          className={`p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 transition-colors ${
                            !zone.isActive
                              ? 'opacity-50 bg-slate-50 cursor-not-allowed'
                              : isSelected
                                ? 'bg-[#0F2942]/[0.04] cursor-pointer'
                                : 'bg-white hover:bg-slate-50/80 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div
                              className={`w-5 h-5 mt-0.5 rounded-full border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-[#0F2942] border-[#0F2942] text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="text-sm font-bold text-slate-900">
                                {zone.zoneNameAr}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                <span>{zone.vehicleTypeAr}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  سعة النقلة: {formatEgp(zone.maxUnitsPerTrip)} وحدة /{' '}
                                  {zone.maxTonsPerTrip} طن
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>الوصول: {zone.estimatedTimeAr}</span>
                                {!zone.isActive && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-rose-600 font-semibold">متوقف مؤقتاً</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 shrink-0 mr-auto sm:mr-0">
                            <div className="text-left">
                              <div className="text-base font-extrabold text-[#0F2942] font-mono tabular-nums">
                                {formatEgp(zone.rateEgp)}{' '}
                                <span className="text-[11px] font-sans font-semibold text-slate-600">
                                  ج.م / {modeLbl.shortAr}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                التفريغ: {formatEgp(zone.unloadingFeeEgp)} ج.م
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!zone.isActive}
                              onClick={(e) => {
                                e.stopPropagation();
                                setCalcDeliveryId(zone.id);
                                setCalcTripOverride('');
                              }}
                              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap disabled:opacity-40 ${
                                isSelected
                                  ? 'bg-[#0F2942] text-white'
                                  : 'bg-slate-100 hover:bg-[#0F2942] text-slate-700 hover:text-white'
                              }`}
                            >
                              {isSelected ? 'منطقة مختارة' : 'اختر المنطقة'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* LEFT/STICKY COLUMN (5/12): LIVE QUOTE & DELIVERY CALCULATOR WORKBENCH */}
          <div className="xl:col-span-5 xl:sticky xl:top-20 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 bg-[#0F2942] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Calculator className="w-5 h-5 text-[#C59B27] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold truncate">
                    حاسبة المنتج + التوصيل الفورية
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">
                    {selectedProduct ? selectedProduct.nameAr : 'اختر منتجاً للبدء'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleResetCalculator}
                title="إعادة ضبط"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-white/10 hover:bg-white/20 text-white rounded-md cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>تصفير</span>
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Quick Product & Mode Controls */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    طريقة الحساب والكمية
                  </span>
                  <div className="inline-flex bg-slate-100 p-0.5 rounded-md border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setCalcInputMode('units')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer whitespace-nowrap ${
                        calcInputMode === 'units'
                          ? 'bg-[#0F2942] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      بالكمية
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalcInputMode('area')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer whitespace-nowrap ${
                        calcInputMode === 'area'
                          ? 'bg-[#0F2942] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      بالمتر² + الهالك
                    </button>
                  </div>
                </div>

                {/* Stepper + Input */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stepQuantity(-quantityStepSize)}
                    aria-label="إنقاص الكمية"
                    className="w-9 h-9 rounded-md border border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <div className="relative flex-1">
                    <input
                      dir="ltr"
                      type="number"
                      min={0}
                      step={quantityStepSize}
                      value={calcInputMode === 'area' ? calcAreaSqm : calcUnits}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        if (calcInputMode === 'area') setCalcAreaSqm(v);
                        else setCalcUnits(v);
                      }}
                      className="w-full h-9 px-3 border border-slate-300 rounded-md text-sm font-mono font-bold text-slate-900 text-center outline-none focus:border-[#0F2942]"
                    />
                    <span className="text-[11px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                      {calcInputMode === 'area' || selectedProduct?.unitType === 'per_sqm'
                        ? 'م²'
                        : 'وحدة'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => stepQuantity(quantityStepSize)}
                    aria-label="زيادة الكمية"
                    className="w-9 h-9 rounded-md border border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* 1-Click Quantity Presets + Full Truckload */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {quantityPresets.map((preset) => {
                    const active =
                      (calcInputMode === 'area' ? calcAreaSqm : calcUnits) === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          if (calcInputMode === 'area') setCalcAreaSqm(preset);
                          else setCalcUnits(preset);
                          setCalcTripOverride('');
                        }}
                        className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#0F2942] border-[#0F2942] text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0F2942]'
                        }`}
                      >
                        {formatEgp(preset)}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleFillFullTruck}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    حمولة نقلة كاملة
                  </button>
                </div>

                {/* Wastage selector if in area mode */}
                {calcInputMode === 'area' && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-medium text-slate-600">
                      نسبة الهالك الموقعي:
                    </span>
                    <div className="flex items-center gap-1">
                      {[0, 3, 5, 10].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setCalcWastagePct(w)}
                          className={`px-2.5 py-1 text-[11px] font-mono rounded border cursor-pointer ${
                            calcWastagePct === w
                              ? 'bg-[#0F2942] border-[#0F2942] text-white'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          {w}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Custom negotiated rate + Add to Multi-Product Quote */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calcCustomPriceEnabled}
                      onChange={(e) => {
                        setCalcCustomPriceEnabled(e.target.checked);
                        if (e.target.checked && selectedProduct && !calcCustomPriceValue) {
                          setCalcCustomPriceValue(
                            String(
                              selectedProduct.unitType === 'per_piece'
                                ? selectedProduct.pricePerUnit
                                : selectedProduct.pricePerThousand
                            )
                          );
                        }
                      }}
                      className="w-3.5 h-3.5 rounded border-slate-300"
                    />
                    <span>سعر تفاوضي خاص لهذا العرض</span>
                  </label>

                  {calcCustomPriceEnabled && (
                    <input
                      dir="ltr"
                      type="number"
                      min={0}
                      step="1"
                      value={calcCustomPriceValue}
                      onChange={(e) => setCalcCustomPriceValue(e.target.value)}
                      placeholder="السعر المخصص"
                      className="w-28 border border-amber-300 bg-amber-50/40 rounded px-2 py-1 text-xs font-mono font-bold outline-none focus:border-[#0F2942]"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleAddToBasket}
                  disabled={!selectedProduct || currentDraftCalc.effectiveUnits <= 0}
                  className="w-full py-2 px-3 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-[#0F2942] rounded-md flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <ShoppingCart className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>
                    إضافة الصنف لقائمة العرض ({formatEgp(currentDraftCalc.rawCost)} ج.م)
                  </span>
                </button>
              </div>

              {/* Multi-Product Basket Items (if any added) */}
              {quoteBasket.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F2942]">
                    <span>الأصناف المضافة للعرض ({quoteBasket.length})</span>
                    <button
                      type="button"
                      onClick={() => setQuoteBasket([])}
                      className="text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                    >
                      مسح القائمة
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {quoteSummary.lines.map((line) => (
                      <div
                        key={line.uid}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {line.product.nameAr}
                          </div>
                          <div className="text-slate-500 font-mono tabular-nums">
                            {formatEgp(line.effectiveUnits)} وحدة ·{' '}
                            {formatEgp(line.rawCost)} ج.م
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveBasketItem(line.uid)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Delivery Zone & Trips Quick Controls */}
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>منطقة التوصيل</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setBoardViewSection('delivery')}
                    className="text-[11px] font-medium text-[#0F2942] hover:underline cursor-pointer"
                  >
                    تصفح جدول المناطق
                  </button>
                </div>

                <select
                  value={calcDeliveryId}
                  onChange={(e) => {
                    const v = e.target.value;
                    setCalcDeliveryId(v === 'pickup' ? 'pickup' : Number(v));
                    setCalcTripOverride('');
                  }}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white outline-none focus:border-[#0F2942]"
                >
                  <option value="pickup">
                    استلام من المصنع بالصف — بدون توصيل (0 ج.م)
                  </option>
                  {activeDeliveryZones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.zoneNameAr} — {formatEgp(zone.rateEgp)} ج.م (
                      {getDeliveryModeLabel(zone.pricingMode).shortAr})
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      نسبة الخصم (%)
                    </label>
                    <input
                      dir="ltr"
                      type="number"
                      min={0}
                      max={50}
                      step={0.5}
                      value={calcDiscountPct}
                      onChange={(e) =>
                        setCalcDiscountPct(
                          Math.max(0, Math.min(50, Number(e.target.value) || 0))
                        )
                      }
                      className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#0F2942]"
                    />
                  </div>
                  {selectedZone ? (
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        عدد النقلات (تلقائي: {quoteSummary.autoTrips})
                      </label>
                      <input
                        dir="ltr"
                        type="number"
                        min={1}
                        placeholder={String(quoteSummary.autoTrips)}
                        value={calcTripOverride}
                        onChange={(e) => setCalcTripOverride(e.target.value)}
                        className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#0F2942]"
                      />
                    </div>
                  ) : (
                    <div className="flex items-end pb-1.5 text-[11px] text-slate-500">
                      استلام مباشر من المصنع
                    </div>
                  )}
                </div>

                {selectedZone && selectedZone.unloadingFeeEgp > 0 && (
                  <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calcIncludeUnloading}
                      onChange={(e) => setCalcIncludeUnloading(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300"
                    />
                    <span>
                      شامل رسوم التفريغ / الونش ({formatEgp(selectedZone.unloadingFeeEgp)} ج.م × النقلة)
                    </span>
                  </label>
                )}
              </div>

              {/* Financial Breakdown & Proportional Cost Bar */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                  <span>
                    الكمية: {formatEgp(quoteSummary.totalUnits)} وحدة
                  </span>
                  <span>الوزن: ~{formatEgp(quoteSummary.totalTons)} طن</span>
                  <span>
                    {selectedZone ? `${quoteSummary.tripsUsed} نقلة` : 'بدون نقل'}
                  </span>
                </div>

                {/* Proportional Visual Bar */}
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                    <div
                      style={{ width: `${quoteSummary.productSharePct}%` }}
                      className="bg-[#0F2942] transition-all duration-200"
                    />
                    <div
                      style={{ width: `${quoteSummary.deliverySharePct}%` }}
                      className="bg-[#C59B27] transition-all duration-200"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>المنتجات ({quoteSummary.productSharePct}%)</span>
                    <span>التوصيل ({quoteSummary.deliverySharePct}%)</span>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-700">
                    <span>صافي تكلفة المنتجات:</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatEgp(quoteSummary.netProductCost)} ج.م
                    </span>
                  </div>
                  {quoteSummary.discountAmount > 0 && (
                    <div className="flex items-center justify-between text-emerald-700">
                      <span>الخصم المطبق ({calcDiscountPct}%):</span>
                      <span className="font-mono font-semibold tabular-nums">
                        - {formatEgp(quoteSummary.discountAmount)} ج.م
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-slate-700">
                    <span>التوصيل والتفريغ:</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatEgp(quoteSummary.totalDeliveryCost)} ج.م
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-[#0F2942] text-white space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      الإجمالي النهائي شامل التوصيل
                    </span>
                    <span className="text-xl font-extrabold font-mono text-[#C59B27] tabular-nums">
                      {formatEgp(quoteSummary.grandTotal)} ج.م
                    </span>
                  </div>
                  {quoteSummary.deliveredUnitMetric && (
                    <div className="flex items-center justify-between text-[11px] text-slate-300 border-t border-white/10 pt-1.5">
                      <span>{quoteSummary.deliveredUnitMetric.label}:</span>
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {formatEgp(quoteSummary.deliveredUnitMetric.value)} ج.م
                      </span>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyQuoteSummary}
                    disabled={quoteSummary.lines.length === 0}
                    className="py-2.5 px-3 text-xs font-semibold bg-[#C59B27] hover:bg-[#b58d20] text-[#0F172A] rounded-md flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ للواتساب</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuotePreviewOpen(true)}
                    disabled={quoteSummary.lines.length === 0}
                    className="py-2.5 px-3 text-xs font-semibold bg-white border border-slate-300 hover:border-[#0F2942] text-[#0F2942] rounded-md flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>معاينة / طباعة</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* SCREEN 2: EDIT PRICES (2 TYPES: PRODUCTS + DELIVERY) */}
      {/* ================================================= */}
      {screen === 'edit' && (
        <div className="space-y-5">
          {!canEdit && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              صلاحيات حسابك تسمح بعرض الأسعار واستخدام الحاسبة فقط. تعديل الأسعار الأساسية متاح لـ Super Admin و Administrator.
            </div>
          )}

          {/* Two Pricing Types Sub-navigation */}
          <div className="bg-slate-100 border border-slate-200 rounded-lg p-1 inline-flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setEditSection('products')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                editSection === 'products'
                  ? 'bg-white text-[#0F2942] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>1. تعديل أسعار جميع المنتجات ({products.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setEditSection('delivery')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                editSection === 'delivery'
                  ? 'bg-white text-[#0F2942] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Truck className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>2. تعديل أسعار التوصيل ({deliveryRates.length})</span>
            </button>
          </div>

          {/* EDIT TYPE 1: PRODUCTS + BULK PERCENT/FIXED ADJUSTER */}
          {editSection === 'products' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    جدول تسعير جميع المنتجات
                  </h2>
                  <p className="text-xs text-slate-500">
                    عدّل أي منتج فردياً أو طبّق زيادة/خصم جماعي على فئة كاملة ثم احفظ التغييرات.
                  </p>
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openCreateProduct}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#0F2942] text-[#0F2942] hover:bg-slate-50 rounded-md cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#C59B27]" />
                      <span>إضافة منتج جديد</span>
                    </button>
                    {modifiedProductIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => syncDraftsFromProducts(products)}
                        className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        تراجع عن التعديلات ({modifiedProductIds.size})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingProducts}
                      onClick={handleSaveAllProductPrices}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5 text-[#C59B27]" />
                      <span>
                        {savingProducts ? 'جاري الحفظ...' : 'حفظ جميع أسعار المنتجات'}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Bulk Quick Price Adjustment Toolbar */}
              {canEdit && (
                <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-[#0F2942]">
                    <Percent className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>تعديل جماعي سريع:</span>
                  </div>
                  <select
                    value={bulkCat}
                    onChange={(e) => setBulkCat(e.target.value)}
                    className="border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat] || cat}
                      </option>
                    ))}
                  </select>
                  <select
                    value={bulkMode}
                    onChange={(e) =>
                      setBulkMode(e.target.value as 'percent' | 'fixed')
                    }
                    className="border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs outline-none"
                  >
                    <option value="percent">نسبة مئوية (%)</option>
                    <option value="fixed">مبلغ ثابت (ج.م)</option>
                  </select>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    step="1"
                    value={bulkDelta}
                    onChange={(e) => setBulkDelta(Math.max(0, Number(e.target.value) || 0))}
                    className="w-24 border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyBulkAdjustment(1)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:border-[#0F2942] text-emerald-700 rounded-md cursor-pointer"
                  >
                    + زيادة
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyBulkAdjustment(-1)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:border-[#0F2942] text-rose-700 rounded-md cursor-pointer"
                  >
                    - خصم
                  </button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-3 px-4">المنتج</th>
                      <th className="py-3 px-3">وحدة التسعير</th>
                      <th className="py-3 px-3">السعر الأساسي (ج.م)</th>
                      <th className="py-3 px-3">سعر القطعة الواحدة</th>
                      <th className="py-3 px-3">حالة التوفر</th>
                      <th className="py-3 px-4">آخر تحديث</th>
                      {canEdit && <th className="py-3 px-4 text-left">إجراءات</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {products.map((p) => {
                      const draft = productDrafts[p.id] || {
                        id: p.id,
                        unitType: p.unitType,
                        pricePerThousand: p.pricePerThousand,
                        pricePerUnit: p.pricePerUnit,
                        stockStatus: p.stockStatus,
                      };
                      const isDirty = modifiedProductIds.has(p.id);
                      const diffPct =
                        p.pricePerThousand > 0
                          ? ((draft.pricePerThousand - p.pricePerThousand) /
                              p.pricePerThousand) *
                            100
                          : 0;
                      return (
                        <tr
                          key={p.id}
                          className={isDirty ? 'bg-amber-50/60' : 'hover:bg-slate-50/60'}
                        >
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{p.nameAr}</div>
                            <div className="text-[11px] text-slate-500">
                              {p.dimensionsMm} · {p.compressiveStrengthMpa} MPa
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <select
                              disabled={!canEdit}
                              value={draft.unitType}
                              onChange={(e) => {
                                const nextUnit = e.target.value;
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, unitType: nextUnit },
                                }));
                              }}
                              className="border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs outline-none focus:border-[#0F2942]"
                            >
                              <option value="per_1000">لكل 1,000 طوبة</option>
                              <option value="per_sqm">لكل متر مربع (م²)</option>
                              <option value="per_piece">لكل قطعة</option>
                            </select>
                          </td>
                          <td className="py-3 px-3">
                            <div className="space-y-1">
                              <input
                                dir="ltr"
                                type="number"
                                min={0}
                                step="0.5"
                                disabled={!canEdit}
                                value={draft.pricePerThousand}
                                onChange={(e) => {
                                  const nextVal = Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  );
                                  let nextUnitPrice = draft.pricePerUnit;
                                  if (draft.unitType === 'per_1000') {
                                    nextUnitPrice = Number((nextVal / 1000).toFixed(2));
                                  } else if (
                                    draft.unitType === 'per_sqm' &&
                                    p.piecesPerSqm > 0
                                  ) {
                                    nextUnitPrice = Number(
                                      (nextVal / p.piecesPerSqm).toFixed(2)
                                    );
                                  }
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      ...draft,
                                      pricePerThousand: nextVal,
                                      pricePerUnit: nextUnitPrice,
                                    },
                                  }));
                                }}
                                className="w-36 border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs font-mono font-bold text-[#0F2942] outline-none focus:border-[#0F2942]"
                              />
                              {draft.pricePerThousand !== p.pricePerThousand && (
                                <div className="text-[10px] font-mono text-amber-800 flex items-center gap-1">
                                  <span>كان {formatEgp(p.pricePerThousand)}</span>
                                  <ArrowDownLeft className="w-3 h-3" />
                                  <span>
                                    ({diffPct > 0 ? '+' : ''}
                                    {diffPct.toFixed(1)}%)
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <input
                              dir="ltr"
                              type="number"
                              min={0}
                              step="0.05"
                              disabled={!canEdit}
                              value={draft.pricePerUnit}
                              onChange={(e) => {
                                const nextUnit = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, pricePerUnit: nextUnit },
                                }));
                              }}
                              className="w-28 border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs font-mono outline-none focus:border-[#0F2942]"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <select
                              disabled={!canEdit}
                              value={draft.stockStatus}
                              onChange={(e) =>
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, stockStatus: e.target.value },
                                }))
                              }
                              className="border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs outline-none"
                            >
                              <option value="In Stock">متوفر بالمخزون</option>
                              <option value="Made to Order">تصنيع حسب الطلب</option>
                              <option value="Low Stock">مخزون محدود</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-[11px] text-slate-500">
                            {formatDateTimeShort(p.updatedAt)}
                          </td>
                          {canEdit && (
                            <td className="py-3 px-4 text-left whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditProduct(p)}
                                  className="px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded cursor-pointer"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setProductDeleteTarget(p)}
                                  aria-label="حذف المنتج"
                                  title="حذف المنتج"
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* EDIT TYPE 2: DELIVERY RATES */}
          {editSection === 'delivery' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    إدارة مناطق وأسعار التوصيل
                  </h2>
                  <p className="text-xs text-slate-500">
                    أضف أو عدّل تكلفة النقل والتفريغ وحمولة الشاحنة لكل محافظة ومنطقة.
                  </p>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={openCreateDelivery}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>إضافة منطقة توصيل</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-3 px-4">المنطقة</th>
                      <th className="py-3 px-3">نوع الشاحنة</th>
                      <th className="py-3 px-3">طريقة المحاسبة</th>
                      <th className="py-3 px-3">سعر التوصيل (ج.م)</th>
                      <th className="py-3 px-3">التفريغ (ج.م)</th>
                      <th className="py-3 px-3">الحالة</th>
                      {canEdit && <th className="py-3 px-4 text-left">إجراءات</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {deliveryRates.map((rate) => {
                      const modeLbl = getDeliveryModeLabel(rate.pricingMode);
                      return (
                        <tr key={rate.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{rate.zoneNameAr}</div>
                            <div className="text-[11px] text-slate-500">
                              {rate.governorateAr || rate.governorateEn} · {rate.estimatedTimeAr}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-700">{rate.vehicleTypeAr}</td>
                          <td className="py-3 px-3 text-slate-600">{modeLbl.ar}</td>
                          <td className="py-3 px-3 font-mono font-bold text-[#0F2942] tabular-nums">
                            {formatEgp(rate.rateEgp)}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-700 tabular-nums">
                            {formatEgp(rate.unloadingFeeEgp)}
                          </td>
                          <td className="py-3 px-3">
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => handleToggleDeliveryActive(rate)}
                              className={`px-2.5 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                                rate.isActive
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : 'bg-slate-100 border-slate-200 text-slate-500'
                              }`}
                            >
                              {rate.isActive ? 'نشط' : 'متوقف'}
                            </button>
                          </td>
                          {canEdit && (
                            <td className="py-3 px-4 text-left">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditDelivery(rate)}
                                  className="px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded cursor-pointer"
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(rate)}
                                  aria-label="حذف المنطقة"
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Formatted Quote Preview & Print Modal */}
      {quotePreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 bg-[#0F2942] text-white flex items-center justify-between">
              <div className="text-sm font-bold">
                معاينة عرض السعر المبدئي — شركة مراسي للطوب الإسمنتي
              </div>
              <button
                type="button"
                onClick={() => setQuotePreviewOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-[#0F2942]">
                    عرض تسعير تقديري (داخلي / مبيعات)
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    التاريخ: {new Date().toLocaleDateString('ar-EG')}
                  </div>
                </div>
                <div className="text-left font-mono text-[11px] text-slate-500">
                  {formatEgp(quoteSummary.totalTons)} طن إجمالي
                </div>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {quoteSummary.lines.map((line) => (
                  <div
                    key={line.uid}
                    className="p-3 flex items-center justify-between gap-3 bg-white"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{line.product.nameAr}</div>
                      <div className="text-[11px] text-slate-500">
                        {line.product.dimensionsMm} ·{' '}
                        {formatEgp(line.effectiveUnits)} وحدة (~
                        {formatEgp(line.totalTons)} طن)
                      </div>
                    </div>
                    <div className="font-mono font-bold text-[#0F2942] tabular-nums">
                      {formatEgp(line.rawCost)} ج.م
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div className="flex justify-between">
                  <span>صافي تكلفة المنتجات:</span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatEgp(quoteSummary.netProductCost)} ج.م
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>
                    التوصيل ({selectedZone ? selectedZone.zoneNameAr : 'استلام مصنع'}):
                  </span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatEgp(quoteSummary.totalDeliveryCost)} ج.م
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-300 flex justify-between text-sm font-extrabold text-[#0F2942]">
                  <span>الإجمالي النهائي شامل التوصيل:</span>
                  <span className="font-mono tabular-nums">
                    {formatEgp(quoteSummary.grandTotal)} ج.م
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md hover:border-[#0F2942] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={handleCopyQuoteSummary}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#C59B27]" />
                <span>{copiedSummary ? 'تم النسخ' : 'نسخ نص العرض'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delivery Create/Edit Modal */}
      {deliveryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-[#0F2942] text-white flex items-center justify-between">
              <div className="text-sm font-bold">
                {deliveryForm.id ? 'تعديل تسعيرة التوصيل' : 'إضافة منطقة توصيل جديدة'}
              </div>
              <button
                type="button"
                onClick={() => setDeliveryModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDeliveryRate} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    اسم المنطقة (عربي) *
                  </label>
                  <input
                    required
                    type="text"
                    value={deliveryForm.zoneNameAr}
                    onChange={(e) =>
                      setDeliveryForm({ ...deliveryForm, zoneNameAr: e.target.value })
                    }
                    placeholder="مثال: القاهرة الجديدة والتجمع"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Zone Name (English)
                  </label>
                  <input
                    dir="ltr"
                    type="text"
                    value={deliveryForm.zoneNameEn}
                    onChange={(e) =>
                      setDeliveryForm({ ...deliveryForm, zoneNameEn: e.target.value })
                    }
                    placeholder="New Cairo & 5th Settlement"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    المحافظة (عربي)
                  </label>
                  <input
                    type="text"
                    value={deliveryForm.governorateAr}
                    onChange={(e) =>
                      setDeliveryForm({ ...deliveryForm, governorateAr: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    نوع الشاحنة (عربي)
                  </label>
                  <input
                    type="text"
                    value={deliveryForm.vehicleTypeAr}
                    onChange={(e) =>
                      setDeliveryForm({ ...deliveryForm, vehicleTypeAr: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    أسلوب احتساب التوصيل
                  </label>
                  <select
                    value={deliveryForm.pricingMode}
                    onChange={(e) =>
                      setDeliveryForm({
                        ...deliveryForm,
                        pricingMode: e.target.value as DeliveryPricingMode,
                      })
                    }
                    className="w-full border border-slate-300 bg-white rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  >
                    <option value="per_trip">بالنقلة الواحدة (Per Truck Trip)</option>
                    <option value="per_1000">لكل 1,000 طوبة (Per 1,000 Units)</option>
                    <option value="per_sqm">لكل متر مربع (Per m²)</option>
                    <option value="per_ton">لكل طن (Per Ton)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    سعر التوصيل (ج.م)
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    step="10"
                    value={deliveryForm.rateEgp}
                    onChange={(e) =>
                      setDeliveryForm({
                        ...deliveryForm,
                        rateEgp: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    رسوم التفريغ / الونش للنقلة (ج.م)
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    step="10"
                    value={deliveryForm.unloadingFeeEgp}
                    onChange={(e) =>
                      setDeliveryForm({
                        ...deliveryForm,
                        unloadingFeeEgp: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    أقصى عدد وحدات للنقلة
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={100}
                    step="500"
                    value={deliveryForm.maxUnitsPerTrip}
                    onChange={(e) =>
                      setDeliveryForm({
                        ...deliveryForm,
                        maxUnitsPerTrip: Math.max(100, Number(e.target.value) || 10000),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    أقصى حمولة (طن / نقلة)
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={1}
                    step="1"
                    value={deliveryForm.maxTonsPerTrip}
                    onChange={(e) =>
                      setDeliveryForm({
                        ...deliveryForm,
                        maxTonsPerTrip: Math.max(1, Number(e.target.value) || 30),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    مدة الوصول المتوقعة (عربي)
                  </label>
                  <input
                    type="text"
                    value={deliveryForm.estimatedTimeAr}
                    onChange={(e) =>
                      setDeliveryForm({
                        ...deliveryForm,
                        estimatedTimeAr: e.target.value,
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  ملاحظات داخلية
                </label>
                <input
                  type="text"
                  value={deliveryForm.notes}
                  onChange={(e) =>
                    setDeliveryForm({ ...deliveryForm, notes: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingDelivery}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>{savingDelivery ? 'جاري الحفظ...' : 'حفظ التسعيرة'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="حذف منطقة توصيل"
        message={`هل تريد حذف تسعيرة التوصيل الخاصة بـ "${deleteTarget?.zoneNameAr || ''}"؟`}
        confirmLabel="حذف"
        loading={deletingDelivery}
        onConfirm={handleDeleteDelivery}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Product Create / Edit Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-[#0F2942] text-white flex items-center justify-between">
              <div className="text-sm font-bold">
                {productForm.id ? `تعديل المنتج: ${productForm.nameAr || productForm.name}` : 'إضافة منتج جديد'}
              </div>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProductModal} className="p-5 overflow-y-auto space-y-4">
              <div className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <img
                  src={productForm.imageUrl || '/images/solid-cement-bricks.jpg'}
                  alt="صورة المنتج"
                  className="w-20 h-14 rounded object-cover border border-slate-200 bg-white shrink-0"
                />
                <div className="flex-1 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">صورة المنتج</div>
                  <button
                    type="button"
                    onClick={() => setProductMediaOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#0F2942]" />
                    <span>اختيار / رفع صورة</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    اسم المنتج (عربي) *
                  </label>
                  <input
                    required
                    type="text"
                    value={productForm.nameAr}
                    onChange={(e) =>
                      setProductForm({ ...productForm, nameAr: e.target.value })
                    }
                    placeholder="مثال: طوب إسمنتي مصمت 25×12×6"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Product Name (English)
                  </label>
                  <input
                    dir="ltr"
                    type="text"
                    value={productForm.name}
                    onChange={(e) =>
                      setProductForm({ ...productForm, name: e.target.value })
                    }
                    placeholder="Solid Cement Brick 250x120x60"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    الفئة
                  </label>
                  <select
                    value={productForm.category}
                    onChange={(e) =>
                      setProductForm({ ...productForm, category: e.target.value })
                    }
                    className="w-full border border-slate-300 bg-white rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  >
                    <option value="Solid Brick">طوب مصمت (Solid Brick)</option>
                    <option value="Hollow Block">بلوك مفرغ (Hollow Block)</option>
                    <option value="Interlock Paver">إنترلوك (Interlock Paver)</option>
                    <option value="Curbstone">بلدورات (Curbstone)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    المقاس (مم)
                  </label>
                  <input
                    dir="ltr"
                    type="text"
                    value={productForm.dimensionsMm}
                    onChange={(e) =>
                      setProductForm({ ...productForm, dimensionsMm: e.target.value })
                    }
                    placeholder="250 × 120 × 60 mm"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    وحدة التسعير
                  </label>
                  <select
                    value={productForm.unitType}
                    onChange={(e) => {
                      const nextUnit = e.target.value;
                      let nextUnitPrice = productForm.pricePerUnit;
                      if (nextUnit === 'per_1000') {
                        nextUnitPrice = Number((productForm.pricePerThousand / 1000).toFixed(2));
                      } else if (nextUnit === 'per_sqm' && productForm.piecesPerSqm > 0) {
                        nextUnitPrice = Number(
                          (productForm.pricePerThousand / productForm.piecesPerSqm).toFixed(2)
                        );
                      } else if (nextUnit === 'per_piece') {
                        nextUnitPrice = productForm.pricePerThousand;
                      }
                      setProductForm({
                        ...productForm,
                        unitType: nextUnit,
                        pricePerUnit: nextUnitPrice,
                      });
                    }}
                    className="w-full border border-slate-300 bg-white rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  >
                    <option value="per_1000">لكل 1,000 طوبة</option>
                    <option value="per_sqm">لكل متر مربع (م²)</option>
                    <option value="per_piece">لكل قطعة</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    السعر الأساسي (ج.م)
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    step="0.5"
                    value={productForm.pricePerThousand}
                    onChange={(e) => {
                      const nextVal = Math.max(0, Number(e.target.value) || 0);
                      let nextUnitPrice = productForm.pricePerUnit;
                      if (productForm.unitType === 'per_1000') {
                        nextUnitPrice = Number((nextVal / 1000).toFixed(2));
                      } else if (
                        productForm.unitType === 'per_sqm' &&
                        productForm.piecesPerSqm > 0
                      ) {
                        nextUnitPrice = Number(
                          (nextVal / productForm.piecesPerSqm).toFixed(2)
                        );
                      } else if (productForm.unitType === 'per_piece') {
                        nextUnitPrice = nextVal;
                      }
                      setProductForm({
                        ...productForm,
                        pricePerThousand: nextVal,
                        pricePerUnit: nextUnitPrice,
                      });
                    }}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    سعر القطعة الواحدة (ج.م)
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    step="0.05"
                    value={productForm.pricePerUnit}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        pricePerUnit: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    حالة التوفر
                  </label>
                  <select
                    value={productForm.stockStatus}
                    onChange={(e) =>
                      setProductForm({ ...productForm, stockStatus: e.target.value })
                    }
                    className="w-full border border-slate-300 bg-white rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  >
                    <option value="In Stock">متوفر بالمخزون</option>
                    <option value="Made to Order">تصنيع حسب الطلب</option>
                    <option value="Low Stock">مخزون محدود</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    مقاومة الضغط (MPa)
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    step="0.5"
                    value={productForm.compressiveStrengthMpa}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        compressiveStrengthMpa: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    عدد القطع / م²
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={1}
                    step="0.5"
                    value={productForm.piecesPerSqm}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        piecesPerSqm: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    الوزن التقريبي للقطعة (كجم)
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    step="0.1"
                    value={productForm.weightKg}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        weightKg: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    ترتيب العرض
                  </label>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    value={productForm.sortOrder}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        sortOrder: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono outline-none focus:border-[#0F2942]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  وصف مختصر (عربي)
                </label>
                <textarea
                  rows={2}
                  value={productForm.descriptionAr}
                  onChange={(e) =>
                    setProductForm({ ...productForm, descriptionAr: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={productForm.isPublished}
                  onChange={(e) =>
                    setProductForm({ ...productForm, isPublished: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300"
                />
                <span>نشر المنتج في الموقع العام</span>
              </label>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingProductModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>
                    {savingProductModal
                      ? 'جاري الحفظ...'
                      : productForm.id
                        ? 'حفظ التعديلات'
                        : 'إنشاء المنتج'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MediaPickerModal
        open={productMediaOpen}
        defaultFolder="Products"
        authFetch={authFetch}
        onSelect={(url) => {
          setProductForm((prev) => ({ ...prev, imageUrl: url }));
          setProductMediaOpen(false);
        }}
        onClose={() => setProductMediaOpen(false)}
      />

      <ConfirmModal
        open={productDeleteTarget !== null}
        title="حذف منتج"
        message={`هل تريد حذف المنتج "${productDeleteTarget?.nameAr || productDeleteTarget?.name || ''}" نهائياً من جدول المنتجات والتسعير؟`}
        confirmLabel="حذف المنتج"
        loading={deletingProduct}
        onConfirm={handleDeleteProduct}
        onCancel={() => setProductDeleteTarget(null)}
      />
    </div>
  );
}
