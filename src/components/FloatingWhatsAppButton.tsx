import { useMemo } from 'react';
import { CONTACT_DETAILS } from '../data/marassiData';
import { parseSocialAndQrConfig, resolveChannelHref } from '../lib/socialAndQr';
import { trackConversionEvent } from '../lib/analyticsEvents';
import type { DbSiteConfig, Language, PublicTheme } from '../types/marassi';
import { ChannelIcon } from './ChannelIcon';

interface FloatingWhatsAppButtonProps {
  language: Language;
  theme: PublicTheme;
  config?: DbSiteConfig | null;
  hasBottomHud?: boolean;
}

export function FloatingWhatsAppButton({
  language,
  theme,
  config,
  hasBottomHud = false,
}: FloatingWhatsAppButtonProps) {
  const isLight = theme === 'light';

  const { href, label } = useMemo(() => {
    const parsed = parseSocialAndQrConfig(config);
    const primary = parsed.channels.whatsapp;
    const secondary = parsed.channels.secondaryWhatsapp;

    const rawUrl =
      (primary?.visible && primary.url.trim()) ||
      (secondary?.visible && secondary.url.trim()) ||
      config?.whatsappNumber ||
      CONTACT_DETAILS.whatsappNumber;

    const channelId =
      primary?.visible || !secondary?.visible || !secondary.url.trim()
        ? 'whatsapp'
        : 'secondaryWhatsapp';

    const resolved = resolveChannelHref(channelId, rawUrl, language, true);
    return {
      href: resolved,
      label: language === 'ar' ? 'تواصل واتساب' : 'WhatsApp',
    };
  }, [config, language]);

  if (!href || href === '#') return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={language === 'ar' ? 'تواصل معنا عبر واتساب' : 'Chat with us on WhatsApp'}
      onClick={() =>
        trackConversionEvent('whatsapp_click', {
          location: 'floating_button',
          channel: 'whatsapp',
        })
      }
      className={`fixed z-40 inline-flex items-center gap-2.5 h-12 px-3.5 sm:px-4 rounded-full bg-[#25D366] hover:bg-[#1EBE57] active:scale-[0.97] text-white shadow-[0_8px_28px_rgba(37,211,102,0.42)] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
        isLight
          ? 'ring-2 ring-white/90'
          : 'ring-1 ring-white/25'
      } ${
        hasBottomHud
          ? 'bottom-20 sm:bottom-22 start-5 sm:start-8'
          : 'bottom-6 end-5 sm:end-8'
      }`}
    >
      <span className="relative flex items-center justify-center shrink-0">
        <span
          className="absolute inset-0 rounded-full bg-white/30 animate-ping motion-reduce:hidden"
          style={{ animationDuration: '2.8s' }}
          aria-hidden="true"
        />
        <ChannelIcon id="whatsapp" className="w-5 h-5 relative z-10" />
      </span>
      <span className="hidden sm:inline text-xs font-bold tracking-wide whitespace-nowrap">
        {label}
      </span>
    </a>
  );
}
