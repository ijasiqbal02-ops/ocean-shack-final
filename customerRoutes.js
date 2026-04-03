const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');

// Register or get customer by session
router.post('/session', async (req, res) => {
    try {
        const { name, session_id } = req.body;
        if (!name || !session_id) {
            return res.status(400).json({ message: 'Name and session_id required' });
        }

        let customer = await Customer.findOne({ session_id });
        if (!customer) {
            customer = new Customer({ name, session_id });
            await customer.save();
        } else {
            // Update name if changed
            customer.name = name;
            await customer.save();
        }

        res.json(customer);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
