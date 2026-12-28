const SITE_URL = "https://ouscollection.store";
const DEFAULT_TITLE = "OUS Collection | Women's & Men's Clothing in Pakistan";
const DEFAULT_DESCRIPTION =
  "Shop Zellbury, Saya and more at OUS Collection. Women's and men's clothing with online order across Pakistan.";
const DEFAULT_OG_IMAGE = `${SITE_URL}/img/og-default.jpg`;

function normalizeSpelling(text) {
  return String(text || "").replace(/zellburry/gi, "Zellbury");
}

function slugify(text) {
  return normalizeSpelling(text)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’"`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getCategorySlug(nameOrCategory) {
  if (!nameOrCategory) return "";
  if (typeof nameOrCategory === "object") {
    if (nameOrCategory.slug) {
      return slugify(nameOrCategory.slug);
    }
    return slugify(nameOrCategory.categoryName || "");
  }
  const raw = slugify(nameOrCategory);
  if (raw === "men") return "mens";
  if (raw === "women") return "womens";
  return raw;
}

function getCategoryPath(nameOrCategory, page = 1) {
  const slug = getCategorySlug(nameOrCategory);
  if (!slug) return "/shop/1";
  const pageNum = Number(page) || 1;
  return pageNum > 1 ? `/shop/${slug}/${pageNum}` : `/shop/${slug}`;
}

function getCategoryUrl(nameOrCategory, page = 1) {
  return `${SITE_URL}${getCategoryPath(nameOrCategory, page)}`;
}

function getProductBaseSlug(product) {
  if (!product) return "";
  const rawName = normalizeSpelling(product.name || "").trim();
  const rawBrand = normalizeSpelling(product.brand || "").trim();
  const rawColor = normalizeSpelling(product.color || "").trim();
  const rawArticleCode = String(product.articleCode || "").trim();

  const parts = [];
  if (rawBrand && !rawName.toLowerCase().includes(rawBrand.toLowerCase())) {
    parts.push(rawBrand);
  }
  if (rawName) {
    parts.push(rawName);
  }
  if (rawColor && !rawName.toLowerCase().includes(rawColor.toLowerCase())) {
    parts.push(rawColor);
  }
  if (
    rawArticleCode &&
    !rawName.toLowerCase().includes(rawArticleCode.toLowerCase())
  ) {
    parts.push(rawArticleCode);
  }

  let slug = slugify(parts.join(" "));
  if (!slug) {
    slug = String(product._id || product.id || "product");
  }
  // Keep URLs readable and reasonably bounded
  if (slug.length > 90) {
    slug = slug.slice(0, 90).replace(/-+$/, "");
  }
  return slug;
}

function getProductPath(product) {
  if (!product) return "/shop/1";
  const slugOrId = product.slug || product.id || product._id;
  return `/product/${slugOrId}`;
}

function getProductUrl(product) {
  return `${SITE_URL}${getProductPath(product)}`;
}

