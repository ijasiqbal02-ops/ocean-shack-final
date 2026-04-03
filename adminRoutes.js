const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');
const MenuItem = require('../models/MenuItem');
const Customer = require('../models/Customer');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';

// Admin Login
router.post('/login', (req, res) => {
    let { username, password } = req.body;
    username = (username || '').trim().toLowerCase();
    password = (password || '').trim();

    // Hardcoded for demo
    if (username === 'admin' && password === 'admin123') {
        const token = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET || 'supersecretkey', { expiresIn: '1d' });
        return res.json({ token });
    }
    res.status(401).json({ message: 'Invalid credentials' });
});

// Middleware
const auth = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ message: 'Access denied' });
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (ex) {
        res.status(400).json({ message: 'Invalid token' });
    }
};

// Get all active orders grouped by customer
router.get('/orders', auth, async (req, res) => {
    try {
        const orders = await Order.find({ status: 'active' }).populate('customer_id');
        const result = [];

        for (const order of orders) {
            const items = await OrderItem.find({ order_id: order._id }).populate('item_id');
            result.push({ order, items });
        }

        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update item status
router.put('/order-items/:id/status', auth, async (req, res) => {
    try {
        const { status } = req.body; // 'Placed', 'Cooking', 'Delivered'
        const item = await OrderItem.findByIdAndUpdate(req.params.id, {
            item_status: status,
            is_new: false // clear new flag once admin interacts
        }, { new: true }).populate('item_id');

        const io = req.app.get('io');
        io.emit('item_status_updated', item);

        res.json(item);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update item quantity (Edit)
router.put('/order-items/:id/quantity', auth, async (req, res) => {
    try {
        const { quantity } = req.body;
        const item = await OrderItem.findByIdAndUpdate(req.params.id, { quantity }, { new: true }).populate('item_id');
        const io = req.app.get('io');
        // Reuse item_status_updated event since it replaces the entire item on clients
        io.emit('item_status_updated', item);
        res.json(item);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete an item from order
router.delete('/order-items/:id', auth, async (req, res) => {
    try {
        const item = await OrderItem.findById(req.params.id);
        if (!item) return res.status(404).json({ message: 'Item not found' });

        await OrderItem.findByIdAndDelete(req.params.id);

        const io = req.app.get('io');
        io.emit('item_deleted', { _id: req.params.id, order_id: item.order_id });

        // If order has no more items, maybe mark completed? For now just delete item.
        res.json({ message: 'Deleted' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Mark order completed
router.put('/orders/:id/complete', auth, async (req, res) => {
    try {
        const order = await Order.findByIdAndUpdate(req.params.id, { status: 'completed' }, { new: true });

        const io = req.app.get('io');
        io.emit('order_completed', order);

        res.json(order);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Cancel order completely
router.delete('/orders/:id', auth, async (req, res) => {
    try {
        await Order.findByIdAndDelete(req.params.id);
        await OrderItem.deleteMany({ order_id: req.params.id });

        const io = req.app.get('io');
        io.emit('order_cancelled', req.params.id);

        res.json({ message: 'Order Cancelled successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Menu Management (CRUD)
router.post('/menu', auth, async (req, res) => {
    try {
        const item = new MenuItem(req.body);
        await item.save();

        const io = req.app.get('io');
        io.emit('menu_updated');

        res.status(201).json(item);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/menu/:id', auth, async (req, res) => {
    try {
        const item = await MenuItem.findByIdAndUpdate(req.params.id, req.body, { new: true });

        const io = req.app.get('io');
        io.emit('menu_updated');

        res.json(item);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.delete('/menu/:id', auth, async (req, res) => {
    try {
        await MenuItem.findByIdAndDelete(req.params.id);

        const io = req.app.get('io');
        io.emit('menu_updated');

        res.json({ message: 'Deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all menu items (including unavailable) for admin
router.get('/menu', auth, async (req, res) => {
    try {
        const items = await MenuItem.find();
        res.json(items);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
