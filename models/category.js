const mongoose = require("mongoose")
const Product = require("./product")
const categorySchema = new mongoose.Schema({
    categoryName: {
        type: String,
        required: true
    },
    slug: {
        type: String,
        unique: true,
        sparse: true,
        trim: true,
        lowercase: true
    },
    division: {
        type: String,
        enum: ['Mens', 'Womens'],
        required: true
    }
})

categorySchema.pre("remove", function (next) {
    Product.find({ category: this.id }, (err, products) => {
        if (err) {
            next(err)
        }
        else if (products.length > 0) {
            next(new Error("This category has still products"))
        }
        else {
            next()
        }
    })
})

module.exports = mongoose.model("Category", categorySchema)