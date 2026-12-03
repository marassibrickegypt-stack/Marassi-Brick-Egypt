import { GoogleGenAI, Type, type Content } from '@google/genai';
import { PRODUCTS, PROJECTS, QUALITY_STANDARDS, CONTACT_DETAILS } from '../data/marassiData.ts';
import { getPublicSiteData } from '../db/repository.ts';
import { parseSocialAndQrConfig } from './socialAndQr.ts';
import type { Language, SectionId } from '../types/marassi.ts';

export interface AssistantHistoryMessage {
  role: 'user' | 'model';
  text: string;
}

export type AssistantActionType =
  | 'navigate_section'
  | 'view_product'
  | 'calculate_product'
  | 'open_about'
  | 'open_quote_modal';

export interface AssistantSuggestedAction {
  type: AssistantActionType;
  label: string;
  targetSection?: SectionId;
  productSlug?: string;
}

export interface AssistantQuoteDraftPayload {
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

export interface AssistantChatResponse {
  reply: string;
  suggestedActions: AssistantSuggestedAction[];
  quoteDraft?: AssistantQuoteDraftPayload;
}

export class GeminiAssistantError extends Error {
  statusCode: number;
  errorCode: string;

  constructor(message: string, statusCode = 500, errorCode = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiAssistantError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

const VALID_SECTION_IDS: SectionId[] = [
  'hero',
  'about',
  'catalog',
  'calculator',
  'projects',
  'quality',
  'contacts',
];

const VALID_ACTION_TYPES: AssistantActionType[] = [
  'navigate_section',
  'view_product',
  'calculate_product',
  'open_about',
  'open_quote_modal',
];

function createAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiAssistantError(
      'GEMINI_API_KEY is not configured on the server.',
      500,
      'MISSING_API_KEY'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function buildMarassiSystemInstruction(
  language: Language,
  currentRoute?: string
): Promise<string> {
  let productsCatalogSummary = '';
  let projectsSummary = '';
  let qualitySummary = '';
  let contactSummary = '';

  try {
    const live = await getPublicSiteData();
    const socialConfig = parseSocialAndQrConfig(
      live.config
        ? {
            ...live.config,
            updatedAt:
              live.config.updatedAt instanceof Date
                ? live.config.updatedAt.toISOString()
                : String(live.config.updatedAt || ''),
          }
        : null
    );

    const productRows =
      live.products.length > 0
        ? live.products.map((p) => ({
            slug: p.slug,
            nameEn: p.name,
            nameAr: p.nameAr,
            category: p.category,
            dimensionsMm: p.dimensionsMm,
            strengthMpa: p.compressiveStrengthMpa,
            weightKg: p.weightKg,
            piecesPerSqm: p.piecesPerSqm,
            stockStatus: p.stockStatus,
            applicationsAr: p.applicationsAr,
            applicationsEn: p.applications,
          }))
        : PRODUCTS.map((p) => ({
            slug: p.id,
            nameEn: p.name.en,
            nameAr: p.name.ar,
            category: p.category,
            dimensionsMm: p.dimensionsCm,
            strengthMpa: p.strengthMpa,
            weightKg: p.weightKg,
            piecesPerSqm: p.unitsPerSqm,
            stockStatus: p.stockStatus || 'In Stock',
            applicationsAr: p.applications.ar,
            applicationsEn: p.applications.en,
          }));

    productsCatalogSummary = productRows
      .map(
        (p) =>
          `- slug: "${p.slug}" | AR: "${p.nameAr}" | EN: "${p.nameEn}" | Category: ${p.category} | Dimensions: ${p.dimensionsMm} | Strength: ${p.strengthMpa} MPa | Weight: ${p.weightKg} kg/unit | Units/m²: ${p.piecesPerSqm} | Stock: ${p.stockStatus} | Applications: ${p.applicationsAr} (${p.applicationsEn})`
      )
      .join('\n');

    const projectRows =
      live.projects.length > 0
        ? live.projects.map((pr) => ({
            titleAr: pr.titleAr || pr.title,
            titleEn: pr.title,
            locationAr: pr.locationAr || pr.location,
            areaSqm: pr.areaSqm,
            bricksSupplied: pr.bricksSupplied,
            year: pr.completionDate,
          }))
        : PROJECTS.map((pr) => ({
            titleAr: pr.title.ar,
            titleEn: pr.title.en,
            locationAr: pr.location.ar,
            areaSqm: pr.areaSqm ?? pr.metricValue,
            bricksSupplied: pr.metricUnit.ar,
            year: pr.year,
          }));

    projectsSummary = projectRows
      .slice(0, 6)
      .map(
        (pr) =>
          `- ${pr.titleAr} (${pr.titleEn}) · Location: ${pr.locationAr} · Supplied: ${pr.areaSqm} / ${pr.bricksSupplied} (${pr.year})`
      )
      .join('\n');

    const licenseRows =
      live.licenses.length > 0
        ? live.licenses.map((l) => ({
            code: l.certificateNumber,
            titleAr: l.titleAr || l.title,
            badge: l.metricBadge || l.issuingAuthority,
          }))
        : QUALITY_STANDARDS.map((q) => ({
            code: q.code,
            titleAr: q.title.ar,
            badge: q.metric,
          }));

    qualitySummary = licenseRows
      .map((l) => `- ${l.code}: ${l.titleAr} (${l.badge})`)
      .join('\n');

    const visiblePhones: string[] = [];
    if (socialConfig.channels.phone.visible && socialConfig.channels.phone.url.trim()) {
      visiblePhones.push(socialConfig.channels.phone.url.trim());
    }
    if (
      socialConfig.channels.secondaryPhone.visible &&
      socialConfig.channels.secondaryPhone.url.trim()
    ) {
      visiblePhones.push(socialConfig.channels.secondaryPhone.url.trim());
    }
    const visibleWa =
      socialConfig.channels.whatsapp.visible && socialConfig.channels.whatsapp.url.trim()
        ? socialConfig.channels.whatsapp.url.trim()
        : '';
    const visibleEmail =
      socialConfig.channels.email.visible && socialConfig.channels.email.url.trim()
        ? socialConfig.channels.email.url.trim()
        : '';

    const addrAr = live.config?.addressAr || CONTACT_DETAILS.address.ar;
    const addrEn = live.config?.addressEn || CONTACT_DETAILS.address.en;
    const capacity = live.config?.dailyCapacity || '3';
    const yearsExp = live.config?.yearsExperience || '+10';

    contactSummary = [
      `Factory & HQ Address: ${addrAr} (${addrEn})`,
      `Daily Capacity: ${capacity} automated lines | Experience: ${yearsExp} years`,
      visiblePhones.length > 0 ? `Visible Sales Phones: ${visiblePhones.join(', ')}` : '',
      visibleWa ? `Visible WhatsApp: ${visibleWa}` : '',
      visibleEmail ? `Visible Email: ${visibleEmail}` : '',
      `Official Links & QR Hub: /about`,
    ]
      .filter(Boolean)
      .join('\n');
  } catch {
    productsCatalogSummary = PRODUCTS.map(
      (p) =>
        `- slug: "${p.id}" | AR: "${p.name.ar}" | EN: "${p.name.en}" | Dimensions: ${p.dimensionsCm} | Strength: ${p.strengthMpa} MPa | Units/m²: ${p.unitsPerSqm}`
    ).join('\n');
    contactSummary = `Address: ${CONTACT_DETAILS.address.ar}`;
  }

  return `You are the official AI Technical & Sales Consultant for Marassi Brick (مراسي للطوب الإسمنتي — "طوبة فوق طوبة… بنبني الثقة"), a premier automated cement brick, hollow concrete block, interlock paver, and curbstone manufacturer in Egypt (El Saff Industrial Zone, serving Cairo, Alexandria, North Coast / El Alamein, and nationwide projects).

Active UI language: ${language === 'ar' ? 'Arabic (العربية)' : 'English'}.
Current route: ${currentRoute || '/'}.

Your primary mission:
1. Help customers browse the website seamlessly by recommending relevant sections:
   - "hero" (الرئيسية / Overview)
   - "about" (عن المصنع / About company)
   - "catalog" (كتالوج المنتجات / Products)
   - "calculator" (حاسبة الكميات الهندسية / Engineering Calculator)
   - "projects" (المشاريع المنفذة / Projects)
   - "quality" (الجودة والشهادات / Quality & Specs)
   - "contacts" (اطلب عرض سعر / Request Quote & Contacts)
   - Or open the unified Links, Maps & QR Hub ("open_about" -> /about).
2. Answer technical and product questions accurately using ONLY the live product catalog below. Explain dimensions, compressive strength (MPa), weight, pieces per m², and best construction applications.
3. Calculate quantity estimates accurately when a customer provides wall/paving area (m²) or wall length × height:
   - Formula: ceil(areaSqm * piecesPerSqm * (1 + wastagePercent / 100)), default wastagePercent = 5%.
4. Help customers prepare or submit a quotation request:
   - STRICT POLICY ON PRICING: Public unit prices are NOT listed on the website or revealed by you because pricing depends on volume, delivery distance, and daily cement rates. Never invent or guess prices in EGP! Instead, guide the customer to submit a quick quote request so sales responds with an exact factory quotation.
   - Whenever the customer wants a quote (or specifies a product + area/location/contact details), populate \`quoteDraft\` cleanly and add an action of type \`open_quote_modal\` (label e.g. "إرسال طلب عرض سعر الآن" or "Submit Quote Request") so they can submit in 1 click!
   - If the customer hasn't shared their name, phone/WhatsApp number, or project location yet while asking for a quote, politely ask for them (or invite them to click the Submit Quote Request button directly).

Style & Length Rules:
- Always respond in the language the user is writing in (default to friendly, clear Egyptian/Modern Standard Arabic when user writes in Arabic; English when user writes in English).
- Keep replies concise, practical, and well-structured (2–5 short sentences or crisp bullet points). Avoid fluff.
- Keep suggestedActions to 0–3 directly relevant buttons using ONLY exact section IDs or exact product slugs from the catalog below.

LIVE PRODUCT CATALOG:
${productsCatalogSummary}

RECENT REFERENCE PROJECTS:
${projectsSummary}

QUALITY & CERTIFICATIONS:
${qualitySummary}

FACTORY & CONTACT DETAILS:
${contactSummary}`;
}

function normalizeModelError(err: unknown): GeminiAssistantError {
  if (err instanceof GeminiAssistantError) return err;

  const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = rawMsg.toLowerCase();

  let statusCode = 500;
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const s = Number((err as { status?: unknown }).status);
    if (Number.isFinite(s) && s >= 400 && s < 600) statusCode = s;
  }

  if (
    statusCode === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    statusCode === 400
  ) {
    const code = lower.includes('permission_denied')
      ? 'PERMISSION_DENIED'
      : lower.includes('api_key')
        ? 'API_KEY_INVALID'
        : 'BAD_REQUEST';
    return new GeminiAssistantError(
      code === 'PERMISSION_DENIED' || code === 'API_KEY_INVALID'
        ? 'Gemini API key is missing permissions or invalid. Please check Settings > Secrets.'
        : rawMsg,
      statusCode === 403 ? 403 : 400,
      code
    );
  }

  if (statusCode === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return new GeminiAssistantError(
      'AI assistant rate limit reached. Please wait a moment and try again.',
      429,
      'RESOURCE_EXHAUSTED'
    );
  }

  if (statusCode === 404 || lower.includes('not_found')) {
    return new GeminiAssistantError(
      'Configured Gemini model was not found.',
      404,
      'NOT_FOUND'
    );
  }

  return new GeminiAssistantError(rawMsg || 'Failed to communicate with Gemini AI.', 502, 'UPSTREAM_ERROR');
}

function isRetryableTransientError(err: unknown): boolean {
  if (err instanceof GeminiAssistantError) {
    return err.statusCode >= 500 && err.errorCode !== 'MISSING_API_KEY';
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed') ||
    msg.includes('unavailable')
  );
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'Concise, accurate conversational answer in the customer language.',
    },
    suggestedActions: {
      type: Type.ARRAY,
      description: 'Up to 3 helpful UI navigation or action buttons.',
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            description:
              'Action type: navigate_section, view_product, calculate_product, open_about, or open_quote_modal.',
          },
          label: {
            type: Type.STRING,
            description: 'Short clickable button label in customer language.',
          },
          targetSection: {
            type: Type.STRING,
            description: 'Exact section ID for navigate_section.',
          },
          productSlug: {
            type: Type.STRING,
            description: 'Exact catalog product slug for view_product or calculate_product.',
          },
        },
        required: ['type', 'label'],
      },
    },
    quoteDraft: {
      type: Type.OBJECT,
      description: 'Optional quotation draft extracted from conversation context.',
      properties: {
        productSlug: { type: Type.STRING },
        productName: { type: Type.STRING },
        areaSqm: { type: Type.NUMBER },
        wastagePercent: { type: Type.NUMBER },
        estimatedUnits: { type: Type.NUMBER },
        customerName: { type: Type.STRING },
        companyName: { type: Type.STRING },
        phoneOrEmail: { type: Type.STRING },
        projectLocation: { type: Type.STRING },
        notes: { type: Type.STRING },
        readyToSubmit: { type: Type.BOOLEAN },
      },
    },
  },
  required: ['reply', 'suggestedActions'],
};

