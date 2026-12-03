import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Mail, MapPin, Phone, QrCode, X } from 'lucide-react';
import { CONTACT_DETAILS, UI_COPY } from '../../data/marassiData';
import {
  CHANNEL_META_LIST,
  normalizeExternalUrl,
  parseSocialAndQrConfig,
  resolveChannelHref,
} from '../../lib/socialAndQr';
import { trackConversionEvent } from '../../lib/analyticsEvents';
import { getTelemetrySessionId } from '../../lib/tracker';
import { ChannelIcon } from '../ChannelIcon';
import { Reveal } from '../Reveal';
import { SectionBackgroundMedia } from '../SectionBackgroundMedia';
import type {
  DbSiteConfig,
  DbSiteSection,
  Language,
  PublicTheme,
  QuoteDraft,
} from '../../types/marassi';

interface ContactsSectionProps {
  language: Language;
  theme: PublicTheme;
  config?: DbSiteConfig | null;
  section?: DbSiteSection;
  quoteDraft: QuoteDraft | null;
  onClearQuoteDraft: () => void;
  onOpenAbout: () => void;
}

export function ContactsSection({
  language,
  theme,
  config,
  section,
  quoteDraft,
  onClearQuoteDraft,
  onOpenAbout,
}: ContactsSectionProps) {
  const copy = UI_COPY[language];
  const isLight = theme === 'light';
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [projectLocation, setProjectLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const ArrowIcon = language === 'ar' ? ArrowLeft : ArrowRight;

  const socialAndQr = parseSocialAndQrConfig(config);
  const { channels, customChannels } = socialAndQr;

  const primaryPhoneVisible =
    channels.phone.visible && channels.phone.url.trim() !== '';
  const secondaryPhoneVisible =
    channels.secondaryPhone.visible && channels.secondaryPhone.url.trim() !== '';
  const emailVisible = channels.email.visible && channels.email.url.trim() !== '';
  const primaryWaVisible =
    channels.whatsapp.visible && channels.whatsapp.url.trim() !== '';
  const secondaryWaVisible =
    channels.secondaryWhatsapp.visible && channels.secondaryWhatsapp.url.trim() !== '';

  const phoneDisplay = channels.phone.url || CONTACT_DETAILS.phoneDisplay;
  const phoneHref = resolveChannelHref('phone', phoneDisplay, language);
  const secondaryPhoneDisplay = channels.secondaryPhone.url;
  const secondaryPhoneHref = resolveChannelHref(
    'secondaryPhone',
    secondaryPhoneDisplay,
    language
  );
  const emailDisplay = channels.email.url || CONTACT_DETAILS.email;
  const emailHref = resolveChannelHref('email', emailDisplay, language);

  const visibleLocationChannels = CHANNEL_META_LIST.filter(
    (m) =>
      m.category === 'location' &&
      channels[m.id]?.visible &&
      channels[m.id]?.url.trim() !== ''
  );
  const visibleSocialChannels = CHANNEL_META_LIST.filter(
    (m) =>
      m.category === 'social' &&
      channels[m.id]?.visible &&
      channels[m.id]?.url.trim() !== ''
  );
  const visibleCustomChannels = customChannels.filter(
    (c) => c.visible && c.url.trim() !== ''
  );

  const addressDisplay =
    language === 'ar'
      ? config?.addressAr || CONTACT_DETAILS.address.ar
      : config?.addressEn || CONTACT_DETAILS.address.en;
  const footerText =
    language === 'ar' ? config?.footerTextAr : config?.footerTextEn;

  const kicker =
    language === 'ar'
      ? section?.eyebrowTextAr || copy.contactsKicker
      : section?.eyebrowText || copy.contactsKicker;
  const title =
    language === 'ar'
      ? section?.headlineAr || copy.contactsTitle
      : section?.headline || copy.contactsTitle;

  const handleNextStep = () => {
    setErrorMsg('');
    if (step === 1) {
      if (!name.trim()) {
        setErrorMsg(copy.validationName);
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      const hasValidPhone = phone.trim().length >= 8;
      const hasValidEmail =
        !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
      if (!hasValidPhone || !hasValidEmail) {
        setErrorMsg(copy.validationContact);
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      handleNextStep();
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const contactLine = email.trim()
        ? `${phone.trim()} · ${email.trim()}`
        : phone.trim();

      const res = await fetch('/api/public/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: name.trim(),
          companyName: companyName.trim(),
          phoneOrEmail: contactLine,
          email: email.trim(),
          projectLocation: projectLocation.trim(),
          projectType: quoteDraft
            ? `Calculator Quote (${quoteDraft.productName})`
            : 'Direct Inquiry',
          selectedProductId: quoteDraft?.dbProductId ?? null,
          calculatedAreaSqm: quoteDraft?.areaSqm ?? 0,
          estimatedQuantity: quoteDraft?.totalUnits ?? 0,
          estimatedTotalPrice: 0,
          notes: notes.trim(),
          sessionId: getTelemetrySessionId(),
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to submit inquiry.');
      }

      setSubmitted(true);
      trackConversionEvent('quote_request', {
        location: 'contacts_form',
        productId: quoteDraft?.dbProductId ?? null,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to send request right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmitted(false);
    setStep(1);
    setName('');
    setCompanyName('');
    setPhone('');
    setEmail('');
    setProjectLocation('');
    setNotes('');
    setErrorMsg('');
  };

  return (
    <section
      id="contacts"
      data-section="contacts"
      className={`relative min-h-screen w-full border-t flex items-center py-24 px-5 sm:px-8 lg:px-12 overflow-hidden ${
        isLight
          ? 'bg-[#F6F7F9] border-slate-200'
          : 'bg-[#121212] border-white/10'
      }`}
    >
      <SectionBackgroundMedia
        mediaUrl={section?.mediaUrl}
        sources={{ mp4: '/videos/contacts-dispatch.mp4' }}
        posterUrl="/images/contacts-logistics-bay.jpg"
        theme={theme}
        language={language}
        surfaceTone="alt"
        overlayIntensity="medium"
      />
      <div className="relative z-10 max-w-[1440px] w-full mx-auto lg:pe-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <Reveal className="lg:col-span-5 space-y-10">
            <div className="flex items-stretch gap-4">
              <span className="w-[2px] shrink-0 bg-[#E02E3D]" aria-hidden="true" />
              <div className="space-y-1">
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-white/60'}`}>
                  {kicker}
                </p>
                <h2
                  className={`text-3xl sm:text-4xl font-bold ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {title}
                </h2>
              </div>
            </div>

            <div className="space-y-7 pt-2">
              <div className="flex items-start gap-4">
                <MapPin
                  className={`w-4 h-4 mt-1 shrink-0 ${
                    isLight ? 'text-slate-700' : 'text-white/70'
                  }`}
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div
                    className={`text-xs font-medium ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {copy.addressLabel}
                  </div>
                  <p
                    className={`text-xs sm:text-sm leading-relaxed max-w-sm ${
                      isLight ? 'text-slate-600' : 'text-white/55'
                    }`}
                  >
                    {addressDisplay}
                  </p>
                  {visibleLocationChannels.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                      {visibleLocationChannels.map((loc) => {
                        const href = resolveChannelHref(
                          loc.id,
                          channels[loc.id].url,
                          language
                        );
                        return (
                          <a
                            key={loc.id}
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className={`inline-flex items-center gap-1.5 text-[11px] font-medium underline underline-offset-4 hover:text-[#E02E3D] transition-colors ${
                              isLight ? 'text-slate-800' : 'text-white/80'
                            }`}
                          >
                            <span>
                              {language === 'ar'
                                ? `${loc.labelAr} ↗`
                                : `${loc.labelEn} ↗`}
                            </span>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {(primaryPhoneVisible || secondaryPhoneVisible) && (
                <div className="flex items-start gap-4">
                  <Phone
                    className={`w-4 h-4 mt-1 shrink-0 ${
                      isLight ? 'text-slate-700' : 'text-white/70'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <div
                      className={`text-xs font-medium ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {copy.phoneLabel}
                    </div>
                    <div className="flex flex-col gap-1">
                      {primaryPhoneVisible && (
                        <a
                          href={phoneHref}
                          dir="ltr"
                          onClick={() =>
                            trackConversionEvent('phone_click', {
                              location: 'contacts_section',
                              channel: 'phone',
                            })
                          }
                          className={`inline-block text-sm font-mono-num hover:text-[#E02E3D] transition-colors ${
                            isLight ? 'text-slate-700' : 'text-white/70'
                          }`}
                        >
                          {phoneDisplay}
                        </a>
                      )}
                      {secondaryPhoneVisible && secondaryPhoneDisplay !== phoneDisplay && (
                        <a
                          href={secondaryPhoneHref}
                          dir="ltr"
                          onClick={() =>
                            trackConversionEvent('phone_click', {
                              location: 'contacts_section',
                              channel: 'secondaryPhone',
                            })
                          }
                          className={`inline-block text-sm font-mono-num hover:text-[#E02E3D] transition-colors ${
                            isLight ? 'text-slate-700' : 'text-white/70'
                          }`}
                        >
                          {secondaryPhoneDisplay}
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {emailVisible && (
                <div className="flex items-start gap-4">
                  <Mail
                    className={`w-4 h-4 mt-1 shrink-0 ${
                      isLight ? 'text-slate-700' : 'text-white/70'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <div
                      className={`text-xs font-medium ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {copy.emailLabel}
                    </div>
                    <a
                      href={emailHref}
                      dir="ltr"
                      className={`inline-block text-sm font-mono-num hover:text-[#E02E3D] transition-colors ${
                        isLight ? 'text-slate-700' : 'text-white/70'
                      }`}
                    >
                      {emailDisplay}
                    </a>
                  </div>
                </div>
              )}

              {(primaryWaVisible || secondaryWaVisible) && (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {primaryWaVisible && (
                    <a
                      href={resolveChannelHref(
                        'whatsapp',
                        channels.whatsapp.url,
                        language,
                        true
                      )}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() =>
                        trackConversionEvent('whatsapp_click', {
                          location: 'contacts_section',
                          channel: 'whatsapp',
                        })
                      }
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border hover:border-[#E02E3D] transition-colors ${
                        isLight
                          ? 'border-slate-300 text-slate-800 hover:text-[#E02E3D]'
                          : 'border-white/20 text-white/90 hover:text-white'
                      }`}
                    >
                      <ChannelIcon id="whatsapp" className="w-3.5 h-3.5 text-[#25D366]" />
                      <span>
                        {language === 'ar' ? 'تواصل عبر واتساب' : 'Chat on WhatsApp'}
                      </span>
                    </a>
                  )}
                  {secondaryWaVisible && (
                    <a
                      href={resolveChannelHref(
                        'secondaryWhatsapp',
                        channels.secondaryWhatsapp.url,
                        language,
                        true
                      )}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() =>
                        trackConversionEvent('whatsapp_click', {
                          location: 'contacts_section',
                          channel: 'secondaryWhatsapp',
                        })
                      }
                      className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border hover:border-[#E02E3D] transition-colors ${
                        isLight
                          ? 'border-slate-300 text-slate-800 hover:text-[#E02E3D]'
                          : 'border-white/20 text-white/90 hover:text-white'
                      }`}
                    >
                      <ChannelIcon
                        id="secondaryWhatsapp"
                        className="w-3.5 h-3.5 text-[#25D366]"
                      />
                      <span>
                        {language === 'ar' ? 'واتساب المبيعات 2' : 'WhatsApp Sales 2'}
                      </span>
                    </a>
                  )}
                </div>
              )}

              {(visibleSocialChannels.length > 0 || visibleCustomChannels.length > 0) && (
                <div className="space-y-2.5 pt-2">
                  <div
                    className={`text-xs font-medium ${
                      isLight ? 'text-slate-600' : 'text-white/55'
                    }`}
                  >
                    {language === 'ar' ? 'منصات السوشيال ميديا' : 'Social Platforms'}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {visibleSocialChannels.map((meta) => {
                      const ch = channels[meta.id];
                      const href = resolveChannelHref(meta.id, ch.url, language);
                      return (
                        <a
                          key={meta.id}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border transition-colors hover:border-[#E02E3D] ${
                            isLight
                              ? 'border-slate-300 text-slate-800 bg-white'
                              : 'border-white/15 text-white/85 bg-[#161616]'
                          }`}
                        >
                          <ChannelIcon id={meta.id} className="w-3.5 h-3.5" />
                          <span>{language === 'ar' ? meta.labelAr : meta.labelEn}</span>
                        </a>
                      );
                    })}
                    {visibleCustomChannels.map((custom) => (
                      <a
                        key={custom.id}
                        href={normalizeExternalUrl(custom.url)}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border transition-colors hover:border-[#E02E3D] ${
                          isLight
                            ? 'border-slate-300 text-slate-800 bg-white'
                            : 'border-white/15 text-white/85 bg-[#161616]'
                        }`}
                      >
                        <ChannelIcon id="custom" className="w-3.5 h-3.5" />
                        <span>
                          {language === 'ar'
                            ? custom.nameAr || custom.nameEn
                            : custom.nameEn || custom.nameAr}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                    isLight
                      ? 'border-slate-300 hover:border-[#E02E3D] text-slate-800 bg-white'
                      : 'border-white/15 hover:border-[#E02E3D] text-white/85 bg-[#161616]'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 text-[#E02E3D]" aria-hidden="true" />
                  <span>
                    {language === 'ar'
                      ? 'بوابة التواصل والخرائط و QR الموحد'
                      : 'All Contacts, Maps & QR Hub'}
                  </span>
                </button>
              </div>

              {footerText && (
                <p
                  className={`text-[11px] pt-4 border-t max-w-sm ${
                    isLight
                      ? 'text-slate-500 border-slate-200'
                      : 'text-white/35 border-white/10'
                  }`}
                >
                  {footerText}
                </p>
              )}
            </div>
          </Reveal>

          <Reveal
            delayMs={100}
            className={`lg:col-span-7 border p-6 sm:p-10 space-y-8 ${
              isLight
                ? 'bg-white border-slate-200 shadow-2xs'
                : 'bg-[#161616] border-white/10'
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-[2px] h-5 bg-[#E02E3D]" aria-hidden="true" />
                <h3
                  className={`text-lg sm:text-xl font-bold ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {copy.formTitle}
                </h3>
              </div>
              {!submitted && (
                <span
                  className={`font-mono-num text-xs ${
                    isLight ? 'text-slate-500' : 'text-white/50'
                  }`}
                >
                  {copy.stepOf} 0{step} / 03
                </span>
              )}
            </div>

            {quoteDraft && !submitted && (
              <div
                className={`border border-[#E02E3D]/40 p-4 flex items-start justify-between gap-4 ${
                  isLight ? 'bg-[#F6F7F9]' : 'bg-[#121212]'
                }`}
              >
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-[#E02E3D]">
                    {copy.attachedQuoteBanner}
                  </div>
                  <div className={isLight ? 'text-slate-900' : 'text-white'}>
                    {quoteDraft.productName} ·{' '}
                    <span className="font-mono-num">
                      {quoteDraft.areaSqm} m² (+{quoteDraft.wastagePercent}%)
                    </span>
                  </div>
                  <div
                    className={`font-mono-num ${
                      isLight ? 'text-slate-600' : 'text-white/60'
                    }`}
                  >
                    {quoteDraft.totalUnits.toLocaleString()} units ·{' '}
                    {quoteDraft.totalPallets} pallets · {quoteDraft.totalTons} tons
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClearQuoteDraft}
                  aria-label={copy.clearQuoteDraft}
                  className={`p-1 cursor-pointer ${
                    isLight
                      ? 'text-slate-500 hover:text-slate-900'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {submitted ? (
              <div className="py-8 space-y-6">
                <div className="w-12 h-12 rounded-full border border-[#E02E3D] bg-[#E02E3D]/15 flex items-center justify-center">
                  <Check className="w-5 h-5 text-[#E02E3D]" aria-hidden="true" />
                </div>
                <div className="space-y-2">
                  <h4
                    className={`text-2xl font-bold ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {copy.successTitle}
                  </h4>
                  <p
                    className={`text-sm leading-relaxed max-w-md ${
                      isLight ? 'text-slate-600' : 'text-white/65'
                    }`}
                  >
                    {copy.successBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className={`px-5 py-2.5 text-xs font-medium border hover:border-[#E02E3D] transition-colors cursor-pointer ${
                    isLight
                      ? 'border-slate-300 text-slate-900'
                      : 'border-white/25 text-white'
                  }`}
                >
                  {copy.sendAnother}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-8" noValidate>
                {step === 1 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label
                        htmlFor="contact-name"
                        className={`block text-xs ${
                          isLight ? 'text-slate-600' : 'text-white/50'
                        }`}
                      >
                        {copy.nameLabel}
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={copy.namePlaceholder}
                        className={`w-full bg-transparent border-b focus:border-[#E02E3D] py-3 text-base sm:text-lg outline-none transition-colors ${
                          isLight
                            ? 'border-slate-300 text-slate-900 placeholder:text-slate-400'
                            : 'border-white/20 text-white placeholder:text-white/25'
                        }`}
                      />
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="contact-company"
                        className={`block text-xs ${
                          isLight ? 'text-slate-600' : 'text-white/50'
                        }`}
                      >
                        {language === 'ar'
                          ? 'اسم الشركة (اختياري)'
                          : 'Company (optional)'}
                      </label>
                      <input
                        id="contact-company"
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder={
                          language === 'ar'
                            ? 'شركة المقاولات / التطوير'
                            : 'Contractor / Developer'
                        }
                        className={`w-full bg-transparent border-b focus:border-[#E02E3D] py-3 text-base sm:text-lg outline-none transition-colors ${
                          isLight
                            ? 'border-slate-300 text-slate-900 placeholder:text-slate-400'
                            : 'border-white/20 text-white placeholder:text-white/25'
                        }`}
                      />
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label
                        htmlFor="contact-phone"
                        className={`block text-xs ${
                          isLight ? 'text-slate-600' : 'text-white/50'
                        }`}
                      >
                        {copy.phoneLabel}
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={copy.phonePlaceholder}
                        className={`w-full bg-transparent border-b focus:border-[#E02E3D] py-3 text-base outline-none font-mono-num ${
                          isLight
                            ? 'border-slate-300 text-slate-900 placeholder:text-slate-400'
                            : 'border-white/20 text-white placeholder:text-white/25'
                        }`}
                      />
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="contact-email"
                        className={`block text-xs ${
                          isLight ? 'text-slate-600' : 'text-white/50'
                        }`}
                      >
                        {copy.emailLabel}
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={copy.emailPlaceholder}
                        className={`w-full bg-transparent border-b focus:border-[#E02E3D] py-3 text-base outline-none ${
                          isLight
                            ? 'border-slate-300 text-slate-900 placeholder:text-slate-400'
                            : 'border-white/20 text-white placeholder:text-white/25'
                        }`}
                      />
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label
                        htmlFor="contact-location"
                        className={`block text-xs ${
                          isLight ? 'text-slate-600' : 'text-white/50'
                        }`}
                      >
                        {language === 'ar'
                          ? 'موقع المشروع / المحافظة'
                          : 'Project Location / City'}
                      </label>
                      <input
                        id="contact-location"
                        type="text"
                        value={projectLocation}
                        onChange={(e) => setProjectLocation(e.target.value)}
                        placeholder={
                          language === 'ar'
                            ? 'مثال: الساحل الشمالي / العلمين / القاهرة'
                            : 'e.g. North Coast / New Alamein / Cairo'
                        }
                        className={`w-full bg-transparent border-b focus:border-[#E02E3D] py-2.5 text-sm outline-none ${
                          isLight
                            ? 'border-slate-300 text-slate-900 placeholder:text-slate-400'
                            : 'border-white/20 text-white placeholder:text-white/25'
                        }`}
                      />
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="contact-notes"
                        className={`block text-xs ${
                          isLight ? 'text-slate-600' : 'text-white/50'
                        }`}
                      >
                        {copy.notesPlaceholder}
                      </label>
                      <textarea
                        id="contact-notes"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={copy.notesPlaceholder}
                        className={`w-full border focus:border-[#E02E3D] p-4 text-sm outline-none resize-none ${
                          isLight
                            ? 'bg-[#F6F7F9] border-slate-300 text-slate-900 placeholder:text-slate-400'
                            : 'bg-[#121212] border-white/15 text-white placeholder:text-white/30'
                        }`}
                      />
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <p role="alert" className="text-xs text-[#E02E3D]">
                    {errorMsg}
                  </p>
                )}

                <div
                  className={`flex items-center justify-between gap-4 pt-4 border-t ${
                    isLight ? 'border-slate-200' : 'border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {step > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg('');
                          setStep((prev) => (prev === 3 ? 2 : 1));
                        }}
                        className={`text-xs transition-colors cursor-pointer py-2 px-1 ${
                          isLight
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-white/60 hover:text-white'
                        }`}
                      >
                        {copy.prevStepBtn}
                      </button>
                    )}
                    <div className="flex items-center gap-2">
                      {[1, 2, 3].map((dot) => (
                        <span
                          key={dot}
                          className={`h-1 transition-all duration-200 ${
                            dot <= step
                              ? 'w-6 bg-[#E02E3D]'
                              : isLight
                                ? 'w-3 bg-slate-200'
                                : 'w-3 bg-white/15'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className={`group inline-flex items-center gap-3 text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50 ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    <span>
                      {submitting
                        ? '...'
                        : step === 3
                          ? copy.submitBtn
                          : copy.nextStepBtn}
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E02E3D]" aria-hidden="true" />
                    <span
                      className={`w-11 h-11 rounded-full border group-hover:border-[#E02E3D] group-hover:bg-[#E02E3D] flex items-center justify-center transition-colors ${
                        isLight
                          ? 'border-slate-300 text-slate-900 group-hover:text-white'
                          : 'border-white/25 text-white'
                      }`}
                    >
                      <ArrowIcon className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </button>
                </div>
              </form>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}
