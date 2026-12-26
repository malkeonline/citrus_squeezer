import { useState } from 'react';
import { DetailsSection } from './DetailsSection.tsx';
import { FaqSection, SiteFooter } from './FaqAndFooter.tsx';
import { Hero } from './Hero.tsx';
import {
  LegalPolicyModal,
  type LegalPolicySection,
} from './LegalPolicyModal.tsx';
import { OrderForm } from './OrderForm.tsx';
import { QuietSection } from './QuietSection.tsx';
import { ReviewsSection } from './ReviewsSection.tsx';
import { SiteHeader } from './SiteHeader.tsx';
import { VideoHeroSection } from './VideoHeroSection.tsx';
import { VideoShowcaseSection } from './VideoShowcaseSection.tsx';
import {
  ASSET_IMAGES,
  DEFAULT_HOME_PAGE_CONFIG,
  type GalleryImagePublic,
  type HomePageConfig,
  type ProductColor,
  type ShippingOptionPublic,
  type StorePublicSettings,
  type VideoHeroConfig,
} from '../shared/types.ts';

export interface StorefrontCanvasEditorOptions {
  compactHero?: boolean;
  editorMode?: boolean;
  onReplaceHeroVideo?: () => void;
  onDeleteHeroVideo?: () => void;
  onInlineHeroChange?: (patch: Partial<VideoHeroConfig>) => void;
}

export interface StorefrontCanvasProps {
  settings: StorePublicSettings;
  homePage?: HomePageConfig;
  inventory: Record<ProductColor, number>;
  shippingOptions: ShippingOptionPublic[];
  gallery: GalleryImagePublic[];
  demoVideoUrl?: string;
  selectedColor: ProductColor;
  onSelectColor: (color: ProductColor) => void;
  onNavigate: (path: string) => void;
  editorOptions?: StorefrontCanvasEditorOptions;
}

/**
 * Single unified storefront renderer shared by both the live home page (`/`)
 * and the `/admin` visual editor canvas so both always render from the exact
 * same components, sections, and data schema.
 */
