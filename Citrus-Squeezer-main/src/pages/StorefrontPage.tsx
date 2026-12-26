import { useEffect, useState } from 'react';
import { StorefrontCanvas } from '../components/StorefrontCanvas.tsx';
import {
  ASSET_IMAGES,
  DEFAULT_HOME_PAGE_CONFIG,
  type ProductColor,
  type StorefrontPayload,
} from '../shared/types.ts';

const FALLBACK_STOREFRONT: StorefrontPayload = {
  settings: {
    brandName: 'מלכֶּה',
    heroEyebrow: 'מלכֶּה — יבוא מקצועי ובלעדי מבית ARTEMIS יוון (Greece)',
    heroTitle: 'מסחטת הדרים המקצועית Citrus Squeezer',
    heroSubtitle:
      'עוצמה תעשייתית בגוף אלומיניום יצוק ובפעולה שקטה במיוחד — מותאמת למטבח הביתי, לבתי קפה ולמסעדות שמתעקשים על מיץ סחוט טרי בכל כוס.',
    productName: 'מסחטת הדרים המקצועית Citrus Squeezer',
    invoiceName: 'מסחטת הדרים מקצועית מלכֶּה Citrus Squeezer',
    catalogNumber: 'MLK-CS-1500',
    price: 1999,
    maxQuantity: 5,
    quietBadge: 'עבודה שקטה לבר ולמטבח',
    quietTitle: 'שקט מופתי גם בשעות העומס של בית הקפה',
    quietText:
      'מנוע השראה אסינכרוני 1/6 כ״ס עם הגנה תרמית מובנית וגוף אלומיניום כבד במשקל 6 ק״ג מבטלים רעידות ורעש מיותר — כך שאפשר לסחוט מאות כוסות ביום ממש ליד האורחים בלי להפריע לשיחה.',
    footerText:
      'מלכֶּה — יבוא מקצועי ובלעדי מבית ARTEMIS יוון (Greece). מסחטות הדרים מקצועיות למטבח הביתי ולבתי עסק, אחריות מלאה לשנה על המנוע, שירות לקוחות מהיר ומשלוח חינם עד הבית לכל הארץ.',
    paymentEnabled: true,
  },
  inventory: {
    orange: 14,
    green: 9,
    wood: 6,
    silver: 0,
  },
  shippingOptions: [
    {
      id: 'post_home',
      label: 'שליח עד הבית — חינם',
      eta: '2–4 ימי עסקים',
      price: 0,
    },
  ],
  gallery: [
    {
      id: 'initial-hero',
      url: ASSET_IMAGES.heroColors,
      mediaType: 'image',
      alt: 'מסחטת הדרים המקצועית Citrus Squeezer בארבעה צבעים — כתום, ירוק, עץ וכסף',
      caption: 'ארבעה גימורים מרהיבים בגוף אלומיניום יצוק',
      isHero: true,
      sortOrder: 0,
    },
    {
      id: 'initial-detail',
      url: ASSET_IMAGES.orangeDetail,
      mediaType: 'image',
      alt: 'מסחטת הדרים מלכֶּה בגימור כתום בפעולת סחיטה ישירה לכוס',
      caption: 'פיה מדויקת למזיגה נקייה ישירות לכוס',
      isHero: false,
      sortOrder: 1,
    },
    {
      id: 'initial-parts',
      url: ASSET_IMAGES.stainlessParts,
      mediaType: 'image',
      alt: 'חלקי נירוסטה נשלפים: קערה, מוט הנעה, שני קונוסים ומסנן',
      caption: 'חלקי נירוסטה מתפרקים לשטיפה מהירה בשניות',
      isHero: false,
      sortOrder: 2,
    },
    {
      id: 'initial-cafe',
      url: ASSET_IMAGES.cafeAction,
      mediaType: 'image',
      alt: 'מסחטת הדרים מקצועית בפעולה שקטה על דלפק בית קפה',
      caption: 'עבודה שקטה במיוחד לבתי קפה, מסעדות וברים',
      isHero: false,
      sortOrder: 3,
    },
  ],
};

interface StorefrontPageProps {
  onNavigate: (path: string) => void;
}

export function StorefrontPage({ onNavigate }: StorefrontPageProps) {
  const [data, setData] = useState<StorefrontPayload>(FALLBACK_STOREFRONT);
  const [selectedColor, setSelectedColor] = useState<ProductColor>('orange');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/storefront', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: StorefrontPayload | null) => {
        if (!cancelled && payload?.settings) {
          setData(payload);
        }
      })
      .catch(() => {
        // Keep graceful fallback defaults
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <StorefrontCanvas
      settings={data.settings}
      homePage={data.homePage ?? DEFAULT_HOME_PAGE_CONFIG}
      inventory={data.inventory}
      shippingOptions={data.shippingOptions}
      gallery={data.gallery}
      demoVideoUrl={data.demoVideoUrl}
      selectedColor={selectedColor}
      onSelectColor={setSelectedColor}
      onNavigate={onNavigate}
    />
  );
}
