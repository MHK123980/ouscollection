const Category = require("../models/category");
const Product = require("../models/product");
const {
  SITE_URL,
  getCategorySlug,
  getProductPath,
  ensureUniqueCategorySlug,
  ensureUniqueProductSlug,
} = require("../utils/seo");

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatDate(date) {
  try {
    const d = date ? new Date(date) : new Date();
    if (isNaN(d.getTime())) return new Date().toISOString().split("T")[0];
    return d.toISOString().split("T")[0];
  } catch (e) {
    return new Date().toISOString().split("T")[0];
  }
}

module.exports = {
  getSitemap: async (req, res) => {
    try {
      const [categories, products] = await Promise.all([
        Category.find().sort({ categoryName: 1 }).exec(),
        Product.find().sort({ updatedAt: -1 }).exec(),
      ]);

      const today = formatDate(new Date());
      const urls = [];
      const seen = new Set();

      const addUrl = (loc, lastmod, changefreq, priority) => {
        if (seen.has(loc)) return;
        seen.add(loc);
        urls.push({ loc, lastmod: lastmod || today, changefreq, priority });
      };

      // Static core pages
      addUrl(`${SITE_URL}/`, today, "daily", "1.0");
      addUrl(`${SITE_URL}/shop/1`, today, "daily", "0.9");
      addUrl(`${SITE_URL}/shop/mens`, today, "daily", "0.9");
      addUrl(`${SITE_URL}/shop/womens`, today, "daily", "0.9");
      addUrl(`${SITE_URL}/shop/featured/1`, today, "daily", "0.8");
      addUrl(`${SITE_URL}/shop/sets/1`, today, "daily", "0.8");
      addUrl(`${SITE_URL}/track-order`, today, "monthly", "0.5");
      addUrl(`${SITE_URL}/contact`, today, "monthly", "0.5");

      // Category pages
      for (const cat of categories) {
        let slug = cat.slug;
        if (!slug) {
          slug = await ensureUniqueCategorySlug(Category, cat, cat._id);
          await Category.updateOne({ _id: cat._id }, { $set: { slug } }).catch(() => {});
        }
        const cleanSlug = getCategorySlug(slug);
        if (cleanSlug) {
          addUrl(`${SITE_URL}/shop/${cleanSlug}`, today, "daily", "0.8");
        }
      }

      // Product pages
      for (const prod of products) {
        let slug = prod.slug;
        if (!slug) {
          slug = await ensureUniqueProductSlug(Product, prod, prod._id);
          await Product.updateOne({ _id: prod._id }, { $set: { slug } }).catch(() => {});
        }
        const path = getProductPath({ slug, _id: prod._id });
        addUrl(`${SITE_URL}${path}`, formatDate(prod.updatedAt || prod.createdAt), "weekly", "0.7");
      }

      const xmlLines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ];
      for (const u of urls) {
        xmlLines.push("  <url>");
        xmlLines.push(`    <loc>${escapeXml(u.loc)}</loc>`);
        xmlLines.push(`    <lastmod>${u.lastmod}</lastmod>`);
        xmlLines.push(`    <changefreq>${u.changefreq}</changefreq>`);
        xmlLines.push(`    <priority>${u.priority}</priority>`);
        xmlLines.push("  </url>");
      }
      xmlLines.push("</urlset>");

      res.set("Content-Type", "application/xml; charset=utf-8");
      res.set("Cache-Control", "public, max-age=3600");
      return res.status(200).send(xmlLines.join("\n"));
    } catch (err) {
      console.error("Sitemap generation error:", err);
      return res.status(500).type("text/plain").send("Error generating sitemap");
    }
  },

  getRobots: (req, res) => {
    const robots = [
      "User-agent: *",
      "Allow: /",
      "Disallow: /admin/",
      "Disallow: /user/",
      "Disallow: /api/",
      "Disallow: /order/",
      "Disallow: /login",
      "Disallow: /register",
      "Disallow: /forgetPassword",
      "Disallow: /reset/",
      "",
      `Sitemap: ${SITE_URL}/sitemap.xml`,
      "",
    ].join("\n");

    res.set("Content-Type", "text/plain; charset=utf-8");
    res.set("Cache-Control", "public, max-age=3600");
    return res.status(200).send(robots);
  },
};
