import { AppRoutes, slugify } from '../utils/urlRouting';
import { storageService } from './storageService';
import { ebookService } from './ebookService';
import { Ebook } from '../types';
import { galleryService } from './galleryService';
import { certificationService } from './certificationService';

export type SiteSearchResultType =
  | 'product'
  | 'ebook'
  | 'category'
  | 'section'
  | 'story'
  | 'certification'
  | 'policy';

export interface SiteSearchItem {
  id: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  type: SiteSearchResultType;
  path: string;
  keywords: string;
  badgeText?: string;
  priceText?: string;
  image?: string;
}

const STATIC_SITE_SECTIONS: SiteSearchItem[] = [
  {
    id: 'sec_home',
    title: 'Home — Kogniti Minds Official Storefront',
    subtitle: 'Overview, sustainable paper showcase, featured highlights & trust metrics',
    categoryLabel: 'Website Section',
    type: 'section',
    path: AppRoutes.home(),
    keywords: 'home landing main page overview kogniti minds start',
    badgeText: 'Home',
  },
  {
    id: 'sec_shop',
    title: 'Shop Now — Retail Eco-Friendly Paper Catalogue',
    subtitle: 'Browse & buy copier paper, notebooks, journals, envelopes & stationery online',
    categoryLabel: 'Website Section',
    type: 'section',
    path: AppRoutes.shop(),
    keywords: 'shop buy now store catalog paper products shopping order online',
    badgeText: 'Shop',
  },
  {
    id: 'sec_products',
    title: 'All Products & Categories Directory',
    subtitle: 'Filter all agro-waste copier papers, notebooks & eco stationery',
    categoryLabel: 'Website Section',
    type: 'section',
    path: AppRoutes.products(),
    keywords: 'all products catalog a4 copy paper copier gsm ream box stationery',
    badgeText: 'Products',
  },
  {
    id: 'sec_ebooks',
    title: 'E-Books | Digital Publications Store',
    subtitle: 'Browse, preview, purchase & read digital PDF publications with GST invoice',
    categoryLabel: 'Digital Store',
    type: 'section',
    path: AppRoutes.ebooks(),
    keywords: 'ebooks e-books digital publications books pdf guide procurement startup gem ondc ai research',
    badgeText: 'E-Books',
  },
  {
    id: 'sec_my_library',
    title: 'My Library — Purchased E-Books & Online Reader',
    subtitle: 'Read your purchased PDF E-Books online or download GST invoices anytime',
    categoryLabel: 'Customer Account',
    type: 'section',
    path: AppRoutes.myLibrary(),
    keywords: 'my library purchased ebooks pdf reader download bookshelf account',
    badgeText: 'Library',
  },
  {
    id: 'sec_track',
    title: 'Track Order & Live Shipmozo Courier Status',
    subtitle: 'Track real-time parcel scans, AWB number & Shipmozo delivery status',
    categoryLabel: 'Logistics & Orders',
    type: 'section',
    path: AppRoutes.track(),
    keywords: 'track order shipment shipmozo awb courier delivery parcel status live tracking',
    badgeText: 'Track',
  },
  {
    id: 'sec_orders',
    title: 'My Orders & Download Tax Invoices',
    subtitle: 'View B2C purchase history, payment receipts & Section 31 GST invoices',
    categoryLabel: 'Customer Account',
    type: 'section',
    path: AppRoutes.orders(),
    keywords: 'my orders purchase history tax invoice receipt billing status',
    badgeText: 'Orders',
  },
  {
    id: 'sec_order_status',
    title: 'Check Order Status',
    subtitle: 'Look up current fulfillment & payment confirmation status by Order ID',
    categoryLabel: 'Logistics & Orders',
    type: 'section',
    path: AppRoutes.status(),
    keywords: 'order status check reference confirmation fulfillment',
    badgeText: 'Status',
  },
  {
    id: 'sec_support',
    title: 'Customer Support Desk & Helpdesk Tickets',
    subtitle: 'Raise support tickets, track resolution status, WhatsApp & email helpdesk',
    categoryLabel: 'Support & Help',
    type: 'section',
    path: AppRoutes.support(),
    keywords: 'support help contact customer care complaint ticket issue whatsapp phone email',
    badgeText: 'Support',
  },
  {
    id: 'sec_cancel',
    title: 'Request Order Cancellation',
    subtitle: 'Submit or inspect order cancellation requests before dispatch',
    categoryLabel: 'Logistics & Orders',
    type: 'section',
    path: AppRoutes.cancel(),
    keywords: 'cancel order cancellation request return stop shipment',
    badgeText: 'Cancel',
  },
  {
    id: 'sec_b2b',
    title: 'B2B Wholesale & Corporate Procurement Portal',
    subtitle: 'Bulk pricing, MOQ slabs, Net credit & corporate GST billing portal',
    categoryLabel: 'B2B Wholesale',
    type: 'section',
    path: AppRoutes.b2bOverview(),
    keywords: 'b2b wholesale corporate institutional procurement business distributor bulk',
    badgeText: 'B2B Portal',
  },
  {
    id: 'sec_b2b_deals',
    title: 'B2B Deals & Volume Discount Slabs',
    subtitle: 'Explore high-volume institutional deals on carton & pallet paper orders',
    categoryLabel: 'B2B Wholesale',
    type: 'section',
    path: AppRoutes.b2bDeals(),
    keywords: 'b2b deals wholesale offers bulk discount slabs wholesale catalog',
    badgeText: 'B2B Deals',
  },
  {
    id: 'sec_rfq',
    title: 'Submit Bulk RFQ / Custom Quotation Request',
    subtitle: 'Request institutional pricing quotes & custom commercial proposals',
    categoryLabel: 'B2B Wholesale',
    type: 'section',
    path: AppRoutes.b2bRfq(),
    keywords: 'rfq quotation quote tender bulk pricing institutional enquiry',
    badgeText: 'RFQ',
  },
  {
    id: 'sec_gst',
    title: 'GST Input Credit & Billing Benefits',
    subtitle: 'Claim 100% B2B GST Input Tax Credit (ITC), check HSN slabs & download tax invoices',
    categoryLabel: 'Tax & Compliance',
    type: 'section',
    path: AppRoutes.gstInputCredit(),
    keywords: 'gst itc input tax credit hsn tax invoice billing claim b2b',
    badgeText: 'GST / ITC',
  },
  {
    id: 'sec_certifications',
    title: 'Official Certifications, ISO & Government Registrations',
    subtitle: 'Verify MSME Udyam, Startup India, ONDC, ISO & quality test certificates',
    categoryLabel: 'Trust & Compliance',
    type: 'section',
    path: AppRoutes.certifications(),
    keywords: 'certifications certificates iso gem startup india msme udyam aicte ondc compliance government ecosystem',
    badgeText: 'Verified',
  },
  {
    id: 'sec_stories',
    title: 'Success Stories, Gallery & Circular Impact',
    subtitle: 'Read how agricultural residue becomes sustainable tree-free paper',
    categoryLabel: 'Impact & Gallery',
    type: 'section',
    path: AppRoutes.successStories(),
    keywords: 'success stories gallery news media sustainability agro waste tree free circular economy',
    badgeText: 'Stories',
  },
  {
    id: 'sec_offline_store_erp',
    title: 'Offline Store Management & Business ERP',
    subtitle: 'Register your offline retail/wholesale store, manage inventory, GST invoices, quotes, expenses & up to 5 team users',
    categoryLabel: 'Business ERP',
    type: 'section',
    path: AppRoutes.offlineStores(),
    keywords: 'offline store erp vyapar zoho tally gst invoice inventory stock customers team management shop retail wholesale',
    badgeText: 'Store ERP',
  },
  {
    id: 'sec_internships',
    title: 'Internships & AICTE Career Programs',
    subtitle: 'Explore official AICTE-aligned internships & opportunities with Kogniti Minds',
    categoryLabel: 'Careers & Programs',
    type: 'section',
    path: AppRoutes.internships(),
    keywords: 'internships aicte career jobs student training hiring',
    badgeText: 'Careers',
  },
  {
    id: 'sec_rating',
    title: 'Rate & Review Your Experience',
    subtitle: 'Share verified product ratings & customer feedback',
    categoryLabel: 'Feedback',
    type: 'section',
    path: AppRoutes.rating(),
    keywords: 'rate rating review feedback stars testimonial customer experience',
    badgeText: 'Reviews',
  },
  {
    id: 'sec_cart',
    title: 'Shopping Cart',
    subtitle: 'Review items in your shopping cart and proceed to Razorpay checkout',
    categoryLabel: 'Checkout',
    type: 'section',
    path: AppRoutes.cart(),
    keywords: 'cart shopping bag checkout items buy',
    badgeText: 'Cart',
  },
  {
    id: 'sec_wishlist',
    title: 'Saved Wishlist',
    subtitle: 'View products saved in your wishlist',
    categoryLabel: 'Customer Account',
    type: 'section',
    path: AppRoutes.wishlist(),
    keywords: 'wishlist saved favorites later heart',
    badgeText: 'Wishlist',
  },
  {
    id: 'sec_account',
    title: 'Customer Account & Profile Dashboard',
    subtitle: 'Manage saved delivery addresses, GSTIN, orders & account security',
    categoryLabel: 'Customer Account',
    type: 'section',
    path: AppRoutes.account(),
    keywords: 'account profile dashboard login signup register user settings address',
    badgeText: 'Account',
  },
  {
    id: 'pol_terms',
    title: 'Terms & Conditions',
    subtitle: 'Statutory usage, ordering, digital product access & commercial terms',
    categoryLabel: 'Legal Policy',
    type: 'policy',
    path: AppRoutes.terms(),
    keywords: 'terms conditions legal agreement policy rules',
    badgeText: 'Policy',
  },
  {
    id: 'pol_privacy',
    title: 'Privacy Policy & Data Protection',
    subtitle: 'How Kogniti Minds protects customer account, GST & payment data',
    categoryLabel: 'Legal Policy',
    type: 'policy',
    path: AppRoutes.privacy(),
    keywords: 'privacy policy data security personal information cookies',
    badgeText: 'Policy',
  },
  {
    id: 'pol_refund',
    title: 'Refund & Return Policy',
    subtitle: 'Returns, damaged-shipment replacement & non-returnable digital e-book terms',
    categoryLabel: 'Legal Policy',
    type: 'policy',
    path: AppRoutes.refund(),
    keywords: 'refund return exchange cancellation policy credit note',
    badgeText: 'Policy',
  },
  {
    id: 'pol_shipping',
    title: 'Shipping & Dispatch Policy',
    subtitle: 'Pan-India courier dispatch timelines, Shipmozo delivery & instant PDF delivery',
    categoryLabel: 'Legal Policy',
    type: 'policy',
    path: AppRoutes.shipping(),
    keywords: 'shipping policy delivery pan india courier freight dispatch charges',
    badgeText: 'Policy',
  },
];

