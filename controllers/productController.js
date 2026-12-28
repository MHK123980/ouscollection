const Product = require("../models/product")
const Cart = require("../models/cart")
const Wishlist = require("../models/wishlist")
const { uploadToImgBB } = require("../services/imageService")
const { ensureUniqueProductSlug } = require("../utils/seo")

// Helper function to upload images in batches
async function uploadImagesInBatches(files, batchSize = 5) {
    let uploadedUrls = [];
    for (let i = 0; i < files.length; i += batchSize) {
        const batch = files.slice(i, i + batchSize);
        const batchPromises = batch.map(file => uploadToImgBB(file.buffer));
        try {
            const urls = await Promise.all(batchPromises);
            uploadedUrls.push(...urls);
        } catch (uploadErr) {
            console.error("ImgBB upload error:", uploadErr);
            throw new Error("Image upload failed. Try uploading fewer or smaller images. " + uploadErr.message);
        }
    }
    return uploadedUrls;
}

module.exports = {
    uploadSingleImage: async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ success: false, message: "No image provided" });
            }
            const url = await uploadToImgBB(req.file.buffer);
            return res.json({ success: true, url: url });
        } catch (error) {
            console.error("Single image upload error:", error);
            return res.status(500).json({ success: false, message: error.message });
        }
    },

    addProduct: async (req, res) => {
        try {
            const price = parseFloat(req.body.price)
            const discount = req.body.discount ? parseFloat(req.body.discount) : null
            const offerPrice = req.body.discount ? price - ((price / 100) * discount) : null;
            const isFeatured = req.body.isFeatured == 'on' ? true : false
            const isWholesaleSet = req.body.isWholesaleSet == 'on' ? true : false
            const piecesPerSet = req.body.piecesPerSet ? Number(req.body.piecesPerSet) : 1

            let productImages = [];
            if (req.body.uploadedImages) {
                let urls = Array.isArray(req.body.uploadedImages) ? req.body.uploadedImages : [req.body.uploadedImages];
                productImages.push(...urls);
            }
            if (req.files && req.files.length > 0) {
                // Upload in batches concurrently to speed up the process
                const batchUrls = await uploadImagesInBatches(req.files);
                productImages.push(...batchUrls);
            }

            // Process Delivery Tiers
            let deliveryChargeTiers = [];
            if (req.body.tierQuantities && req.body.tierCharges) {
                let quantities = Array.isArray(req.body.tierQuantities) ? req.body.tierQuantities : [req.body.tierQuantities];
                let charges = Array.isArray(req.body.tierCharges) ? req.body.tierCharges : [req.body.tierCharges];
                for (let i = 0; i < quantities.length; i++) {
                    if (quantities[i] && charges[i]) {
                        deliveryChargeTiers.push({
                            quantity: Number(quantities[i]),
                            charge: Number(charges[i])
                        });
                    }
                }
                // Sort ascending by quantity
                deliveryChargeTiers.sort((a, b) => a.quantity - b.quantity);
            }

            const slug = await ensureUniqueProductSlug(Product, {
                name: req.body.name,
                brand: req.body.brand
            });

            const product = new Product({
                name: req.body.name,
                slug: slug,
                brand: req.body.brand,
                category: req.body.category || null,
                quantity: req.body.quantity,
                price: price,
                discount: discount,
                offerPrice: offerPrice,
                isFreeDelivery: req.body.isFreeDelivery == 'on' ? true : false,
                deliveryCharges: req.body.deliveryCharges ? Number(req.body.deliveryCharges) : 0,
                increaseDeliveryChargesWithQuantity: req.body.increaseDeliveryChargesWithQuantity == 'on' ? true : false,
                deliveryChargeTiers: deliveryChargeTiers,
                isFeatured: isFeatured,
                isWholesaleSet: isWholesaleSet,
                piecesPerSet: piecesPerSet,
                description: req.body.description,
                productImagePath: productImages.length > 0 ? productImages : null
            })
            await product.save()
            
            // Emit new_product event
            const pusher = req.app.get('pusher');
            if (pusher) {
                const populatedProduct = await Product.findById(product._id).populate('category').exec();
                await pusher.trigger('ecommerce-channel', 'new_product', populatedProduct);
                await pusher.trigger('ecommerce-channel', 'site_updated', {});
            }

            res.redirect("/admin/products")

        } catch (err) {
            console.log(err)
            req.flash("message", "Error Adding product: " + err.message)
            res.redirect("/admin/products")
        }

    },

    editProduct: async (req, res) => {
        let product
        try {
            product = await Product.findById(req.params.id)
            const price = parseFloat(req.body.price)
            const discount = req.body.discount ? parseFloat(req.body.discount) : null
            const offerPrice = req.body.discount ? price - ((price / 100) * discount) : null;
            const isFeatured = req.body.isFeatured == "on" ? true : false
            const isWholesaleSet = req.body.isWholesaleSet == 'on' ? true : false
            const piecesPerSet = req.body.piecesPerSet ? Number(req.body.piecesPerSet) : 1
            const oldProductImages = product.productImagePath

            let productImages = oldProductImages || [];
            
            // Handle deleted images
            if (req.body.deletedImages) {
                let deleted = Array.isArray(req.body.deletedImages) ? req.body.deletedImages : [req.body.deletedImages];
                deleted = deleted.map(d => String(d).trim());
                productImages = productImages.filter(img => !deleted.includes(String(img).trim()));
            }

            if (req.body.uploadedImages) {
                let urls = Array.isArray(req.body.uploadedImages) ? req.body.uploadedImages : [req.body.uploadedImages];
                productImages.push(...urls);
            }

            if (req.files && req.files.length > 0) {
                // Upload in batches concurrently
                const newUrls = await uploadImagesInBatches(req.files);
                productImages.push(...newUrls);
            }

            // Process Delivery Tiers
            let deliveryChargeTiers = [];
            if (req.body.tierQuantities && req.body.tierCharges) {
                let quantities = Array.isArray(req.body.tierQuantities) ? req.body.tierQuantities : [req.body.tierQuantities];
                let charges = Array.isArray(req.body.tierCharges) ? req.body.tierCharges : [req.body.tierCharges];
                for (let i = 0; i < quantities.length; i++) {
                    if (quantities[i] && charges[i]) {
                        deliveryChargeTiers.push({
                            quantity: Number(quantities[i]),
                            charge: Number(charges[i])
                        });
                    }
                }
                // Sort ascending by quantity
                deliveryChargeTiers.sort((a, b) => a.quantity - b.quantity);
            }

            // Keep existing slug stable if name/brand unchanged; otherwise generate unique slug
            let slug = product.slug;
            if (!slug || product.name !== req.body.name || (product.brand || "") !== (req.body.brand || "")) {
                slug = await ensureUniqueProductSlug(Product, {
                    name: req.body.name,
                    brand: req.body.brand
                }, product._id);
            }

            await Product.findByIdAndUpdate(req.params.id, {
                name: req.body.name,
                slug: slug,
                brand: req.body.brand,
                category: req.body.category || null,
                quantity: req.body.quantity,
                price: price,
                discount: discount,
                offerPrice: offerPrice,
                isFreeDelivery: req.body.isFreeDelivery == 'on' ? true : false,
                deliveryCharges: req.body.deliveryCharges ? Number(req.body.deliveryCharges) : 0,
                increaseDeliveryChargesWithQuantity: req.body.increaseDeliveryChargesWithQuantity == 'on' ? true : false,
                deliveryChargeTiers: deliveryChargeTiers,
                isFeatured: isFeatured,
                isWholesaleSet: isWholesaleSet,
                piecesPerSet: piecesPerSet,
                description: req.body.description,
                productImagePath: productImages
            })

            // Note: On Vercel we don't delete files from disk because no files are stored on disk.
            // Old ImgBB links will just remain active.

            const pusher = req.app.get('pusher');
            if (pusher) { 
                await pusher.trigger('ecommerce-channel', 'site_updated', {});
            }
            if (req.xhr || (req.headers.accept && req.headers.accept.indexOf('json') > -1)) {
                return res.json({ success: true, message: "Product updated successfully" });
            }
            res.redirect("/admin/products")
        } catch (err) {
            console.log(err)
            if (req.xhr || (req.headers.accept && req.headers.accept.indexOf('json') > -1)) {
                return res.status(500).json({ success: false, message: "Error updating product: " + err.message });
            }
            req.flash("message", "Error updating product: " + err.message)
            res.redirect("/admin/products")
        }
    },
    markOutOfStock: async (req, res) => {
        try {
            await Product.findByIdAndUpdate(req.params.id, { quantity: 0 });
            const pusher = req.app.get('pusher');
            if (pusher) { await pusher.trigger('ecommerce-channel', 'site_updated', {}); }
            res.json({ success: true, message: "Product marked as out of stock" });
        } catch (err) {
            console.log(err);
            res.status(500).json({ success: false, message: "Error updating stock" });
        }
    },

    deleteProduct: async (req, res) => {
        try {
            const productId = req.params.id;
            
            // Delete product completely from the database
            await Product.findByIdAndDelete(productId);
            
            // Also remove this product from all user carts
            await Cart.updateMany(
                { "products.productId": productId },
                { $pull: { products: { productId: productId } } }
            );

            // Also remove this product from all user wishlists
            await Wishlist.updateMany(
                { "myList.productId": productId },
                { $pull: { myList: { productId: productId } } }
            );

            const pusher = req.app.get('pusher');
            if (pusher) { await pusher.trigger('ecommerce-channel', 'site_updated', {}); }
            res.redirect(req.get('referer') || "/admin/products")
        } catch (err) {
            console.log(err)
            req.flash("message", "Error deleting product")
            res.redirect(req.get('referer') || "/admin/products")
        }
    },

    bulkDeleteProducts: async (req, res) => {
        try {
            const { productIds } = req.body;
            if (!productIds || !Array.isArray(productIds) || productIds.length === 0) {
                return res.status(400).json({ message: "No products selected" });
            }
            
            // Delete products completely from the database
            await Product.deleteMany({ _id: { $in: productIds } });
            
            // Also remove these products from all user carts
            await Cart.updateMany(
                { "products.productId": { $in: productIds } },
                { $pull: { products: { productId: { $in: productIds } } } }
            );

            // Also remove these products from all user wishlists
            await Wishlist.updateMany(
                { "myList.productId": { $in: productIds } },
                { $pull: { myList: { productId: { $in: productIds } } } }
            );

            const pusher = req.app.get('pusher');
            if (pusher) { await pusher.trigger('ecommerce-channel', 'site_updated', {}); }
            
            res.status(200).json({ message: "Selected products deleted successfully" });
        } catch (err) {
            console.log(err)
            res.status(500).json({ message: "Error deleting products" });
        }
    },
}