async function ensureUniqueProductSlug(ProductModel, product, excludeId = null) {
  const baseSlug = getProductBaseSlug(product);
  let candidate = baseSlug;
  let suffix = 2;

  while (true) {
    const query = { slug: candidate };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    const existing = await ProductModel.findOne(query).select("_id").lean();
    if (!existing) {
      return candidate;
    }
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
}

async function ensureUniqueCategorySlug(CategoryModel, category, excludeId = null) {
  const baseSlug = getCategorySlug(category.categoryName || category) || "category";
  let candidate = baseSlug;
  let suffix = 2;

  while (true) {
    const query = { slug: candidate };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    const existing = await CategoryModel.findOne(query).select("_id").lean();
    if (!existing) {
      return candidate;
    }
    if (category.division && suffix === 2) {
      const withDiv = slugify(`${baseSlug} ${category.division}`);
      const divQuery = { slug: withDiv };
      if (excludeId) divQuery._id = { $ne: excludeId };
      const divExists = await CategoryModel.findOne(divQuery).select("_id").lean();
      if (!divExists) return withDiv;
    }
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
}

function getAbsoluteImageUrl(imgPath) {
  if (!imgPath || typeof imgPath !== "string") return DEFAULT_OG_IMAGE;
  const trimmed = imgPath.trim();
  if (!trimmed) return DEFAULT_OG_IMAGE;
  if (trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("http://")) return trimmed.replace(/^http:\/\//i, "https://");
  if (trimmed.startsWith("/")) return `${SITE_URL}${trimmed}`;
  return `${SITE_URL}/files/${trimmed}`;
}

function getOgImageUrl(imgPath) {
  const absUrl = getAbsoluteImageUrl(imgPath);
  if (!absUrl || absUrl === DEFAULT_OG_IMAGE) {
    return DEFAULT_OG_IMAGE;
  }
  // Compress & resize ONLY for WhatsApp / Open Graph previews (website keeps original ImgBB image)
  if (absUrl.startsWith("https://") && !absUrl.startsWith(`${SITE_URL}/img/`)) {
    return `https://wsrv.nl/?url=${encodeURIComponent(absUrl)}&w=1200&h=630&fit=contain&cbg=white&output=jpg&q=75`;
  }
  return absUrl;
}

function cleanText(text) {
  return String(text || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/Call\s*:\s*[\d+\-\s]+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function truncateText(text, maxLen = 155) {
  const cleaned = cleanText(text);
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:\-–|]+$/, "")}...`;
}

function buildProductSeoTitle(product) {
  const rawName = normalizeSpelling(product?.name || "").trim();
  const rawBrand = normalizeSpelling(product?.brand || "").trim();
  const rawColor = normalizeSpelling(product?.color || "").trim();
  const rawArticleCode = String(product?.articleCode || "").trim();

  const parts = [];
  if (rawBrand && !rawName.toLowerCase().includes(rawBrand.toLowerCase())) {
    parts.push(rawBrand);
  }
  if (rawName) {
    parts.push(rawName);
  }
  if (rawColor && !rawName.toLowerCase().includes(rawColor.toLowerCase())) {
    parts.push(rawColor);
  }
  if (
    rawArticleCode &&
    !rawName.toLowerCase().includes(rawArticleCode.toLowerCase())
  ) {
    parts.push(rawArticleCode);
  }

  let titleBody = parts.join(" ").replace(/\s+/g, " ").trim();
  if (!titleBody) titleBody = "Product";
  titleBody = titleBody.replace(/\s*\|\s*OUS Collection\s*$/i, "").trim();
  return `${titleBody} | OUS Collection`;
}

function getEffectivePrice(product) {
  if (
    product &&
    product.discount &&
    product.offerPrice &&
    Number(product.offerPrice) > 0 &&
    Number(product.offerPrice) < Number(product.price)
  ) {
    return Number(product.offerPrice);
  }
  return Number(product?.price || 0);
}

function buildProductMetaDescription(product) {
  const name = normalizeSpelling(product?.name || "this product").trim();
  const price = Math.round(getEffectivePrice(product));
  const priceText = price > 0 ? ` for Rs ${price.toLocaleString("en-PK")}` : "";
  const rawDesc = cleanText(product?.description || "");
  if (rawDesc && rawDesc.length > 10) {
    return truncateText(
      `Buy ${name}${priceText} at OUS Collection. ${rawDesc} Nationwide delivery across Pakistan.`,
      158
    );
  }
  return truncateText(
    `Buy ${name}${priceText} at OUS Collection. Authentic clothing with online ordering and nationwide delivery across Pakistan.`,
    158
  );
}

function buildCategorySeo(displayName, page = 1, count = 0) {
  const cleanName = normalizeSpelling(displayName || "Clothing").trim();
  const pageNum = Number(page) || 1;
  const pageSuffix = pageNum > 1 ? ` - Page ${pageNum}` : "";

  if (cleanName.toLowerCase() === "mens" || cleanName.toLowerCase() === "men") {
    return {
      title: `Men's Clothing in Pakistan${pageSuffix} | OUS Collection`,
      description: truncateText(
        `Shop Zellbury Men's clothing and more at OUS Collection.${count > 0 ? ` Browse ${count} products` : ""} with online ordering and delivery across Pakistan.`,
        158
      ),
    };
  }
  if (cleanName.toLowerCase() === "womens" || cleanName.toLowerCase() === "women") {
    return {
      title: `Women's Clothing in Pakistan${pageSuffix} | OUS Collection`,
      description: truncateText(
        `Shop Zellbury, Saya, Khaadi, Bonanza Satrangi, Edenrobe and more women's clothing at OUS Collection.${count > 0 ? ` Browse ${count} styles` : ""} across Pakistan.`,
        158
      ),
    };
  }

  return {
    title: `${cleanName} Collection in Pakistan${pageSuffix} | OUS Collection`,
    description: truncateText(
      `Shop authentic ${cleanName} clothing online at OUS Collection.${count > 0 ? ` Explore ${count} products` : ""} with nationwide delivery across Pakistan.`,
      158
    ),
  };
}

