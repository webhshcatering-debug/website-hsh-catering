import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import { CateringContent } from "@/types/content";
import { shouldUseBlobStorage } from "@/lib/blob-storage";

const DATA_FILE_PATH = path.join(process.cwd(), "src", "data", "catering-content.json");
const CONTENT_BLOB_PATH = "cms/catering-content.json";

const DEFAULT_NAVIGATION_LABELS = {
  home: "Beranda",
  about: "Tentang Kami",
  portfolio: "Galeri Acara",
  partners: "Klien & Rekanan",
  faq: "FAQ",
};

const DEFAULT_HERO_QUALITY_CARD = {
  badge: "Komitmen Mutu & Higienitas",
  headline: "Executive Chef & 100% Sertifikasi Halal",
  description:
    "Setiap menu diracik di bawah standar sanitasi HACCP dan bahan baku segar pilihan Grade A dari mitra petani terpercaya.",
  footerLeft: "Tasting Lounge Senopati",
  footerRight: "Free Food Tasting",
};

const DEFAULT_HERO_VISUAL_COPY = {
  featuredImageAlt: "Grand Wedding Banquet Table Decor",
  featuredEyebrow: "Private Ballroom Reception",
  featuredTitle: "Grand Ballroom Hotel Mulia Senayan",
  featuredGuestCount: "1.200 Tamu Undangan",
  secondaryImageAlt: "Plating detail",
  secondaryEyebrow: "Live Culinary Station",
  secondaryTitle: "Carving & Fine Dining Set Menu",
};

const DEFAULT_HERO_VISUAL_IMAGES = {
  featuredUrl:
    "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1600&q=85",
  secondaryUrl:
    "https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=800&q=85",
};

async function readCloudContent(): Promise<CateringContent | null> {
  const result = await get(CONTENT_BLOB_PATH, { access: "private" });
  if (!result) return null;

  return JSON.parse(await new Response(result.stream).text()) as CateringContent;
}

function ensureNavigationLabels(content: CateringContent): CateringContent {
  content.navigationLabels = {
    ...DEFAULT_NAVIGATION_LABELS,
    ...content.navigationLabels,
  };
  return content;
}

function ensureHeroContent(content: CateringContent): CateringContent {
  content.hero.qualityCard = {
    ...DEFAULT_HERO_QUALITY_CARD,
    ...content.hero.qualityCard,
  };
  content.hero.visualCopy = {
    ...DEFAULT_HERO_VISUAL_COPY,
    ...content.hero.visualCopy,
  };
  content.hero.visualImages = {
    ...DEFAULT_HERO_VISUAL_IMAGES,
    ...content.hero.visualImages,
  };
  return content;
}

function ensureSeoSettings(content: CateringContent): CateringContent {
  const seo = content.seo;
  content.seo = {
    metaTitle:
      seo?.metaTitle || `${content.company.name} | Catering Premium Jakarta`,
    metaDescription: seo?.metaDescription || content.company.description,
    keywords: seo?.keywords ?? [
      "catering premium Jakarta",
      "jasa catering Jakarta",
      "wedding catering",
      "event catering",
    ],
    ogImage:
      seo?.ogImage ||
      content.company.logoUrl ||
      content.portfolio[0]?.imageUrl ||
      "",
    faviconUrl: seo?.faviconUrl || "/favicon.ico",
    canonicalUrl: seo?.canonicalUrl || "https://royalrasacatering.com",
  };
  return content;
}

export async function getContent(): Promise<CateringContent> {
  try {
    const cloudData = shouldUseBlobStorage() ? await readCloudContent() : null;
    const data: CateringContent = cloudData
      ? cloudData
      : JSON.parse(await fs.readFile(DATA_FILE_PATH, "utf-8"));
    ensureSeoSettings(data);
    ensureHeroContent(data);
    ensureNavigationLabels(data);

    // Safety check: ensure portfolio never exceeds 10
    if (data.portfolio && data.portfolio.length > 10) {
      data.portfolio = data.portfolio.slice(0, 10);
    }

    return data;
  } catch (error) {
    console.error("Gagal membaca file data katering:", error);
    throw new Error(
      error instanceof Error
        ? `Gagal memuat data konten: ${error.message}`
        : "Gagal memuat data konten. Periksa konfigurasi penyimpanan cloud.",
    );
  }
}

export async function saveContent(newData: CateringContent): Promise<CateringContent> {
  // STRICT VALIDATION: Max 10 photos in portfolio
  if (newData.portfolio && newData.portfolio.length > 10) {
    throw new Error(
      "Kapasitas portofolio maksimal adalah 10 foto. Hapus salah satu foto terlebih dahulu."
    );
  }

  ensureSeoSettings(newData);
  ensureHeroContent(newData);
  ensureNavigationLabels(newData);
  newData.lastUpdated = new Date().toISOString();

  const jsonString = JSON.stringify(newData, null, 2);
  if (shouldUseBlobStorage()) {
    await put(CONTENT_BLOB_PATH, jsonString, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      // Konten CMS harus langsung menampilkan versi terbaru setelah disimpan.
      cacheControlMaxAge: 0,
    });
  } else {
    await fs.writeFile(DATA_FILE_PATH, jsonString, "utf-8");
  }

  return newData;
}
