const _ = require("lodash");
const User = require("../models/users");
const Product = require("../models/product");
const Category = require("../models/category");
const Wishlist = require("../models/wishlist");
const Order = require("../models/order");
const Banner = require("../models/banner");
const { sendPasswordResetLink } = require("../middleware/otp");
const {
  SITE_URL,
  DEFAULT_TITLE,
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  getCategorySlug,
  getCategoryPath,
  getCategoryUrl,
  getProductUrl,
  getAbsoluteImageUrl,
  getOgImageUrl,
  ensureUniqueProductSlug,
  buildProductSeoTitle,
  buildProductMetaDescription,
  buildCategorySeo,
  buildProductSchema,
  isObjectId,
} = require("../utils/seo");

module.exports = {
  getHome: async (req, res) => {
    try {
      const allCategoriesPromise = Category.find();
      const primaryBannerPromise = Banner.find({
        $and: [{ viewOrder: "primary" }, { isActive: true }],
      })
        .sort({ createdAt: -1 })
        .exec();
      const secondaryBannerPromise = Banner.find({
        $and: [{ viewOrder: "secondary" }, { isActive: true }],
      })
        .sort({ createdAt: -1 })
        .exec();

      const topRatedProductsPromise = Product.find({ avgRating: { $ne: null } })
        .sort({ avgRating: -1 })
        .limit(6)
        .exec();

      const topReviewedProductsPromise = Product.find({
        totalReviews: { $ne: null },
      })
        .sort({ totalReviews: -1 })
        .limit(6)
        .exec();

      const latestProductsPromise = Product.find()
        .sort({ createdAt: -1 })
        .limit(6)
        .exec();

      const featuredProductsPromise = Product.find({ isFeatured: true })
        .populate("category")
        .sort({ createdAt: -1 })
        .limit(12)
        .exec();

      const allProductsPromise = Product.find()
        .populate("category")
        .sort({ createdAt: -1 })
        .limit(24) // Limit added to massively improve load time
        .exec();

      const setProductsPromise = Product.find({ isWholesaleSet: true })
        .populate("category")
        .sort({ createdAt: -1 })
        .limit(12)
        .exec();

      const [
        allCategories,
        primaryBanner,
        featuredProducts,
        latestProducts,
        topRatedProducts,
        topReviewedProducts,
        secondaryBanner,
        allProducts,
        setProducts,
      ] = await Promise.all([
        allCategoriesPromise,
        primaryBannerPromise,
        featuredProductsPromise,
        latestProductsPromise,
        topRatedProductsPromise,
        topReviewedProductsPromise,
        secondaryBannerPromise,
        allProductsPromise,
        setProductsPromise,
      ]);

      res.render("master/index", {
        allCategories: allCategories,
        featuredProducts: featuredProducts,
        latestProducts: latestProducts,
        topRatedProducts: topRatedProducts,
        topReviewedProducts: topReviewedProducts,
        primaryBanner: primaryBanner,
        secondaryBanner: secondaryBanner,
        allProducts: allProducts,
        setProducts: setProducts,
        seo: {
          title: DEFAULT_TITLE,
          description: DEFAULT_DESCRIPTION,
          canonical: `${SITE_URL}/`,
          ogTitle: DEFAULT_TITLE,
          ogDescription: DEFAULT_DESCRIPTION,
          ogImage: DEFAULT_OG_IMAGE,
          ogType: "website",
          robots: "index, follow",
          jsonLd: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "OUS Collection",
            url: SITE_URL,
            logo: `${SITE_URL}/img/icon-192.png`,
          }),
        },
      });
    } catch (err) {
      console.log(err);
      res.render("errorPage/error", { layout: false });
    }
  },

  forgetPassword: async (req, res) => {
    try {
      const userEmail = req.body.email;
      const user = await User.findOne({ email: userEmail }, { email: 1 });
      if (user) {
        await sendPasswordResetLink(userEmail);
        res
          .status(201)
          .json({ message: "Please check your mail to reset your password" });
      } else {
        res.status(404).json({ message: "user not found" });
      }
    } catch (err) {
      res.status(500);
    }
  },

  getAllProducts: async (req, res) => {
    try {
      const limit = 9;
      const page = req.params.page || 1;
      const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : 0;
      const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : 100000;
      const sortOrder = req.query.sort || "latest";
      let sort;
      const priceRange = { $gte: minPrice, $lte: maxPrice };
      if (sortOrder == "asc") {
        sort = { price: 1 };
      } else if (sortOrder == "dsc") {
        sort = { price: -1 };
      } else {
        sort = { createdAt: -1 };
      }

      const allCategoriesPromise = Category.find();
      const latestProductsPromise = Product.find()
        .sort({ createdAt: -1 })
        .limit(6);

      const offerProductsPromise = Product.find({
        offerPrice: { $ne: null },
      }).limit(6);
      const allProductsPromise = Product.find()
        .populate("category")
        .where("price")
        .equals(priceRange)
        .sort(sort)
        .skip(limit * page - limit)
        .limit(limit)
        .exec();

      const countPromise = Product.find()
        .where("price")
        .equals(priceRange)
        .sort(sort)
        .countDocuments();

      const [allCategories, allProducts, offerProducts, latestProducts, count] =
        await Promise.all([
          allCategoriesPromise,
          allProductsPromise,
          offerProductsPromise,
          latestProductsPromise,
          countPromise,
        ]);
      const pageNum = parseInt(page, 10) || 1;
      const pageSuffix = pageNum > 1 ? ` - Page ${pageNum}` : "";
      res.render("master/shop", {
        allCategories: allCategories,
        allProducts: allProducts,
        offerProducts: offerProducts,
        latestProducts: latestProducts,
        minPrice: minPrice,
        maxPrice: maxPrice,
        sortOrder: sortOrder,
        current: pageNum,
        limit: Math.ceil(count / limit),
        count: count,
        pageTitle: "Shop",
        seo: {
          title: `Shop Women's & Men's Clothing${pageSuffix} | OUS Collection`,
          description: "Browse all women's and men's clothing at OUS Collection. Shop Zellbury, Saya, Khaadi, Bonanza Satrangi, Edenrobe and more across Pakistan.",
          canonical: `${SITE_URL}/shop/${pageNum}`,
          ogTitle: `Shop Clothing in Pakistan${pageSuffix} | OUS Collection`,
          ogDescription: "Browse authentic Pakistani clothing brands at OUS Collection with nationwide delivery.",
          ogImage: DEFAULT_OG_IMAGE,
          ogType: "website",
          robots: "index, follow",
          jsonLd: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "OUS Collection",
            url: SITE_URL,
            logo: `${SITE_URL}/img/icon-192.png`,
          }),
        },
      });
    } catch (err) {
      console.log(err);
      res.render("errorPage/error", { layout: false });
    }
  },

  getShopByCategory: async (req, res) => {
    try {
      const limit = 9;
      const rawParam = decodeURIComponent(req.params.category || "");
      const hasExplicitPage = typeof req.params.page === "string" && /^\d+$/.test(req.params.page);
      const page = hasExplicitPage ? Math.max(1, parseInt(req.params.page, 10)) : 1;
      const cleanSlug = getCategorySlug(rawParam);

      // 301 redirect if slug is dirty (uppercase, spaces, zellburry spelling) or explicit /1 on page 1
      const qsIndex = req.originalUrl.indexOf("?");
      const qs = qsIndex !== -1 ? req.originalUrl.slice(qsIndex) : "";
      const expectedPath = getCategoryPath(cleanSlug, page);
      if (
        rawParam !== cleanSlug ||
        (page === 1 && req.path.endsWith("/1"))
      ) {
        return res.redirect(301, `${expectedPath}${qs}`);
      }

      const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : 0;
      const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : 100000;
      const sortOrder = req.query.sort || "latest";
      let sort;
      const priceRange = { $gte: minPrice, $lte: maxPrice };
      if (sortOrder == "asc") {
        sort = { price: 1 };
      } else if (sortOrder == "dsc") {
        sort = { price: -1 };
      } else {
        sort = { createdAt: -1 };
      }
      const allCategories = await Category.find();

      // Match by clean slug, normalized categoryName, or division (mens/womens)
      let findCategory = await Category.find({ slug: cleanSlug });
      let displayCategory = "";
      let categoryIds = [];

      if (findCategory && findCategory.length > 0) {
        categoryIds = [findCategory[0]._id];
        displayCategory = findCategory[0].categoryName;
      } else if (cleanSlug === "mens" || cleanSlug === "womens") {
        const divisionName = cleanSlug === "mens" ? "Mens" : "Womens";
        findCategory = await Category.find({ division: divisionName });
        if (!findCategory || findCategory.length === 0) {
          return res.status(404).render("errorPage/error", { layout: false });
        }
        categoryIds = findCategory.map((c) => c._id);
        displayCategory = divisionName;
      } else {
        // Fallback match against categoryName ignoring spaces/hyphens/case
        const matched = allCategories.find(
          (c) => getCategorySlug(c) === cleanSlug
        );
        if (!matched) {
          return res.status(404).render("errorPage/error", { layout: false });
        }
        findCategory = [matched];
        categoryIds = [matched._id];
        displayCategory = matched.categoryName;
      }

      const latestProducts = await Product.find({
        category: { $in: categoryIds },
      })
        .sort({ createdAt: -1 })
        .limit(6);

      const findProducts = await Product.find({ category: { $in: categoryIds } })
        .where("price")
        .equals(priceRange)
        .sort(sort)
        .skip(limit * page - limit)
        .limit(limit)
        .exec();

      // getting count of products for pagination
      const count = await Product.find({ category: { $in: categoryIds } })
        .where("price")
        .equals(priceRange)
        .sort(sort)
        .countDocuments();

      const catSeo = buildCategorySeo(displayCategory, page, count);
      const canonicalUrl = getCategoryUrl(cleanSlug, page);

      res.render("master/category", {
        allCategories: allCategories,
        findProducts: findProducts,
        latestProducts: latestProducts,
        findCategory: findCategory,
        minPrice: minPrice,
        maxPrice: maxPrice,
        sortOrder: sortOrder,
        category: displayCategory,
        categorySlug: cleanSlug,
        current: page,
        limit: Math.ceil(count / limit),
        count: count,
        seo: {
          title: catSeo.title,
          description: catSeo.description,
          canonical: canonicalUrl,
          ogTitle: catSeo.title,
          ogDescription: catSeo.description,
          ogImage: DEFAULT_OG_IMAGE,
          ogType: "website",
          robots: "index, follow",
          jsonLd: null,
        },
      });
    } catch (err) {
      console.log(err);
      res.status(500).render("errorPage/error", { layout: false });
    }
  },

  getProductById: async (req, res) => {
    try {
      const slugOrId = String(req.params.id || "").trim();
      if (!slugOrId) {
        return res.status(404).render("errorPage/error", { layout: false });
      }

      // 1. Old ID-based URL -> 301 redirect to clean slug URL
      if (isObjectId(slugOrId)) {
        const byId = await Product.findById(slugOrId).populate("category").exec();
        if (!byId) {
          return res.status(404).render("errorPage/error", { layout: false });
        }
        let slug = byId.slug;
        if (!slug) {
          slug = await ensureUniqueProductSlug(Product, byId, byId._id);
          await Product.updateOne({ _id: byId._id }, { $set: { slug } }).catch(() => {});
        }
        const qsIndex = req.originalUrl.indexOf("?");
        const qs = qsIndex !== -1 ? req.originalUrl.slice(qsIndex) : "";
        return res.redirect(301, `/product/${slug}${qs}`);
      }

      // 2. Clean slug lookup
      let findProduct = await Product.findOne({ slug: slugOrId })
        .populate("category")
        .exec();

      // Case-insensitive slug fallback -> 301 redirect to canonical lowercase slug
      if (!findProduct) {
        const ciMatch = await Product.findOne({
          slug: { $regex: new RegExp(`^${slugOrId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
        })
          .populate("category")
          .exec();
        if (ciMatch && ciMatch.slug) {
          return res.redirect(301, `/product/${ciMatch.slug}`);
        }
        return res.status(404).render("errorPage/error", { layout: false });
      }

      const [allCategories, relatedProducts, isPurchased, isInMyList] =
        await Promise.all([
          Category.find(),
          Product.find({
            _id: { $ne: findProduct._id },
            ...(findProduct.category ? { category: findProduct.category._id } : {}),
          })
            .sort({ createdAt: -1 })
            .limit(4)
            .exec(),
          req.user?.id
            ? Order.exists({
                userId: req.user.id,
                products: { $elemMatch: { productId: findProduct._id } },
              })
            : Promise.resolve(false),
          req.user?.id
            ? Wishlist.exists()
                .where("userId")
                .equals(req.user.id)
                .where("myList.productId")
                .equals(findProduct._id)
            : Promise.resolve(false),
        ]);

      const seoTitle = buildProductSeoTitle(findProduct);
      const seoDescription = buildProductMetaDescription(findProduct);
      const canonicalUrl = getProductUrl(findProduct);
      const ogImage = (
        findProduct.productImagePath && findProduct.productImagePath[0]
      )
        ? `${SITE_URL}/og-image/${findProduct.slug || findProduct._id}.jpg`
        : DEFAULT_OG_IMAGE;
      const jsonLd = buildProductSchema(findProduct);

      res.render("master/productDetails", {
        findProduct: findProduct,
        allCategories: allCategories,
        relatedProducts: relatedProducts,
        isInMyList: isInMyList,
        isPurchased,
        seo: {
          title: seoTitle,
          description: seoDescription,
          canonical: canonicalUrl,
          ogTitle: seoTitle,
          ogDescription: seoDescription,
          ogImage: ogImage,
          ogType: "product",
          robots: "index, follow",
          jsonLd: jsonLd,
        },
      });
    } catch (err) {
      console.log(err);
      res.status(500).render("errorPage/error", { layout: false });
    }
  },

  getProductByKeyword: async (req, res) => {
    try {
      const limit = 9;
      const page = req.params.page || 1;
      const keyword = req.query.name || "";
      const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : 0;
      const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : 100000;
      const sortOrder = req.query.sort || "latest";
      let sort;
      const priceRange = { $gte: minPrice, $lte: maxPrice };
      const newProducts = await Product.find().limit(3);
      if (sortOrder == "asc") {
        sort = { price: 1 };
      } else if (sortOrder == "dsc") {
        sort = { price: -1 };
      } else {
        sort = { createdAt: -1 };
      }
      const allCategories = await Category.find();
      const category = await Category.find({
        categoryName: { $regex: keyword, $options: "i" },
      });
      const findProducts = await Product.find({
        $or: [
          { name: { $regex: keyword, $options: "i" } },
          { brand: { $regex: keyword, $options: "i" } },
          { category: category[0]?.id },
        ],
      })
        .populate("category")
        .where("price")
        .equals(priceRange)
        .sort(sort)
        .skip(limit * page - limit)
        .limit(limit)
        .exec();

      const count = await Product.find({
        $or: [
          { name: { $regex: keyword, $options: "i" } },
          { brand: { $regex: keyword, $options: "i" } },
        ],
      })
        .where("price")
        .equals(priceRange)
        .sort(sort)
        .countDocuments();

      const pageNum = parseInt(page, 10) || 1;
      res.render("master/search", {
        allCategories: allCategories,
        newProducts: newProducts,
        findProducts: findProducts,
        keyword: keyword,
        sortOrder: sortOrder,
        minPrice: minPrice,
        maxPrice: maxPrice,
        count: count,
        current: pageNum,
        limit: Math.ceil(count / limit),
        seo: {
          title: keyword ? `Search: ${keyword} | OUS Collection` : "Search Products | OUS Collection",
          description: keyword
            ? `Search results for "${keyword}" at OUS Collection Pakistan.`
            : "Search women's and men's clothing at OUS Collection Pakistan.",
          canonical: `${SITE_URL}/search/${pageNum}`,
          ogTitle: keyword ? `Search: ${keyword} | OUS Collection` : "Search Products | OUS Collection",
          ogDescription: DEFAULT_DESCRIPTION,
          ogImage: DEFAULT_OG_IMAGE,
          ogType: "website",
          robots: "noindex, follow",
          jsonLd: null,
        },
      });
    } catch (err) {
      console.log(err);
      res.redirect("/");
    }
  },

  autoFill: async (req, res) => {
    let searchKey = req.body.searchKey.trim();
    try {
      let searchResult = await Product.find(
        {
          $or: [
            { name: { $regex: searchKey, $options: "i" } },
            { brand: { $regex: searchKey, $options: "i" } },
          ],
        },
        { name: 1, brand: 1 }
      ).exec();
      searchResult = searchResult.slice(0, 10);
      res.send({ searchResult: searchResult });
    } catch (err) {
      console.log(err);
      res.status(500).json({ err });
    }
  },

  myOrders: async (req, res) => {
    try {
      const allCategories = await Category.find();
      const userId = req.user.id;
      const myOrders = await Order.find({ userId })
        .populate([
          {
            path: "userId",
            model: "User",
          },
          {
            path: "products.productId",
            model: "Product",
          },
        ])
        .sort({ createdAt: -1 })
        .exec();
      res.render("master/myOrders", {
        myOrders: myOrders,
        allCategories: allCategories,
      });
    } catch (err) {
      console.log(err);
      res.redirect("/");
    }
  },

  orderDetails: async (req, res) => {
    try {
      const allCategories = await Category.find();
      const orderId = req.params.id;
      const userId = req.user.id;
      const myOrder = await Order.findById(orderId)
        .populate([
          {
            path: "userId",
            model: "User",
          },
          {
            path: "coupon",
            model: "Coupon",
          },
          {
            path: "products.productId",
            model: "Product",
          },
        ])
        .exec();
      if (myOrder && myOrder.userId.id == userId) {
        res.render("master/orderDetails", {
          myOrder: myOrder,
          allCategories: allCategories,
        });
      } else {
        res.render("errorPage/error", { layout: false });
      }
    } catch (err) {
      console.log(err);
      res.render("errorPage/error", { layout: false });
    }
  },

  getFeaturedProducts: async (req, res) => {
    try {
      const limit = 9;
      const page = req.params.page || 1;
      const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : 0;
      const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : 100000;
      const sortOrder = req.query.sort || "latest";
      let sort;
      const priceRange = { $gte: minPrice, $lte: maxPrice };
      if (sortOrder == "asc") { sort = { price: 1 }; } 
      else if (sortOrder == "dsc") { sort = { price: -1 }; } 
      else { sort = { createdAt: -1 }; }

      const allCategoriesPromise = Category.find();
      const latestProductsPromise = Product.find().sort({ createdAt: -1 }).limit(6);
      const offerProductsPromise = Product.find({ offerPrice: { $ne: null } }).limit(6);
      
      const allProductsPromise = Product.find({ isFeatured: true })
        .populate("category")
        .where("price").equals(priceRange)
        .sort(sort)
        .skip(limit * page - limit)
        .limit(limit)
        .exec();

      const countPromise = Product.find({ isFeatured: true })
        .where("price").equals(priceRange)
        .sort(sort)
        .countDocuments();

      const [allCategories, allProducts, offerProducts, latestProducts, count] =
        await Promise.all([
          allCategoriesPromise, allProductsPromise, offerProductsPromise,
          latestProductsPromise, countPromise,
        ]);
      const pageNum = parseInt(page, 10) || 1;
      const pageSuffix = pageNum > 1 ? ` - Page ${pageNum}` : "";
      res.render("master/shop", {
        allCategories: allCategories,
        allProducts: allProducts,
        offerProducts: offerProducts,
        latestProducts: latestProducts,
        minPrice: minPrice, maxPrice: maxPrice,
        sortOrder: sortOrder, current: pageNum,
        limit: Math.ceil(count / limit), count: count,
        pageTitle: "Featured Products",
        seo: {
          title: `Featured Products${pageSuffix} | OUS Collection`,
          description: "Shop featured women's and men's clothing at OUS Collection. Authentic Pakistani brands including Zellbury, Saya, Khaadi, and Edenrobe.",
          canonical: `${SITE_URL}/shop/featured/${pageNum}`,
          ogTitle: `Featured Products${pageSuffix} | OUS Collection`,
          ogDescription: "Discover our featured clothing picks with online ordering across Pakistan.",
          ogImage: DEFAULT_OG_IMAGE,
          ogType: "website",
          robots: "index, follow",
          jsonLd: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "OUS Collection",
            url: SITE_URL,
            logo: `${SITE_URL}/img/icon-192.png`,
          }),
        },
      });
    } catch (err) {
      console.log(err);
      res.render("errorPage/error", { layout: false });
    }
  },
  
  getSetsProducts: async (req, res) => {
    try {
      const limit = 9;
      const page = req.params.page || 1;
      const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : 0;
      const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : 100000;
      const sortOrder = req.query.sort || "latest";
      let sort;
      const priceRange = { $gte: minPrice, $lte: maxPrice };
      if (sortOrder == "asc") { sort = { price: 1 }; } 
      else if (sortOrder == "dsc") { sort = { price: -1 }; } 
      else { sort = { createdAt: -1 }; }

      const allCategoriesPromise = Category.find();
      const latestProductsPromise = Product.find().sort({ createdAt: -1 }).limit(6);
      const offerProductsPromise = Product.find({ offerPrice: { $ne: null } }).limit(6);
      
      const allProductsPromise = Product.find({ isWholesaleSet: true })
        .populate("category")
        .where("price").equals(priceRange)
        .sort(sort)
        .skip(limit * page - limit)
        .limit(limit)
        .exec();

      const countPromise = Product.find({ isWholesaleSet: true })
        .where("price").equals(priceRange)
        .sort(sort)
        .countDocuments();

      const [allCategories, allProducts, offerProducts, latestProducts, count] =
        await Promise.all([
          allCategoriesPromise, allProductsPromise, offerProductsPromise,
          latestProductsPromise, countPromise,
        ]);
      const pageNum = parseInt(page, 10) || 1;
      const pageSuffix = pageNum > 1 ? ` - Page ${pageNum}` : "";
      res.render("master/shop", {
        allCategories: allCategories,
        allProducts: allProducts,
        offerProducts: offerProducts,
        latestProducts: latestProducts,
        minPrice: minPrice, maxPrice: maxPrice,
        sortOrder: sortOrder, current: pageNum,
        limit: Math.ceil(count / limit), count: count,
        pageTitle: "Set Products",
        seo: {
          title: `Wholesale Sets & Clothing Bundles${pageSuffix} | OUS Collection`,
          description: "Shop wholesale clothing sets and multi-piece bundles at OUS Collection. Order authentic Pakistani suits online across Pakistan.",
          canonical: `${SITE_URL}/shop/sets/${pageNum}`,
          ogTitle: `Wholesale Sets & Bundles${pageSuffix} | OUS Collection`,
          ogDescription: "Order wholesale clothing sets online at OUS Collection with nationwide delivery in Pakistan.",
          ogImage: DEFAULT_OG_IMAGE,
          ogType: "website",
          robots: "index, follow",
          jsonLd: null,
        },
      });
    } catch (err) {
      console.log(err);
      res.render("errorPage/error", { layout: false });
    }
  }
};
