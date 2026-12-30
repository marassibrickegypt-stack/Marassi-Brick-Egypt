import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Calculator,
  Check,
  Compass,
  FileText,
  Layers,
  MapPin,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { getTelemetrySessionId, trackTelemetryEvent } from '../lib/tracker';
import type {
  Language,
  ProductItem,
  PublicTheme,
  QuoteDraft,
  SectionId,
} from '../types/marassi';

type ActionType =
  | 'navigate_section'
  | 'view_product'
  | 'calculate_product'
  | 'open_about'
  | 'open_quote_modal';

interface SuggestedAction {
  type: ActionType;
  label: string;
  targetSection?: SectionId;
  productSlug?: string;
}

interface QuoteDraftExtract {
  productSlug?: string;
  productName?: string;
  areaSqm?: number;
  wastagePercent?: number;
  estimatedUnits?: number;
  customerName?: string;
  companyName?: string;
  phoneOrEmail?: string;
  projectLocation?: string;
  notes?: string;
  readyToSubmit?: boolean;
}

interface ChatThreadMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  actions?: SuggestedAction[];
  quoteDraft?: QuoteDraftExtract;
}

interface AiAssistantWidgetProps {
  language: Language;
  theme: PublicTheme;
  products: ProductItem[];
  hasBottomHud?: boolean;
  currentRoute?: string;
  onNavigateSection: (id: SectionId) => void;
  onOpenProduct: (slug: string, dbId?: number) => void;
  onOpenAbout: () => void;
  onCalculateForProduct: (productSlug: string) => void;
  onAttachQuote: (draft: QuoteDraft) => void;
}

const STARTER_PROMPTS: Record<Language, string[]> = {
  ar: [
    'ما أنواع الطوب والبلوك المتاحة؟',
    'احسب كمية الإنترلوك لمساحة 200 م²',
    'أريد طلب عرض سعر لمشروع',
    'أين يقع المصنع وكيف أتواصل معكم؟',
  ],
  en: [
    'What brick & block products do you offer?',
    'Estimate interlock pavers for 200 m²',
    'I would like to request a price quote',
    'Where is the factory located?',
  ],
};

function makeWelcomeMessage(language: Language): ChatThreadMessage {
  return {
    id: 'welcome',
    role: 'model',
    text:
      language === 'ar'
        ? 'أهلاً بك في مراسي للطوب الإسمنتي. أنا مساعدك الافتراضي — اسألني عن أنواع الطوب والمقاسات، احسب الكمية المطلوبة لمساحة مشروعك، أو ابدأ طلب عرض سعر مباشر.'
        : 'Welcome to Marassi Cement Brick. I am your virtual consultant — ask about our cement bricks, hollow blocks, interlock pavers, estimate project quantities, or start a quote request.',
  };
}