let cachedEbooks: Ebook[] = [];
let lastEbookFetchMs = 0;
let ebookFetchPromise: Promise<void> | null = null;

export const warmSiteSearchEbooks = async (): Promise<void> => {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (cachedEbooks.length > 0 && now - lastEbookFetchMs < 5 * 60 * 1000) return;
  if (ebookFetchPromise) return ebookFetchPromise;

  ebookFetchPromise = ebookService
    .getCatalog()
    .then((res) => {
      if (Array.isArray(res?.books)) {
        cachedEbooks = res.books;
        lastEbookFetchMs = Date.now();
      }
    })
    .catch(() => {})
    .finally(() => {
      ebookFetchPromise = null;
    });

  return ebookFetchPromise;
};

export const buildSiteSearchIndex = (): SiteSearchItem[] => {
  const items: SiteSearchItem[] = [...STATIC_SITE_SECTIONS];

  // 1. Live Physical Categories
  try {
    for (const cat of storageService.getCategories()) {
      if (!cat?.name || cat.name === 'All') continue;
      items.push({
        id: `cat_${cat.id || slugify(cat.name)}`,
        title: cat.name,
        subtitle: cat.description || `Browse all ${cat.name} products`,
        categoryLabel: 'Product Category',
        type: 'category',
        path: AppRoutes.category(cat.name),
        keywords: `category ${cat.name} ${cat.description || ''}`,
        badgeText: 'Category',
      });
    }
  } catch {}

  // 2. Live Physical Products
  try {
    for (const p of storageService.getProducts()) {
      items.push({
        id: `prod_${p.id}`,
        title: p.name,
        subtitle: `${p.category}${p.sku ? ` • SKU: ${p.sku}` : ''}${p.hsn ? ` • HSN: ${p.hsn}` : ''}`,
        categoryLabel: 'Product',
        type: 'product',
        path: AppRoutes.product(p),
        keywords: [p.name, p.tagline, p.description, p.category, p.sku, p.hsn, ...(p.features || [])]
          .filter(Boolean)
          .join(' '),
        badgeText: 'Product',
        priceText: p.b2cPrice ? `₹${Number(p.b2cPrice).toLocaleString('en-IN')}` : undefined,
        image: p.images?.[0],
      });
    }
  } catch {}

  // 3. Cached Live E-Books Catalog
  for (const book of cachedEbooks) {
    items.push({
      id: `ebook_${book.id}`,
      title: book.title,
      subtitle: `${book.author || 'Kogniti Minds'} • ${book.categoryName || 'Digital E-Book PDF'}`,
      categoryLabel: 'E-Book (PDF)',
      type: 'ebook',
      path: AppRoutes.ebookDetail(book),
      keywords: [
        book.title,
        book.subtitle,
        book.author,
        book.categoryName,
        book.shortDescription,
        book.description,
        'ebook pdf digital book',
      ]
        .filter(Boolean)
        .join(' '),
      badgeText: 'E-Book PDF',
      priceText: book.sellingPrice ? `₹${Number(book.sellingPrice).toLocaleString('en-IN')}` : undefined,
      image: book.coverImageUrl,
    });
  }

  // 4. Success Stories / Gallery
  try {
    for (const story of galleryService.getStories({ status: 'published' })) {
      items.push({
        id: `story_${story.id}`,
        title: story.title,
        subtitle: story.category || 'Kogniti Minds Success Story',
        categoryLabel: 'Success Story',
        type: 'story',
        path: AppRoutes.story(story),
        keywords: [story.title, story.shortDescription, story.fullDescription, story.category, 'story gallery news']
          .filter(Boolean)
          .join(' '),
        badgeText: 'Story',
        image: story.imageUrl,
      });
    }
  } catch {}

  // 5. Official Certifications
  try {
    for (const cert of certificationService.getCertificates({ status: 'published' })) {
      items.push({
        id: `cert_${cert.id}`,
        title: cert.name,
        subtitle: `${cert.issuingAuthority || 'Verified Credential'}${cert.certificateNumber ? ` • ${cert.certificateNumber}` : ''}`,
        categoryLabel: 'Certification',
        type: 'certification',
        path: AppRoutes.certification(cert),
        keywords: [
          cert.name,
          cert.shortDescription,
          cert.issuingAuthority,
          cert.certificateNumber,
          cert.category,
          'certificate iso registration verification',
        ]
          .filter(Boolean)
          .join(' '),
        badgeText: 'Certificate',
      });
    }
  } catch {}

  return items;
};

export const searchEntireSite = (rawQuery: string, limit = 16): SiteSearchItem[] => {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const all = buildSiteSearchIndex();

  const scored: { item: SiteSearchItem; score: number }[] = [];
  for (const item of all) {
    const titleLower = item.title.toLowerCase();
    const subLower = item.subtitle.toLowerCase();
    const kwLower = item.keywords.toLowerCase();
    const hay = `${titleLower} ${subLower} ${kwLower}`;

    // Every query term must match somewhere in title, subtitle, or keywords
    if (!terms.every((t) => hay.includes(t))) continue;

    let score = 0;
    if (titleLower === q) score += 100;
    else if (titleLower.startsWith(q)) score += 60;
    else if (titleLower.includes(q)) score += 40;
    else if (subLower.includes(q)) score += 20;
    else score += 10;

    // Slight boost for products, e-books & primary website sections
    if (item.type === 'section' || item.type === 'ebook' || item.type === 'product') score += 3;
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return scored.slice(0, limit).map((s) => s.item);
};

export const navigateToSiteSearchItem = (item: SiteSearchItem): void => {
  if (typeof window === 'undefined') return;
  window.history.pushState(null, '', item.path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
