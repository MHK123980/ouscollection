const Product = require("../models/product");
const {
  DEFAULT_OG_IMAGE,
  getAbsoluteImageUrl,
  isObjectId,
} = require("../utils/seo");

const MAX_DIRECT_BYTES = 280 * 1024; // 280 KB threshold for WhatsApp previews
const MAX_TARGET_BYTES = 290 * 1024; // Ensure compressed output stays under 300 KB
const FETCH_TIMEOUT_MS = 8000;

let sharp = null;
try {
  sharp = require("sharp");
} catch (err) {
  sharp = null;
}

async function fetchImageBuffer(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "OUSCollection-OGImage/1.0",
        Accept: "image/*,*/*;q=0.8",
      },
    });
    if (!resp.ok) {
      throw new Error(`Image fetch failed with status ${resp.status}`);
    }
    const contentType = (resp.headers.get("content-type") || "").toLowerCase();
    const arrayBuf = await resp.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      contentType,
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  getProductOgImage: async (req, res) => {
    try {
      const rawParam = String(req.params.slug || "").trim().replace(/\.jpe?g$/i, "");
      if (!rawParam) {
        return res.redirect(302, DEFAULT_OG_IMAGE);
      }

      let product = null;
      if (isObjectId(rawParam)) {
        product = await Product.findById(rawParam).select("productImagePath").lean();
      } else {
        product = await Product.findOne({ slug: rawParam.toLowerCase() })
          .select("productImagePath")
          .lean();
      }

      if (!product || !product.productImagePath || !product.productImagePath[0]) {
        return res.redirect(302, DEFAULT_OG_IMAGE);
      }

      const sourceUrl = getAbsoluteImageUrl(product.productImagePath[0]);
      if (!sourceUrl || sourceUrl === DEFAULT_OG_IMAGE) {
        return res.redirect(302, DEFAULT_OG_IMAGE);
      }

      // If sharp is unavailable in a local env, serve original image cleanly
      if (!sharp) {
        return res.redirect(302, sourceUrl);
      }

      const { buffer, contentType } = await fetchImageBuffer(sourceUrl);
      const isJpeg =
        contentType.includes("image/jpeg") ||
        contentType.includes("image/jpg") ||
        /\.jpe?g(\?|$)/i.test(sourceUrl);

      // Already small JPEG (<= 280 KB): pass through untouched!
      if (isJpeg && buffer.length <= MAX_DIRECT_BYTES) {
        res.set("Content-Type", "image/jpeg");
        res.set("Cache-Control", "public, max-age=604800, s-maxage=604800");
        res.set("X-OG-Image-Mode", "direct");
        return res.status(200).send(buffer);
      }

      // Large image (> 280 KB) or PNG/WebP: compress to 1200x630 JPEG for WhatsApp
      let outputBuffer = await sharp(buffer)
        .rotate() // respect EXIF orientation
        .resize(1200, 630, {
          fit: "contain",
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .jpeg({ quality: 80, progressive: true, mozjpeg: true })
        .toBuffer();

      // Extra safety pass if still near 300 KB
      if (outputBuffer.length > MAX_TARGET_BYTES) {
        outputBuffer = await sharp(outputBuffer)
          .jpeg({ quality: 62, progressive: true, mozjpeg: true })
          .toBuffer();
      }

      res.set("Content-Type", "image/jpeg");
      res.set("Cache-Control", "public, max-age=604800, s-maxage=604800");
      res.set("X-OG-Image-Mode", "compressed");
      return res.status(200).send(outputBuffer);
    } catch (err) {
      console.error("OG image error:", err.message);
      return res.redirect(302, DEFAULT_OG_IMAGE);
    }
  },
};
