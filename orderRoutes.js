const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');

// Create or Append to Order
router.post('/', async (req, res) => {
    try {
        const { customer_id, items } = req.body; // items: [{ item_id, quantity }]

        const Customer = require('../models/Customer');
        const MenuItem = require('../models/MenuItem');

        // Check if customer exists in current DB
        const actualCustomer = await Customer.findById(customer_id);
        if (!actualCustomer) {
            return res.status(400).json({ error: 'SESSION_EXPIRED', message: 'Session expired due to database reset. Please refresh to start a new session.' });
        }

        // Check if all items exist in current DB
        for (const item of items) {
            const actualItem = await MenuItem.findById(item.item_id);
            if (!actualItem) {
                return res.status(400).json({ error: 'SESSION_EXPIRED', message: 'Menu items have changed. Please clear your cart and refresh the page.' });
            }
        }

        // Check for active order
        let order = await Order.findOne({ customer_id, status: 'active' });

        if (!order) {
            // Create new order
            order = new Order({ customer_id });
            await order.save();
        }

        const io = req.app.get('io');
        const addedItems = [];

        // Add items
        for (const item of items) {
            const orderItem = new OrderItem({
                order_id: order._id,
                item_id: item.item_id,
                quantity: item.quantity,
                note: item.note || '',
                is_new: true
            });
            await orderItem.save();
            const populatedItem = await OrderItem.findById(orderItem._id).populate('item_id');
            addedItems.push(populatedItem);
        }

        const populatedOrder = await Order.findById(order._id).populate('customer_id');

        // Notify admin dashboard
        io.emit('new_order_items', { order: populatedOrder, items: addedItems });

        res.status(201).json({ order: populatedOrder, addedItems });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get active order for customer
router.get('/active/:customer_id', async (req, res) => {
    try {
        const order = await Order.findOne({ customer_id: req.params.customer_id, status: 'active' });
        if (!order) {
            return res.json(null);
        }
        const items = await OrderItem.find({ order_id: order._id }).populate('item_id');
        res.json({ order, items });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete item from active order
router.delete('/items/:id', async (req, res) => {
    try {
        const item = await OrderItem.findById(req.params.id);
        if (!item) return res.status(404).json({ message: 'Item not found' });

        await OrderItem.findByIdAndDelete(req.params.id);

        const io = req.app.get('io');
        io.emit('item_deleted', { _id: req.params.id, order_id: item.order_id });

        res.json({ message: 'Deleted by customer' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