export function AiAssistantWidget({
  language,
  theme,
  products,
  hasBottomHud = false,
  currentRoute = '/',
  onNavigateSection,
  onOpenProduct,
  onOpenAbout,
  onCalculateForProduct,
  onAttachQuote,
}: AiAssistantWidgetProps) {
  const isLight = theme === 'light';
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatThreadMessage[]>(() => [
    makeWelcomeMessage(language),
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [failedUserText, setFailedUserText] = useState<string | null>(null);

  // Inline quote sheet state inside drawer
  const [quotePanelOpen, setQuotePanelOpen] = useState(false);
  const [qCustomerName, setQCustomerName] = useState('');
  const [qPhone, setQPhone] = useState('');
  const [qCompany, setQCompany] = useState('');
  const [qLocation, setQLocation] = useState('');
  const [qProductSlug, setQProductSlug] = useState<string>(
    () => products[0]?.id || 'solid-standard'
  );
  const [qAreaSqm, setQAreaSqm] = useState<string>('200');
  const [qNotes, setQNotes] = useState('');
  const [qSubmitting, setQSubmitting] = useState(false);
  const [qError, setQError] = useState('');

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Sync starter welcome copy when language changes and conversation hasn't begun
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [makeWelcomeMessage(language)];
      }
      return prev;
    });
  }, [language]);

  // Keep valid default product slug when live products arrive
  useEffect(() => {
    if (products.length > 0 && !products.some((p) => p.id === qProductSlug)) {
      setQProductSlug(products[0].id);
    }
  }, [products, qProductSlug]);

  // Auto-scroll to bottom on new messages or drawer open
  useEffect(() => {
    if (!isOpen) return;
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [isOpen, messages, isLoading, quotePanelOpen, errorMsg]);

  useEffect(() => {
    if (isOpen && !quotePanelOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [isOpen, quotePanelOpen]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === qProductSlug) ?? products[0],
    [products, qProductSlug]
  );

  const computedEstimate = useMemo(() => {
    const area = Math.max(0, Number(qAreaSqm) || 0);
    if (!selectedProduct || area <= 0) {
      return { units: 0, pallets: 0, tons: 0 };
    }
    const units = Math.ceil(area * selectedProduct.unitsPerSqm * 1.05);
    const pallets = units > 0 ? Math.ceil(units / selectedProduct.unitsPerPallet) : 0;
    const tons = Number(((units * selectedProduct.weightKg) / 1000).toFixed(1));
    return { units, pallets, tons };
  }, [qAreaSqm, selectedProduct]);

  const applyQuoteDraftToForm = (draft?: QuoteDraftExtract) => {
    if (!draft) return;
    if (draft.customerName) setQCustomerName(draft.customerName);
    if (draft.phoneOrEmail) setQPhone(draft.phoneOrEmail);
    if (draft.companyName) setQCompany(draft.companyName);
    if (draft.projectLocation) setQLocation(draft.projectLocation);
    if (draft.notes) setQNotes(draft.notes);
    if (draft.areaSqm && draft.areaSqm > 0) setQAreaSqm(String(draft.areaSqm));
    if (draft.productSlug) {
      const match = products.find(
        (p) =>
          p.id.toLowerCase() === draft.productSlug!.toLowerCase() ||
          p.name.en.toLowerCase().includes(draft.productSlug!.toLowerCase())
      );
      if (match) setQProductSlug(match.id);
    }
  };

  const sendMessageToApi = async (rawText: string, isRetry = false) => {
    const text = rawText.trim();
    if (!text || isLoading) return;

    setErrorMsg('');
    setFailedUserText(null);

    const priorConversation = messages.filter((m) => m.id !== 'welcome');
    let nextThread: ChatThreadMessage[];

    if (isRetry) {
      nextThread = [...messages];
    } else {
      const userMsg: ChatThreadMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text,
      };
      nextThread = [...messages, userMsg];
      setMessages(nextThread);
      setInputText('');
    }

    const payloadMessages = (isRetry
      ? nextThread.filter((m) => m.id !== 'welcome')
      : [...priorConversation, { role: 'user' as const, text }]
    ).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setIsLoading(true);
    try {
      const res = await fetch('/api/public/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: payloadMessages,
          language,
          currentRoute,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMessage =
          typeof data.error === 'string' && data.error
            ? data.error
            : language === 'ar'
              ? 'تعذر الاتصال بالمساعد الافتراضي حالياً.'
              : 'Unable to reach the AI assistant right now.';
        setErrorMsg(errMessage);
        setFailedUserText(text);
        return;
      }

      const modelMsg: ChatThreadMessage = {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'model',
        text: String(data.reply || ''),
        actions: Array.isArray(data.suggestedActions) ? data.suggestedActions : [],
        quoteDraft:
          data.quoteDraft && typeof data.quoteDraft === 'object'
            ? (data.quoteDraft as QuoteDraftExtract)
            : undefined,
      };

      if (modelMsg.quoteDraft) {
        applyQuoteDraftToForm(modelMsg.quoteDraft);
      }

      setMessages((prev) => [...prev, modelMsg]);
      trackTelemetryEvent('cta_click', { slideIndex: 1 });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : language === 'ar'
            ? 'حدث خطأ في الشبكة أثناء الاتصال بالمساعد.'
            : 'Network error while reaching the assistant.'
      );
      setFailedUserText(text);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessageToApi(inputText);
  };

  const handleResetChat = () => {
    setMessages([makeWelcomeMessage(language)]);
    setErrorMsg('');
    setFailedUserText(null);
    setQuotePanelOpen(false);
    setQError('');
  };

  const handleExecuteAction = (action: SuggestedAction, quoteDraft?: QuoteDraftExtract) => {
    if (quoteDraft) {
      applyQuoteDraftToForm(quoteDraft);
    }

    const collapseOnNarrowViewport = () => {
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsOpen(false);
      }
    };

    switch (action.type) {
      case 'navigate_section':
        if (action.targetSection) {
          onNavigateSection(action.targetSection);
          collapseOnNarrowViewport();
        }
        break;
      case 'view_product': {
        const match =
          products.find((p) => p.id === action.productSlug) ?? products[0];
        if (match) {
          onOpenProduct(match.id, match.dbId);
          collapseOnNarrowViewport();
        }
        break;
      }
      case 'calculate_product': {
        const match =
          products.find((p) => p.id === action.productSlug) ?? products[0];
        if (match) {
          onCalculateForProduct(match.id);
          collapseOnNarrowViewport();
        }
        break;
      }
      case 'open_about':
        onOpenAbout();
        collapseOnNarrowViewport();
        break;
      case 'open_quote_modal':
        setQError('');
        setQuotePanelOpen(true);
        break;
    }
  };

  const handleTransferToContactsForm = () => {
    if (!selectedProduct) return;
    const areaNum = Math.max(0, Number(qAreaSqm) || 0);
    onAttachQuote({
      productId: selectedProduct.id,
      dbProductId: selectedProduct.dbId,
      productName: selectedProduct.name[language],
      areaSqm: Number(areaNum.toFixed(1)),
      wastagePercent: 5,
      totalUnits: computedEstimate.units,
      totalPallets: computedEstimate.pallets,
      totalTons: computedEstimate.tons,
      estimatedEgp: 0,
    });
    setQuotePanelOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsOpen(false);
    }
  };

  const handleInlineQuoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setQError('');

    if (!qCustomerName.trim()) {
      setQError(language === 'ar' ? 'يرجى إدخال الاسم' : 'Please enter your name.');
      return;
    }
    if (qPhone.trim().length < 7) {
      setQError(
        language === 'ar'
          ? 'يرجى إدخال رقم هاتف أو واتساب صحيح'
          : 'Please enter a valid phone or WhatsApp number.'
      );
      return;
    }

    setQSubmitting(true);
    try {
      const areaNum = Math.max(0, Number(qAreaSqm) || 0);
      const res = await fetch('/api/public/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: qCustomerName.trim(),
          companyName: qCompany.trim(),
          phoneOrEmail: qPhone.trim(),
          email: qPhone.includes('@') ? qPhone.trim() : '',
          projectLocation: qLocation.trim(),
          projectType: selectedProduct
            ? `AI Assistant Quote (${selectedProduct.name[language]})`
            : 'AI Assistant Quote',
          selectedProductId: selectedProduct?.dbId ?? null,
          calculatedAreaSqm: areaNum,
          estimatedQuantity: computedEstimate.units,
          estimatedTotalPrice: 0,
          notes: qNotes.trim(),
          sessionId: getTelemetrySessionId(),
        }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof body.error === 'string'
            ? body.error
            : language === 'ar'
              ? 'تعذر إرسال طلب عرض السعر.'
              : 'Failed to submit quote request.'
        );
      }

      const refId = body.id ? `#${body.id}` : '';
      setQuotePanelOpen(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `q_ok_${Date.now()}`,
          role: 'model',
          text:
            language === 'ar'
              ? `تم تسجيل طلب عرض السعر بنجاح ${refId}! سيتواصل معك فريق مبيعات مراسي على الرقم (${qPhone.trim()}) في أقرب وقت لتأكيد الأسعار وموعد التوريد.`
              : `Your quotation request ${refId} has been received! Our Marassi sales team will reach out to (${qPhone.trim()}) shortly with pricing and delivery details.`,
          actions: [
            {
              type: 'open_about',
              label:
                language === 'ar'
                  ? 'عرض قنوات التواصل والخرائط'
                  : 'View Contacts & Factory Map',
            },
          ],
        },
      ]);
      setQCustomerName('');
      setQPhone('');
      setQCompany('');
      setQLocation('');
      setQNotes('');
    } catch (err: unknown) {
      setQError(
        err instanceof Error
          ? err.message
          : language === 'ar'
            ? 'حدث خطأ أثناء إرسال الطلب.'
            : 'Failed to submit inquiry.'
      );
    } finally {
      setQSubmitting(false);
    }
  };

  const renderActionIcon = (type: ActionType) => {
    switch (type) {
      case 'calculate_product':
        return <Calculator className="w-3.5 h-3.5 shrink-0 text-[#E02E3D]" aria-hidden="true" />;
      case 'view_product':
        return <Layers className="w-3.5 h-3.5 shrink-0 text-[#E02E3D]" aria-hidden="true" />;
      case 'open_about':
        return <MapPin className="w-3.5 h-3.5 shrink-0 text-[#E02E3D]" aria-hidden="true" />;
      case 'open_quote_modal':
        return <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
      default:
        return <Compass className="w-3.5 h-3.5 shrink-0 text-[#E02E3D]" aria-hidden="true" />;
    }
  };

  const showStarterChips = messages.length <= 1 && !quotePanelOpen;

  // Position cleanly opposite FloatingWhatsAppButton in both home & subpage routes
  const anchorPositionClass = hasBottomHud
    ? 'bottom-20 sm:bottom-22 end-5 sm:end-8'
    : 'bottom-6 start-5 sm:start-8';

  const drawerPositionClass = hasBottomHud
    ? 'bottom-20 sm:bottom-22 end-4 sm:end-8'
    : 'bottom-6 start-4 sm:start-8';

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={
            language === 'ar'
              ? 'فتح المساعد الافتراضي للذكاء الاصطناعي'
              : 'Open AI Virtual Assistant'
          }
          className={`fixed z-40 ${anchorPositionClass} inline-flex items-center gap-2.5 h-12 px-3.5 sm:px-4 rounded-full bg-[#E02E3D] hover:bg-[#c82231] active:scale-[0.97] text-white shadow-[0_8px_28px_rgba(224,46,61,0.4)] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            isLight ? 'ring-2 ring-white/95' : 'ring-1 ring-white/25'
          }`}
        >
          <span className="relative flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 relative z-10" aria-hidden="true" />
          </span>
          <span className="hidden sm:inline text-xs font-bold tracking-wide whitespace-nowrap">
            {language === 'ar' ? 'المساعد الذكي' : 'AI Assistant'}
          </span>
        </button>
      )}

      {isOpen && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label={
            language === 'ar'
              ? 'المساعد الافتراضي لمراسي'
              : 'Marassi Virtual AI Assistant'
          }
          className={`fixed z-50 ${drawerPositionClass} w-[calc(100vw-2rem)] sm:w-[400px] h-[min(78dvh,600px)] flex flex-col border shadow-2xl overflow-hidden transition-colors duration-200 ${
            isLight
              ? 'bg-white border-slate-300 text-slate-900 shadow-slate-900/15'
              : 'bg-[#121212] border-white/15 text-white shadow-black/70'
          }`}
        >
          {/* Header */}
          <header
            className={`px-4 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
              isLight
                ? 'bg-[#F6F7F9] border-slate-200'
                : 'bg-[#161616] border-white/10'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-[#E02E3D] text-white flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold truncate">
                  {language === 'ar' ? 'مساعد مراسي الافتراضي' : 'Marassi AI Consultant'}
                </h2>
                <p
                  className={`text-[11px] truncate ${
                    isLight ? 'text-slate-600' : 'text-white/55'
                  }`}
                >
                  {language === 'ar'
                    ? 'المنتجات · الحسابات الهندسية · عروض الأسعار'
                    : 'Products · Quantities · Instant Quote'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                title={language === 'ar' ? 'محادثة جديدة' : 'New chat'}
                aria-label={language === 'ar' ? 'بدء محادثة جديدة' : 'Start new chat'}
                className={`p-2 transition-colors cursor-pointer ${
                  isLight
                    ? 'text-slate-500 hover:text-slate-900'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title={language === 'ar' ? 'إغلاق' : 'Close'}
                aria-label={language === 'ar' ? 'إغلاق المساعد' : 'Close assistant'}
                className={`p-2 transition-colors cursor-pointer ${
                  isLight
                    ? 'text-slate-500 hover:text-slate-900'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Body: Either Inline Express Quote Form or Scrollable Chat Thread */}
          {quotePanelOpen ? (
            <form
              onSubmit={handleInlineQuoteSubmit}
              className="flex-1 overflow-y-auto p-4 space-y-3.5"
              noValidate
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/10">
                <div className="flex items-center gap-2">
                  <span className="w-[2px] h-4 bg-[#E02E3D]" aria-hidden="true" />
                  <span className="text-xs font-bold">
                    {language === 'ar' ? 'تجهيز طلب عرض سعر' : 'Express Quote Request'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setQuotePanelOpen(false)}
                  className={`text-[11px] underline underline-offset-4 cursor-pointer ${
                    isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {language === 'ar' ? 'العودة للمحادثة' : 'Back to chat'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] opacity-70">
                    {language === 'ar' ? 'الاسم بالكامل *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    value={qCustomerName}
                    onChange={(e) => setQCustomerName(e.target.value)}
                    placeholder={language === 'ar' ? 'م. أحمد محمد' : 'Your name'}
                    className={`w-full border px-3 py-2 text-xs outline-none focus:border-[#E02E3D] ${
                      isLight
                        ? 'bg-[#F6F7F9] border-slate-300 text-slate-900'
                        : 'bg-[#181818] border-white/15 text-white'
                    }`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] opacity-70">
                    {language === 'ar' ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp *'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={qPhone}
                    onChange={(e) => setQPhone(e.target.value)}
                    placeholder="010xxxxxxxx"
                    className={`w-full border px-3 py-2 text-xs font-mono-num outline-none focus:border-[#E02E3D] ${
                      isLight
                        ? 'bg-[#F6F7F9] border-slate-300 text-slate-900'
                        : 'bg-[#181818] border-white/15 text-white'
                    }`}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] opacity-70">
                  {language === 'ar' ? 'المنتج المطلوب' : 'Selected Product'}
                </label>
                <select
                  value={qProductSlug}
                  onChange={(e) => setQProductSlug(e.target.value)}
                  className={`w-full border px-3 py-2 text-xs outline-none focus:border-[#E02E3D] ${
                    isLight
                      ? 'bg-[#F6F7F9] border-slate-300 text-slate-900'
                      : 'bg-[#181818] border-white/15 text-white'
                  }`}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name[language]} ({p.dimensionsCm})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] opacity-70">
                    {language === 'ar' ? 'المساحة التقديرية (م²)' : 'Estimated Area (m²)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={qAreaSqm}
                    onChange={(e) => setQAreaSqm(e.target.value)}
                    className={`w-full border px-3 py-2 text-xs font-mono-num outline-none focus:border-[#E02E3D] ${
                      isLight
                        ? 'bg-[#F6F7F9] border-slate-300 text-slate-900'
                        : 'bg-[#181818] border-white/15 text-white'
                    }`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] opacity-70">
                    {language === 'ar' ? 'موقع المشروع' : 'Project Location'}
                  </label>
                  <input
                    type="text"
                    value={qLocation}
                    onChange={(e) => setQLocation(e.target.value)}
                    placeholder={
                      language === 'ar' ? 'مثال: العلمين / القاهرة' : 'e.g. Cairo / North Coast'
                    }
                    className={`w-full border px-3 py-2 text-xs outline-none focus:border-[#E02E3D] ${
                      isLight
                        ? 'bg-[#F6F7F9] border-slate-300 text-slate-900'
                        : 'bg-[#181818] border-white/15 text-white'
                    }`}
                  />
                </div>
              </div>

              {computedEstimate.units > 0 && (
                <div
                  className={`p-2.5 border text-[11px] font-mono-num flex items-center justify-between ${
                    isLight
                      ? 'bg-[#F6F7F9] border-slate-200 text-slate-700'
                      : 'bg-[#181818] border-white/10 text-white/80'
                  }`}
                >
                  <span>
                    {computedEstimate.units.toLocaleString()}{' '}
                    {language === 'ar' ? 'وحدة' : 'units'}
                  </span>
                  <span>
                    {computedEstimate.pallets.toLocaleString()}{' '}
                    {language === 'ar' ? 'باليتة' : 'pallets'}
                  </span>
                  <span className="text-[#E02E3D] font-semibold">
                    {computedEstimate.tons} {language === 'ar' ? 'طن' : 'tons'}
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-[11px] opacity-70">
                  {language === 'ar' ? 'الشركة / ملاحظات إضافية' : 'Company / Additional Notes'}
                </label>
                <textarea
                  rows={2}
                  value={qNotes}
                  onChange={(e) => setQNotes(e.target.value)}
                  placeholder={
                    language === 'ar'
                      ? 'ميعاد التوريد المطلوب أو أي تفاصيل أخرى...'
                      : 'Delivery schedule or technical notes...'
                  }
                  className={`w-full border px-3 py-2 text-xs outline-none resize-none focus:border-[#E02E3D] ${
                    isLight
                      ? 'bg-[#F6F7F9] border-slate-300 text-slate-900'
                      : 'bg-[#181818] border-white/15 text-white'
                  }`}
                />
              </div>

              {qError && (
                <p role="alert" className="text-xs text-[#E02E3D]">
                  {qError}
                </p>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={qSubmitting}
                  className="w-full py-2.5 px-4 bg-[#E02E3D] hover:bg-[#c82231] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {qSubmitting
                      ? '...'
                      : language === 'ar'
                        ? 'إرسال طلب عرض السعر الآن'
                        : 'Submit Quotation Request'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleTransferToContactsForm}
                  className={`w-full py-2 px-3 border text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:border-[#E02E3D]'
                      : 'border-white/15 text-white/75 hover:border-[#E02E3D]'
                  }`}
                >
                  <span>
                    {language === 'ar'
                      ? 'نقل التقدير لنموذج طلب السعر بالصفحة'
                      : 'Transfer Estimate to Page Quote Form'}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </form>
          ) : (
            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
            >
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-2 ${
                      isUser ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? 'bg-[#E02E3D] text-white'
                          : isLight
                            ? 'bg-[#F6F7F9] border border-slate-200 text-slate-900'
                            : 'bg-[#181818] border border-white/10 text-white/90'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {!isUser && msg.actions && msg.actions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                        {msg.actions.map((action, idx) => {
                          const isPrimaryQuote = action.type === 'open_quote_modal';
                          return (
                            <button
                              key={`${msg.id}_act_${idx}`}
                              type="button"
                              onClick={() => handleExecuteAction(action, msg.quoteDraft)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                                isPrimaryQuote
                                  ? 'bg-[#E02E3D] border-[#E02E3D] text-white hover:bg-[#c82231]'
                                  : isLight
                                    ? 'bg-white border-slate-300 text-slate-800 hover:border-[#E02E3D]'
                                    : 'bg-[#181818] border-white/15 text-white/85 hover:border-[#E02E3D]'
                              }`}
                            >
                              {renderActionIcon(action.type)}
                              <span>{action.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {showStarterChips && (
                <div className="space-y-2 pt-1">
                  <div
                    className={`text-[11px] font-medium ${
                      isLight ? 'text-slate-500' : 'text-white/45'
                    }`}
                  >
                    {language === 'ar' ? 'اقتراحات سريعة:' : 'Quick questions:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {STARTER_PROMPTS[language].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessageToApi(prompt)}
                        className={`text-start px-3 py-1.5 text-[11px] border transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:border-[#E02E3D] hover:text-slate-900'
                            : 'bg-[#181818] border-white/15 text-white/75 hover:border-[#E02E3D] hover:text-white'
                        }`}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isLoading && (
                <div className="flex items-start">
                  <div
                    className={`px-3.5 py-2.5 border text-xs inline-flex items-center gap-2 ${
                      isLight
                        ? 'bg-[#F6F7F9] border-slate-200 text-slate-600'
                        : 'bg-[#181818] border-white/10 text-white/65'
                    }`}
                  >
                    <span className="flex items-center gap-1" aria-hidden="true">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#E02E3D] animate-bounce" />
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#E02E3D] animate-bounce"
                        style={{ animationDelay: '0.15s' }}
                      />
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#E02E3D] animate-bounce"
                        style={{ animationDelay: '0.3s' }}
                      />
                    </span>
                    <span>
                      {language === 'ar' ? 'جاري التفكير...' : 'Thinking...'}
                    </span>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 border border-[#E02E3D]/50 bg-[#E02E3D]/10 text-xs space-y-2"
                >
                  <div className="flex items-start gap-2 text-[#E02E3D]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed">{errorMsg}</span>
                  </div>
                  {failedUserText && (
                    <button
                      type="button"
                      onClick={() => void sendMessageToApi(failedUserText, true)}
                      className="px-2.5 py-1 text-[11px] font-medium bg-[#E02E3D] text-white cursor-pointer"
                    >
                      {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Footer Input Bar (hidden when Express Quote Form is open) */}
          {!quotePanelOpen && (
            <form
              onSubmit={handleChatSubmit}
              className={`p-3 border-t flex items-center gap-2 shrink-0 ${
                isLight
                  ? 'bg-[#F6F7F9] border-slate-200'
                  : 'bg-[#161616] border-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setQError('');
                  setQuotePanelOpen(true);
                }}
                title={language === 'ar' ? 'طلب عرض سعر مباشر' : 'Quick Quote Request'}
                aria-label={
                  language === 'ar' ? 'فتح نموذج طلب عرض سعر' : 'Open quote request form'
                }
                className={`p-2.5 border transition-colors cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:border-[#E02E3D] hover:text-[#E02E3D]'
                    : 'bg-[#121212] border-white/15 text-white/75 hover:border-[#E02E3D] hover:text-[#E02E3D]'
                }`}
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
              </button>

              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={isLoading}
                placeholder={
                  language === 'ar'
                    ? 'اسأل عن المنتجات أو احسب الكميات...'
                    : 'Ask about products or request a quote...'
                }
                className={`flex-1 min-w-0 px-3 py-2 text-xs sm:text-[13px] border outline-none focus:border-[#E02E3D] transition-colors ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-[#121212] border-white/15 text-white placeholder:text-white/35'
                }`}
              />

              <button
                type="submit"
                disabled={isLoading || !inputText.trim()}
                aria-label={language === 'ar' ? 'إرسال' : 'Send message'}
                className="p-2.5 bg-[#E02E3D] hover:bg-[#c82231] disabled:opacity-40 text-white transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}
