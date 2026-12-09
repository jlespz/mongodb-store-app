const express = require('express')
const mongoose = require('mongoose')
const { faker } = require('@faker-js/faker')
const session = require('express-session')

const app = express()
app.set('view engine', 'ejs')
app.use(express.urlencoded({ extended: true }))
app.use(session({
    secret: 'secretkey',
    resave: false,
    saveUninitialized: true
}))

mongoose.connect('mongodb://localhost:27017/storeDB')

const productSchema = new mongoose.Schema({
    productId: String,
    name: String,
    price: Number,
    description: String,
    image: String,
    quantity: Number
})

const userSchema = new mongoose.Schema({
    username: String
})

const orderSchema = new mongoose.Schema({
    orderId: String,
    username: String,
    date: Date,
    items: [
        {
            productId: String,
            name: String,
            price: Number,
            qty: Number,
            image: String,
            rating: { type: Number, default: null }
        }
    ]
})

const reviewSchema = new mongoose.Schema({
    productId: String,
    username: String,
    orderId: String,
    rating: Number
})

const Product = mongoose.model('Product', productSchema)
const User = mongoose.model('User', userSchema)
const Order = mongoose.model('Order', orderSchema)
const Review = mongoose.model('Review', reviewSchema)

function requireLogin(req, res, next) {
    if (!req.session.username) return res.redirect('/')
    next()
}

app.get('/', (req, res) => {
    if (req.session.username) return res.redirect('/home')
    res.render('login', { error: null })
})

app.post('/register', async (req, res) => {
    const { username } = req.body
    const existing = await User.findOne({ username })
    if (existing) return res.render('login', { error: 'Username already exists' })
    await User.create({ username })
    req.session.username = username
    res.redirect('/home')
})

app.post('/login', async (req, res) => {
    const { username } = req.body
    const user = await User.findOne({ username })
    if (!user) return res.render('error', { message: 'Username not found', back: '/' })
    req.session.username = username
    res.redirect('/home')
})

app.get('/logout', (req, res) => {
    req.session.destroy()
    res.redirect('/')
})

app.get('/home', requireLogin, (req, res) => {
    res.render('index', { username: req.session.username })
})

app.get('/generate', requireLogin, async (req, res) => {
    for (let i = 0; i < 20; i++) {
        const p = {
            productId: faker.string.uuid(),
            name: faker.commerce.productName(),
            price: parseFloat(faker.commerce.price()),
            description: faker.commerce.productDescription(),
            image: `https://picsum.photos/seed/${faker.string.alphanumeric(6)}/200/200`,
            quantity: faker.number.int({ min: 1, max: 10 })
        }
        await Product.findOneAndUpdate({ productId: p.productId }, p, { upsert: true })
    }
    res.render('generate')
})

app.get('/products', requireLogin, async (req, res) => {
    const products = await Product.find()

    // get avg rating for each product
    const productList = await Promise.all(products.map(async (p) => {
        const reviews = await Review.find({ productId: p.productId })
        const avgRating = reviews.length > 0
            ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
            : null
        return {
            ...p.toObject(),
            avgRating,
            reviewCount: reviews.length
        }
    }))

    res.render('products', { products: productList })
})

app.post('/cart/add', requireLogin, async (req, res) => {
    const { productId } = req.body
    const product = await Product.findOne({ productId })
    if (!req.session.cart) req.session.cart = []
    const existing = req.session.cart.find(i => i.productId === productId)
    if (existing) {
        existing.qty += 1
    } else {
        req.session.cart.push({
            productId: product.productId,
            name: product.name,
            price: product.price,
            image: product.image,
            qty: 1
        })
    }
    res.redirect('/products')
})

app.get('/cart', requireLogin, async (req, res) => {
    const cart = req.session.cart || []
    res.render('cart', { cart })
})

app.post('/cart/remove', requireLogin, (req, res) => {
    const { productId } = req.body
    if (!req.session.cart) req.session.cart = []
    const existing = req.session.cart.find(i => i.productId === productId)
    if (existing) {
        if (existing.qty > 1) {
            existing.qty -= 1
        } else {
            req.session.cart = req.session.cart.filter(i => i.productId !== productId)
        }
    }
    res.redirect('/cart')
})

app.post('/checkout', requireLogin, async (req, res) => {
    const cart = req.session.cart || []
    if (cart.length === 0) return res.redirect('/cart')

    let issues = []

    for (const item of cart) {
        const product = await Product.findOne({ productId: item.productId })
        if (!product || product.quantity < item.qty) {
            issues.push({
                name: item.name,
                wanted: item.qty,
                available: product ? product.quantity : 0
            })
            item.qty = product ? product.quantity : 0
        }
    }

    req.session.cart = cart.filter(i => i.qty > 0)

    if (issues.length > 0) {
        return res.render('cart', { cart: req.session.cart, issues })
    }

    for (const item of cart) {
        await Product.findOneAndUpdate(
            { productId: item.productId },
            { $inc: { quantity: -item.qty } }
        )
    }

    await Order.create({
        orderId: faker.string.uuid(),
        username: req.session.username,
        date: new Date(),
        items: cart.map(i => ({
            productId: i.productId,
            name: i.name,
            price: i.price,
            qty: i.qty,
            image: i.image,
            rating: null
        }))
    })

    req.session.cart = []
    res.render('checkout')
})

app.get('/orders', requireLogin, async (req, res) => {
    const orders = await Order.find({ username: req.session.username }).sort({ date: -1 })

    // check which items already have a review
    const ordersWithReviews = await Promise.all(orders.map(async (order) => {
        const items = await Promise.all(order.items.map(async (item) => {
            const review = await Review.findOne({
                productId: item.productId,
                username: req.session.username,
                orderId: order.orderId
            })
            return {
                ...item.toObject(),
                existingRating: review ? review.rating : null
            }
        }))
        return { ...order.toObject(), items }
    }))

    res.render('orders', { orders: ordersWithReviews })
})

app.post('/review', requireLogin, async (req, res) => {
    const { productId, orderId, rating } = req.body

    const existing = await Review.findOne({
        productId,
        username: req.session.username,
        orderId
    })

    if (!existing) {
        await Review.create({
            productId,
            username: req.session.username,
            orderId,
            rating: parseInt(rating)
        })
    }

    res.redirect('/orders')
})

app.listen(3000, () => {
    console.log('server running on http://localhost:3000')
})