const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');
const Expense = require('../models/Expense');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';

// Owner Login
router.post('/login', (req, res) => {
    let { username, password } = req.body;
    username = (username || '').trim().toLowerCase();
    password = (password || '').trim();

    // Hardcoded for demo
    if (username === 'owner' && password === 'owner123') {
        const token = jwt.sign({ role: 'owner' }, JWT_SECRET, { expiresIn: '1d' });
        return res.json({ token, role: 'owner' });
    }
    res.status(401).json({ message: 'Invalid credentials' });
});

// Middleware
const auth = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ message: 'Access denied' });
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.role !== 'owner') {
           return res.status(403).json({ message: 'Forbidden' });
        }
        req.user = decoded;
        next();
    } catch (ex) {
        res.status(400).json({ message: 'Invalid token' });
    }
};

// Get Analytics Dashboard Data based on Date Range
router.get('/analytics', auth, async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        let orderQuery = { status: 'completed' };
        let expenseQuery = {};

        if (startDate && endDate) {
            orderQuery.updatedAt = { $gte: new Date(startDate), $lte: new Date(endDate) };
            expenseQuery.date = { $gte: new Date(startDate), $lte: new Date(endDate) };
        }

        // Get completed orders
        const orders = await Order.find(orderQuery);
        const orderIds = orders.map(o => o._id);

        // Get order items and populate menu item details
        const orderItems = await OrderItem.find({ order_id: { $in: orderIds } }).populate('item_id');

        // Calculate sales per item and total sales
        let totalSales = 0;
        const itemsStats = {}; // map menu item id -> { name, quantity, revenue }

        orderItems.forEach(oi => {
            if (oi.item_id) {
                const itemId = oi.item_id._id.toString();
                const price = oi.item_id.price || 0;
                const revenue = oi.quantity * price;

                if (!itemsStats[itemId]) {
                    itemsStats[itemId] = {
                        itemName: oi.item_id.name,
                        quantity: 0,
                        revenue: 0
                    };
                }
                itemsStats[itemId].quantity += oi.quantity;
                itemsStats[itemId].revenue += revenue;
                totalSales += revenue;
            }
        });

        // Convert dict to array
        const salesPerItem = Object.values(itemsStats);

        // Get expenses for the date range
        const expenses = await Expense.find(expenseQuery).sort({ date: -1 });
        const totalExpenses = expenses.reduce((sum, exp) => sum + exp.amount, 0);

        const profit = totalSales - totalExpenses;

        res.json({
            totalSales,
            totalExpenses,
            profit,
            salesPerItem,
            expenses
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Expenses CRUD
router.post('/expenses', auth, async (req, res) => {
    try {
        const expense = new Expense(req.body);
        await expense.save();
        res.status(201).json(expense);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.delete('/expenses/:id', auth, async (req, res) => {
    try {
        await Expense.findByIdAndDelete(req.params.id);
        res.json({ message: 'Expense deleted' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