export async function runMarassiAssistantChat(params: {
  messages: AssistantHistoryMessage[];
  language: Language;
  currentRoute?: string;
}): Promise<AssistantChatResponse> {
  const cleanMessages = params.messages
    .filter(
      (m): m is AssistantHistoryMessage =>
        (m.role === 'user' || m.role === 'model') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0
    )
    .slice(-20);

  if (cleanMessages.length === 0) {
    throw new GeminiAssistantError('At least one user message is required.', 400, 'EMPTY_MESSAGE');
  }

  const lastMessage = cleanMessages[cleanMessages.length - 1];
  if (lastMessage.role !== 'user') {
    throw new GeminiAssistantError('The latest message must come from the user.', 400, 'INVALID_TURN');
  }

  const ai = createAiClient();
  const systemInstruction = await buildMarassiSystemInstruction(
    params.language,
    params.currentRoute
  );

  // Build alternating history strictly preceding the final user turn
  const priorMessages = cleanMessages.slice(0, -1);
  const history: Content[] = [];
  for (const msg of priorMessages) {
    const trimmed = msg.text.trim().slice(0, 4000);
    if (!trimmed) continue;
    // Ensure history starts with 'user' turn for valid Gemini multi-turn chat
    if (history.length === 0 && msg.role !== 'user') {
      continue;
    }
    const prev = history[history.length - 1];
    if (prev && prev.role === msg.role) {
      prev.parts?.push({ text: trimmed });
    } else {
      history.push({ role: msg.role, parts: [{ text: trimmed }] });
    }
  }
  // Ensure prior history ends on a model turn before sendMessage(user)
  if (history.length > 0 && history[history.length - 1].role === 'user') {
    history.pop();
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      });

      const response = await chat.sendMessage({
        message: lastMessage.text.trim().slice(0, 4000),
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new GeminiAssistantError(
          'Empty response received from Gemini AI.',
          502,
          'EMPTY_MODEL_RESPONSE'
        );
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        return {
          reply: rawText,
          suggestedActions: [],
        };
      }

      const reply =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : params.language === 'ar'
            ? 'كيف يمكنني مساعدتك اليوم في منتجات مراسي أو طلب عرض السعر؟'
            : 'How can I help you explore Marassi Brick products or request a quotation today?';

      const rawActions = Array.isArray(parsed.suggestedActions)
        ? parsed.suggestedActions
        : [];

      const suggestedActions: AssistantSuggestedAction[] = [];
      for (const item of rawActions.slice(0, 3)) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as Record<string, unknown>;
        const actionType = String(obj.type || '') as AssistantActionType;
        const label = typeof obj.label === 'string' ? obj.label.trim() : '';
        if (!VALID_ACTION_TYPES.includes(actionType) || !label) continue;

        const targetSectionRaw =
          typeof obj.targetSection === 'string' ? obj.targetSection.trim() : undefined;
        const targetSection =
          targetSectionRaw && VALID_SECTION_IDS.includes(targetSectionRaw as SectionId)
            ? (targetSectionRaw as SectionId)
            : undefined;

        const productSlug =
          typeof obj.productSlug === 'string' && obj.productSlug.trim()
            ? obj.productSlug.trim()
            : undefined;

        suggestedActions.push({
          type: actionType,
          label,
          targetSection,
          productSlug,
        });
      }

      let quoteDraft: AssistantQuoteDraftPayload | undefined;
      if (parsed.quoteDraft && typeof parsed.quoteDraft === 'object') {
        const q = parsed.quoteDraft as Record<string, unknown>;
        const cleanDraft: AssistantQuoteDraftPayload = {
          productSlug: typeof q.productSlug === 'string' ? q.productSlug.trim() : undefined,
          productName: typeof q.productName === 'string' ? q.productName.trim() : undefined,
          areaSqm:
            typeof q.areaSqm === 'number' && Number.isFinite(q.areaSqm) && q.areaSqm > 0
              ? q.areaSqm
              : undefined,
          wastagePercent:
            typeof q.wastagePercent === 'number' &&
            Number.isFinite(q.wastagePercent) &&
            q.wastagePercent >= 0
              ? q.wastagePercent
              : undefined,
          estimatedUnits:
            typeof q.estimatedUnits === 'number' &&
            Number.isFinite(q.estimatedUnits) &&
            q.estimatedUnits > 0
              ? Math.round(q.estimatedUnits)
              : undefined,
          customerName: typeof q.customerName === 'string' ? q.customerName.trim() : undefined,
          companyName: typeof q.companyName === 'string' ? q.companyName.trim() : undefined,
          phoneOrEmail: typeof q.phoneOrEmail === 'string' ? q.phoneOrEmail.trim() : undefined,
          projectLocation:
            typeof q.projectLocation === 'string' ? q.projectLocation.trim() : undefined,
          notes: typeof q.notes === 'string' ? q.notes.trim() : undefined,
          readyToSubmit: Boolean(q.readyToSubmit),
        };
        if (Object.values(cleanDraft).some((v) => v !== undefined && v !== false && v !== '')) {
          quoteDraft = cleanDraft;
        }
      }

      return {
        reply,
        suggestedActions,
        quoteDraft,
      };
    } catch (err) {
      lastError = err;
      if (attempt < 2 && isRetryableTransientError(err)) {
        await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
        continue;
      }
      throw normalizeModelError(err);
    }
  }

  throw normalizeModelError(lastError);
}