export function StorefrontCanvas({
  settings,
  homePage: incomingHomePage,
  inventory,
  shippingOptions,
  gallery,
  demoVideoUrl,
  selectedColor,
  onSelectColor,
  onNavigate,
  editorOptions,
}: StorefrontCanvasProps) {
  const [legalModalSection, setLegalModalSection] =
    useState<LegalPolicySection | null>(null);

  const homePage = incomingHomePage ?? DEFAULT_HOME_PAGE_CONFIG;
  const heroGalleryItem = gallery.find((g) => g.isHero) ?? gallery[0];
  const resolvedHeroVideoUrl =
    homePage.heroVideoUrl.trim() ||
    (heroGalleryItem?.mediaType === 'video' ? heroGalleryItem.url : '') ||
    demoVideoUrl ||
    gallery.find((g) => g.mediaType === 'video')?.url ||
    '';

  const shouldRenderVideoHero =
    homePage.heroMode === 'video'
      ? Boolean(resolvedHeroVideoUrl)
      : homePage.heroMode === 'gallery'
        ? false
        : heroGalleryItem?.mediaType === 'video';

  const isEmbeddedEditor = Boolean(editorOptions);

  return (
    <div
      className={`${
        isEmbeddedEditor ? 'w-full' : 'min-h-screen w-full'
      } max-w-full overflow-x-clip bg-background text-foreground flex flex-col`}
    >
      {homePage.announcementEnabled && homePage.announcementText.trim() && (
        <div
          className="px-4 py-2 text-center text-xs sm:text-sm font-medium text-[#F8FAFC]"
          style={{ backgroundColor: homePage.announcementBg || '#231d19' }}
        >
          {homePage.announcementText}
        </div>
      )}

      <SiteHeader
        brandName={settings.brandName}
        price={settings.price}
        ctaLabel={homePage.headerCtaLabel}
        showShareButton={homePage.showShareButton}
        onNavigate={onNavigate}
      />

      <main className="flex-1 w-full max-w-full overflow-x-clip">
        {homePage.sections
          .filter((sec) => sec.visible)
          .map((sec) => {
            if (sec.id === 'hero') {
              if (shouldRenderVideoHero && resolvedHeroVideoUrl) {
                return (
                  <VideoHeroSection
                    key={sec.id}
                    videoUrl={resolvedHeroVideoUrl}
                    config={{
                      ...homePage.heroVideoConfig,
                      headline:
                        homePage.heroVideoConfig.headline || settings.heroTitle,
                      subheadline:
                        homePage.heroVideoConfig.subheadline ||
                        settings.heroSubtitle,
                      posterUrl:
                        homePage.heroVideoConfig.posterUrl ||
                        ASSET_IMAGES.heroColors,
                    }}
                    compactPreview={Boolean(editorOptions?.compactHero)}
                    editorMode={Boolean(editorOptions?.editorMode)}
                    onReplaceVideo={editorOptions?.onReplaceHeroVideo}
                    onDeleteVideo={editorOptions?.onDeleteHeroVideo}
                    onInlineChange={editorOptions?.onInlineHeroChange}
                    ctaClassName="w-[208.391px] max-w-full font-bold text-2xl sm:text-[31px]"
                    highlights={[
                      'מלכֶּה — יבוא מקצועי ובלעדי מבית ARTEMIS יוון (Greece)',
                      'אחריות מלאה לשנה על המנוע',
                      'משלוח חינם עד הבית',
                    ]}
                    onNavigate={onNavigate}
                  />
                );
              }
              return (
                <Hero
                  key={sec.id}
                  settings={settings}
                  inventory={inventory}
                  gallery={gallery}
                  selectedColor={selectedColor}
                  onSelectColor={onSelectColor}
                />
              );
            }

            if (sec.id === 'details') {
              return (
                <DetailsSection
                  key={sec.id}
                  gallery={gallery}
                  eyebrow={homePage.detailsEyebrow}
                  title={homePage.detailsTitle}
                  features={homePage.features}
                />
              );
            }

            if (sec.id === 'video') {
              return (
                <VideoShowcaseSection
                  key={sec.id}
                  eyebrow={homePage.videoEyebrow}
                  title={homePage.videoTitle}
                  subtitle={homePage.videoSubtitle}
                  videos={homePage.videos}
                  editorPreviewEmpty={Boolean(editorOptions?.editorMode)}
                />
              );
            }

            if (sec.id === 'quiet') {
              return (
                <QuietSection
                  key={sec.id}
                  settings={settings}
                  imageUrl={homePage.quietImageUrl}
                />
              );
            }

            if (sec.id === 'reviews') {
              return (
                <ReviewsSection
                  key={sec.id}
                  eyebrow={homePage.reviewsEyebrow}
                  title={homePage.reviewsTitle}
                  subtitle={homePage.reviewsSubtitle}
                  reviews={homePage.reviews}
                />
              );
            }

            if (sec.id === 'order') {
              return (
                <OrderForm
                  key={sec.id}
                  settings={settings}
                  inventory={inventory}
                  shippingOptions={shippingOptions}
                  selectedColor={selectedColor}
                  onSelectColor={onSelectColor}
                  onOpenLegal={(section) => setLegalModalSection(section)}
                />
              );
            }

            if (sec.id === 'faq') {
              return (
                <FaqSection
                  key={sec.id}
                  eyebrow={homePage.faqEyebrow}
                  title={homePage.faqTitle}
                  items={homePage.faqs}
                />
              );
            }

            return null;
          })}
      </main>

      <SiteFooter
        settings={settings}
        onNavigate={onNavigate}
        onOpenLegal={(section) => setLegalModalSection(section)}
      />

      <LegalPolicyModal
        open={legalModalSection !== null}
        initialSection={legalModalSection ?? 'terms'}
        onClose={() => setLegalModalSection(null)}
      />
    </div>
  );
}
