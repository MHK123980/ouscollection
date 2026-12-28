const mongoose = require("mongoose")
const Order = require("./order")

const reviewSchema = mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    rating: {
        type: Number,
        required: true
    },
    review: {
        type: String,

    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: "User"
    }
}, { timeStamps: true })

const productSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
    },
    slug: {
        type: String,
        unique: true,
        sparse: true,
        trim: true,
        lowercase: true
    },
    quantity: {
        type: Number,
        required: true
    },
    category: {
        type: mongoose.Schema.Types.ObjectId,
        required: false,
        ref: "Category"
    },
    subCategory: {
        type: mongoose.Schema.Types.ObjectId,
        required: false,
        ref: "subCategory"
    },
    isFeatured: {
        type: Boolean,
        default: false
    },
    productImagePath: [String],
    price: {
        type: Number,
        required: true
    },
    discount: Number,
    offerPrice: Number,
    isFreeDelivery: {
        type: Boolean,
        default: false
    },
    deliveryCharges: {
        type: Number,
        required: true,
        default: 0
    },
    increaseDeliveryChargesWithQuantity: {
        type: Boolean,
        default: false
    },
    deliveryChargeTiers: [{
        quantity: Number,
        charge: Number
    }],
    description: {
        type: String,
        required: true
    },
    isWholesaleSet: {
        type: Boolean,
        default: false
    },
    piecesPerSet: {
        type: Number,
        default: 1
    },
    brand: String,
    rating: {
        type: [Number]
    },
    reviews: [reviewSchema],
    avgRating: {
        type: Number,
        required: true,
        default: 0,
    },
    totalReviews: {
        type: Number,
        required: true,
        default: 0,
    },
}, { timestamps: true })


productSchema.pre("remove", function (next) {
    Order.find({ product: this.id }, (err, orders) => {
        if (err) {
            next(err)
        }
        else if (orders.length > 0) {
            next(new Error("This item cant be deleted."))
        }
        else {
            next()
        }
    })
})

module.exports = mongoose.model("Product", productSchema)