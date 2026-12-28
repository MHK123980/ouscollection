const express = require("express");
const router = express.Router();
const User = require("../models/users");
const passport = require("passport");
const Category = require("../models/category");
const userControl = require("../controllers/userController");
const shopControl = require("../controllers/shopController");
const orderControl = require("../controllers/orderController");
const courierTrackingControl = require("../controllers/courierTrackingController");
const seoControl = require("../controllers/seoController");
const ogImageControl = require("../controllers/ogImageController");
const authentication = require("../middleware/authentication");
const { otpVerification, getOtpForm, sendOtp } = require("../middleware/otp");
const { getCategoryPath, SITE_URL, DEFAULT_OG_IMAGE } = require("../utils/seo");

// SEO: Dynamic XML Sitemap, Robots.txt, and smart WhatsApp/OG image compression
router.get("/sitemap.xml", seoControl.getSitemap);
router.get("/robots.txt", seoControl.getRobots);
router.get("/og-image/:slug", ogImageControl.getProductOgImage);

router.get(
  "/",
  authentication.checkAccountVerifiedInIndex,
  shopControl.getHome
);

// 301 Redirect old /shop/category/:category/:page? URLs to clean slug URLs
router.get("/shop/category/:category/:page?", (req, res) => {
  const rawCategory = decodeURIComponent(req.params.category || "");
  const pageNum = parseInt(req.params.page, 10) || 1;
  const cleanPath = getCategoryPath(rawCategory, pageNum);
  const qsIndex = req.originalUrl.indexOf("?");
  const qs = qsIndex !== -1 ? req.originalUrl.slice(qsIndex) : "";
  return res.redirect(301, `${cleanPath}${qs}`);
});

router.get(
  "/shop",
  authentication.checkAccountVerifiedInIndex,
  shopControl.getAllProducts
);
router.get(
  "/shop/featured/:page?",
  authentication.checkAccountVerifiedInIndex,
  shopControl.getFeaturedProducts
);
router.get(
  "/shop/sets/:page?",
  authentication.checkAccountVerifiedInIndex,
  shopControl.getSetsProducts
);
router.get(
  "/shop/:slugOrPage",
  authentication.checkAccountVerifiedInIndex,
  (req, res, next) => {
    if (/^\d+$/.test(req.params.slugOrPage)) {
      req.params.page = req.params.slugOrPage;
      return shopControl.getAllProducts(req, res, next);
    }
    req.params.category = req.params.slugOrPage;
    req.params.page = 1;
    return shopControl.getShopByCategory(req, res, next);
  }
);
router.get(
  "/shop/:category/:page",
  authentication.checkAccountVerifiedInIndex,
  shopControl.getShopByCategory
);
router.get(
  "/product/:id",
  authentication.checkAccountVerifiedInIndex,
  shopControl.getProductById
);
router.get(
  "/search/:page",
  authentication.checkAccountVerifiedInIndex,
  shopControl.getProductByKeyword
);
// Customer Order Tracking (Live / No-Refresh)
router.get("/track-order", courierTrackingControl.getTrackOrderPage);
router.get("/api/track-order/:orderId", courierTrackingControl.trackOrderApi);

router.get("/contact",
  authentication.checkAccountVerifiedInIndex,
  async (req, res) => {
    const allCategories = await Category.find();
    res.render("master/contact", {
      allCategories: allCategories,
      seo: {
        title: "Contact Us | OUS Collection",
        description: "Contact OUS Collection in Hyderabad, Pakistan for women's and men's clothing orders, wholesale inquiries, and customer support.",
        canonical: `${SITE_URL}/contact`,
        ogTitle: "Contact Us | OUS Collection",
        ogDescription: "Get in touch with OUS Collection for clothing orders and support across Pakistan.",
        ogImage: DEFAULT_OG_IMAGE,
        ogType: "website",
        robots: "index, follow",
        jsonLd: null,
      },
    });
  }
);

router.get("/login", (req, res) => {
  // Customer login disabled — redirect to home
  res.redirect("/")
})
router.get("/register", (req, res) => {
  // Customer registration disabled — redirect to home
  res.redirect("/")
})

router.get(
  "/auth/google",
  authentication.checkLoggedOut,
  passport.authenticate("google")
);

router.get(
  "/auth/google/myStyle",
  authentication.checkLoggedOut,
  passport.authenticate("google", { failureRedirect: "/login" }),
  function (req, res) {
    // Successful authentication, redirect home.
    if (req.user.isAdmin === true) {
      res.redirect("/admin");
    } else {
      res.redirect("/");
    }
  }
);

router.get(
  "/auth/facebook",
  authentication.checkLoggedOut,
  passport.authenticate("facebook", { scope: ["email"] })
);

router.get(
  "/auth/facebook/myStyle",
  authentication.checkLoggedOut,
  passport.authenticate("facebook", { failureRedirect: "/login" }),
  function (req, res) {
    // Successful authentication, redirect home.
    if (req.user.isAdmin === true) {
      res.redirect("/admin");
    } else {
      res.redirect("/");
    }
  }
);

router.get(
  "/forgetPassword",
  authentication.checkLoggedOut,
  async (req, res) => {
    const allCategories = await Category.find();
    res.render("master/forgetPassword", { allCategories });
  }
);

router.get(
  "/reset/:email/password/:id",
  authentication.checkLoggedOut,
  async (req, res) => {
    try {
      const errorMessage = req.flash("message");
      const email = req.params.email;
      const passwordResetId = req.params.id;
      const user = await User.findOne({ email });
      const allCategories = await Category.find();
      if (user.passwordResetId === passwordResetId) {
        res.render("master/resetPassword", {
          allCategories,
          email,
          errorMessage,
        });
      } else {
        res.render("errorPage/error", { layout: false });
      }
    } catch (err) {
      console.log(err);
      res.redirect("/error");
    }
  }
);

router.get("/error", (req, res) => {
  res.render("errorPage/error", { layout: false });
});

router.post("/autoFill", shopControl.autoFill);
router.post("/validateOtp", otpVerification);
router.post("/forgetPassword", shopControl.forgetPassword);
router.post("/resetPassword", userControl.resetPassword);

router.post("/resendOtp", async (req, res) => {
  getOtpForm(req, res);
  await sendOtp(req, res);
  req.flash("message", "Otp resend successful");
});
router.post("/login", (req, res) => {
  // Customer login disabled
  res.redirect("/")
});
router.post("/register", userControl.userRegister);

router.delete("/logout", userControl.userLogout);

router.get("/order/pending/:id", orderControl.getOrderPending);

module.exports = router;