function extractArticleCode(name) {
  const match = String(name || "").match(/\b([A-Z]{2,}[A-Z0-9]*-[A-Z0-9-]+|[A-Z]{2,}\d[A-Z0-9]{4,})\b/i);
  return match ? match[1].toUpperCase() : "";
}

function inferBrand(product) {
  if (product?.brand && String(product.brand).trim()) {
    return normalizeSpelling(product.brand).trim();
  }
  const catName = normalizeSpelling(product?.category?.categoryName || "").trim();
  if (catName) {
    return catName.replace(/\s+(Womens|Mens|Women|Men)$/i, "").trim();
  }
  return "OUS Collection";
}

function buildProductSchema(product) {
  const canonicalUrl = getProductUrl(product);
  const images = Array.isArray(product?.productImagePath)
    ? product.productImagePath.filter(Boolean).map(getAbsoluteImageUrl)
    : [];
  const price = getEffectivePrice(product);
  const priceStr = Number.isInteger(price) ? String(price) : price.toFixed(2);
  const sku = product?.articleCode || extractArticleCode(product?.name) || String(product?._id || product?.id || "");

  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: normalizeSpelling(product?.name || ""),
    image: images.length > 0 ? images : [DEFAULT_OG_IMAGE],
    description: cleanText(product?.description || buildProductMetaDescription(product)),
    url: canonicalUrl,
    sku: sku,
    brand: {
      "@type": "Brand",
      name: inferBrand(product),
    },
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: "PKR",
      price: priceStr,
      availability:
        Number(product?.quantity || 0) > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      seller: {
        "@type": "Organization",
        name: "OUS Collection",
      },
    },
  };

  if (Number(product?.totalReviews || 0) > 0 && Number(product?.avgRating || 0) > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(product.avgRating).toFixed(1),
      reviewCount: Number(product.totalReviews),
    };
  }

  return JSON.stringify(schema).replace(/</g, "\\u003c");
}

function buildDefaultSeo(req) {
  const rawPath = (req && req.path) ? req.path : "/";
  const cleanPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : "/";
  const canonical = `${SITE_URL}${cleanPath}`;
  return {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    canonical,
    ogTitle: DEFAULT_TITLE,
    ogDescription: DEFAULT_DESCRIPTION,
    ogImage: DEFAULT_OG_IMAGE,
    ogType: "website",
    robots: "index, follow",
    jsonLd: null,
  };
}

function isObjectId(str) {
  return /^[0-9a-fA-F]{24}$/.test(String(str || ""));
}

module.exports = {
  SITE_URL,
  DEFAULT_TITLE,
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  normalizeSpelling,
  slugify,
  getCategorySlug,
  getCategoryPath,
  getCategoryUrl,
  getProductBaseSlug,
  getProductPath,
  getProductUrl,
  ensureUniqueProductSlug,
  ensureUniqueCategorySlug,
  getAbsoluteImageUrl,
  getOgImageUrl,
  buildProductSeoTitle,
  buildProductMetaDescription,
  buildCategorySeo,
  buildProductSchema,
  buildDefaultSeo,
  isObjectId,
};
