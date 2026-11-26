import React from 'react';
import {
  Aperture,
  Atom,
  Bot,
  Box,
  Brain,
  Code2,
  Command,
  Compass,
  Cpu,
  Database,
  Feather,
  Flame,
  Globe,
  Hexagon,
  Key,
  Layers,
  type LucideIcon,
  Moon,
  Orbit,
  Radar,
  Shield,
  Sparkles,
  Terminal,
  Workflow,
  Zap,
} from 'lucide-react';
import type { HomepageConfig } from '../../lib/homepageConfig';
import { sanitizeHomepageUrl } from '../../lib/homepageConfig';
import type { BrandingSettings } from '../../lib/types';
import { useUiStore } from '../../stores/uiStore';

export const BRAND_ICON_MAP: Record<string, LucideIcon> = {
  Sparkles,
  Cpu,
  Bot,
  Terminal,
  Atom,
  Compass,
  Orbit,
  Shield,
  Zap,
  Layers,
  Box,
  Command,
  Flame,
  Globe,
  Hexagon,
  Moon,
  Aperture,
  Brain,
  Code2,
  Database,
  Feather,
  Key,
  Radar,
  Workflow,
};

interface BrandMarkProps {
  size?: number;
  showName?: boolean;
  override?: BrandingSettings;
  homepageOverride?: HomepageConfig;
  useHomepageBrand?: boolean;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 28,
  showName = false,
  override,
  homepageOverride,
  useHomepageBrand = false,
  className = '',
}) => {
  const storeBranding = useUiStore((s) => s.branding);
  const storeHomepage = useUiStore((s) => s.homepageConfig);
  const branding = override ?? storeBranding;
  const homepage = homepageOverride ?? storeHomepage;

  const displayName = useHomepageBrand ? homepage.brand.appName || branding.siteName : branding.siteName;
  const safeCustomLogoUrl =
    useHomepageBrand && (homepage.brand.logoMode === 'upload' || homepage.brand.logoMode === 'url')
      ? homepage.brand.logoUrl
        ? sanitizeHomepageUrl(homepage.brand.logoUrl)
        : null
      : null;

  const renderMark = () => {
    if (useHomepageBrand) {
      if (homepage.brand.logoMode === 'hidden' || homepage.brand.logoMode === 'text-only') {
        return null;
      }
      if (
        (homepage.brand.logoMode === 'upload' || homepage.brand.logoMode === 'url') &&
        safeCustomLogoUrl
      ) {
        return (
          <img
            src={safeCustomLogoUrl}
            alt={displayName}
            style={{ width: size, height: size }}
            className="rounded-[8px] object-contain shrink-0"
          />
        );
      }
    }

    if (branding.logoMode === 'upload' && branding.hasUploadedLogo) {
      return (
        <img
          src={`/api/branding/asset/logo?v=${branding.assetVersion}`}
          alt={displayName}
          style={{ width: size, height: size }}
          className="rounded-[8px] object-contain shrink-0"
        />
      );
    }

    if (branding.logoMode === 'icon') {
      const IconComponent = BRAND_ICON_MAP[branding.iconName] ?? Sparkles;
      return (
        <span
          className="inline-flex items-center justify-center rounded-[9px] bg-[var(--glass-strong)] border border-[var(--border-hairline)] shrink-0"
          style={{ width: size, height: size }}
        >
          <IconComponent
            style={{ width: Math.round(size * 0.58), height: Math.round(size * 0.58), color: branding.iconColor || 'var(--text)' }}
          />
        </span>
      );
    }

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="15" cy="15" r="9.5" stroke="var(--text)" strokeWidth="2.4" />
        <path
          d="M19.5 19.5L26.5 26.5"
          stroke="var(--text)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="15" cy="15" r="3" fill="var(--text)" fillOpacity="0.22" />
      </svg>
    );
  };

  if (useHomepageBrand && homepage.brand.logoMode === 'hidden') {
    return null;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 select-none ${className}`}>
      {renderMark()}
      {showName && (
        <span className="text-[15px] font-semibold tracking-tight text-[var(--text)] truncate">
          {displayName}
        </span>
      )}
    </div>
  );
};
