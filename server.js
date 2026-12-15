const express = require("express");
const mongoose = require("mongoose");

const app = express();
app.use(express.json());

mongoose.connect("mongodb://127.0.0.1:27017/ecommerce")
    .then(() => console.log("MongoDB Connected Successfully"))
    .catch(err => console.log(err));

const productSchema = new mongoose.Schema({
    productName: {
        type: String,
        required: true
    },
    price: {
        type: Number,
        required: true
    },
    description: String,
    category: String,
    stock: {
        type: Number,
        default: 0
    }
});

const Product = mongoose.model("Product", productSchema);

const cartSchema = new mongoose.Schema({
    userId: {
        type: String,
        required: true,
        unique: true
    },
    items: [{
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product"
        },
        quantity: {
            type: Number,
            default: 1
        }
    }]
});

const Cart = mongoose.model("Cart", cartSchema);

const orderSchema = new mongoose.Schema({
    userId: String,
    items: [{
        productId: mongoose.Schema.Types.ObjectId,
        productName: String,
        quantity: Number,
        price: Number
    }],
    totalAmount: Number,
    status: {
        type: String,
        default: "Placed"
    },
    orderDate: {
        type: Date,
        default: Date.now
    }
});

const Order = mongoose.model("Order", orderSchema);

app.post("/api/products", async (req, res) => {
    try {
        const product = await Product.create(req.body);
        res.status(201).json({
            message: "Product created successfully",
            product
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.get("/api/products", async (req, res) => {
    try {
        const products = await Product.find();
        res.json(products);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/api/products/:id", async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        res.json(product);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.put("/api/products/:id", async (req, res) => {
    try {
        const product = await Product.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        );

        if (!product) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        res.json({
            message: "Product updated successfully",
            product
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.delete("/api/products/:id", async (req, res) => {
    try {
        const product = await Product.findByIdAndDelete(req.params.id);

        if (!product) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        res.json({
            message: "Product deleted successfully"
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.post("/api/cart/:userId", async (req, res) => {
    try {
        const { productId, quantity } = req.body;
        const qty = Number(quantity || 1);

        if (!Number.isInteger(qty) || qty < 1) {
            return res.status(400).json({
                message: "Quantity must be a positive integer"
            });
        }

        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        let cart = await Cart.findOne({
            userId: req.params.userId
        });

        if (!cart) {
            cart = new Cart({
                userId: req.params.userId,
                items: []
            });
        }

        const item = cart.items.find(
            i => i.productId.toString() === productId
        );

        if (item) {
            item.quantity += qty;
        } else {
            cart.items.push({
                productId,
                quantity: qty
            });
        }

        await cart.save();

        res.json({
            message: "Item added to cart",
            cart
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.get("/api/cart/:userId", async (req, res) => {
    try {
        const cart = await Cart.findOne({
            userId: req.params.userId
        }).populate("items.productId");

        if (!cart) {
            return res.status(404).json({
                message: "Cart not found"
            });
        }

        res.json(cart);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put("/api/cart/:userId/:productId", async (req, res) => {
    try {
        const { quantity } = req.body;

        if (!Number.isInteger(quantity) || quantity < 1) {
            return res.status(400).json({
                message: "Invalid quantity"
            });
        }

        const cart = await Cart.findOne({
            userId: req.params.userId
        });

        if (!cart) {
            return res.status(404).json({
                message: "Cart not found"
            });
        }

        const item = cart.items.find(
            i => i.productId.toString() === req.params.productId
        );

        if (!item) {
            return res.status(404).json({
                message: "Item not found in cart"
            });
        }

        item.quantity = quantity;
        await cart.save();

        res.json({
            message: "Cart updated successfully",
            cart
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.delete("/api/cart/:userId/:productId", async (req, res) => {
    try {
        const cart = await Cart.findOne({
            userId: req.params.userId
        });

        if (!cart) {
            return res.status(404).json({
                message: "Cart not found"
            });
        }

        cart.items = cart.items.filter(
            i => i.productId.toString() !== req.params.productId
        );

        await cart.save();

        res.json({
            message: "Item removed from cart",
            cart
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.post("/api/orders/:userId", async (req, res) => {
    try {
        const userId = req.params.userId;
        const cart = await Cart.findOne({ userId });

        if (!cart || cart.items.length === 0) {
            return res.status(400).json({
                message: "Cart is empty"
            });
        }

        let totalAmount = 0;
        const orderItems = [];

        for (const item of cart.items) {
            const product = await Product.findById(item.productId);

            if (!product) {
                return res.status(404).json({
                    message: "Product not found"
                });
            }

            if (product.stock < item.quantity) {
                return res.status(400).json({
                    message: "Insufficient stock for " + product.productName
                });
            }

            totalAmount += product.price * item.quantity;

            orderItems.push({
                productId: product._id,
                productName: product.productName,
                quantity: item.quantity,
                price: product.price
            });
        }

        for (const item of cart.items) {
            await Product.findByIdAndUpdate(
                item.productId,
                { $inc: { stock: -item.quantity } }
            );
        }

        const order = await Order.create({
            userId,
            items: orderItems,
            totalAmount
        });

        cart.items = [];
        await cart.save();

        res.status(201).json({
            message: "Order placed successfully",
            order
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/api/orders/:userId", async (req, res) => {
    try {
        const orders = await Order.find({
            userId: req.params.userId
        });

        res.json(orders);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/api/order/:id", async (req, res) => {
    try {
        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        res.json(order);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.put("/api/order/:id", async (req, res) => {
    try {
        const order = await Order.findByIdAndUpdate(
            req.params.id,
            { status: req.body.status },
            { new: true }
        );

        if (!order) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        res.json({
            message: "Order status updated",
            order
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.listen(3000, () => {
    console.log("Server running on port 3005");
});
const cartSchema2 = new mongoose.Schema({
    userName: {
        type: String,
        required: true
    },
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true
    },
    quantity: {
        type: Number,
        required: true
    },
    addedAt: {
        type: Date,
        default: Date.now
    }
});

const Cart2 = mongoose.model("Cart2", cartSchema2);

app.post("/api/cart", async (req, res) => {
    try {
        const { userName, productId, quantity } = req.body;

        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        const cart = await Cart.create({
            userName,
            productId,
            quantity
        });

        res.status(201).json({
            message: "Product added to cart",
            cart
        });

    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});


app.get("/api/cart/:userName", async (req, res) => {
    try {
        const cart = await Cart.find({
            userName: req.params.userName
        }).populate("productId");

        res.json(cart);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


app.put("/api/cart/:id", async (req, res) => {
    try {
        const cart = await Cart.findByIdAndUpdate(
            req.params.id,
            { quantity: req.body.quantity },
            { new: true, runValidators: true }
        );

        if (!cart) {
            return res.status(404).json({
                message: "Cart item not found"
            });
        }

        res.json({
            message: "Cart quantity updated",
            cart
        });

    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});


app.delete("/api/cart/:id", async (req, res) => {
    try {
        const cart = await Cart.findByIdAndDelete(req.params.id);

        if (!cart) {
            return res.status(404).json({
                message: "Cart item not found"
            });
        }

        res.json({
            message: "Cart item removed successfully"
        });

    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});


const orderSchema3 = new mongoose.Schema({
    userName: {
        type: String,
        required: true
    },
    products: [{
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product"
        },
        productName: String,
        quantity: Number,
        price: Number
    }],
    totalAmount: {
        type: Number,
        required: true
    },
    orderStatus: {
        type: String,
        default: "Pending"
    },
    orderDate: {
        type: Date,
        default: Date.now
    }
});

const Order3 = mongoose.model("Order3", orderSchema3);

app.post("/api/orders", async (req, res) => {
    try {
        const { userName } = req.body;

        const cartItems = await Cart2.find({ userName });

        if (!cartItems.length) {
            return res.status(400).json({
                message: "Cart is empty"
            });
        }

        let totalAmount = 0;
        const products = [];

        for (const item of cartItems) {
            const product = await Product.findById(item.productId);

            if (!product) {
                return res.status(404).json({
                    message: "Product not found"
                });
            }

            if (product.stock < item.quantity) {
                return res.status(400).json({
                    message: "Insufficient stock for " + product.productName
                });
            }

            totalAmount += product.price * item.quantity;

            products.push({
                productId: product._id,
                productName: product.productName,
                quantity: item.quantity,
                price: product.price
            });
        }

        for (const item of cartItems) {
            await Product.findByIdAndUpdate(
                item.productId,
                { $inc: { stock: -item.quantity } }
            );
        }

        const order = await Order3.create({
            userName,
            products,
            totalAmount,
            orderStatus: "Placed"
        });

        await Cart2.deleteMany({ userName });

        res.status(201).json({
            message: "Order placed successfully",
            order
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


app.get("/api/orders", async (req, res) => {
    try {
        const orders = await Order3.find();

        res.json(orders);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


app.get("/api/orders/:id", async (req, res) => {
    try {
        const order = await Order3.findById(req.params.id);

        if (!order) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        res.json(order);

    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});


app.put("/api/orders/:id/status", async (req, res) => {
    try {
        const order = await Order3.findByIdAndUpdate(
            req.params.id,
            { orderStatus: req.body.orderStatus },
            { new: true, runValidators: true }
        );

        if (!order) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        res.json({
            message: "Order status updated successfully",
            order
        });

    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});