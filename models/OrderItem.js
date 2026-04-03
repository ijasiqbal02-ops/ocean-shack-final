const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
    order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    item_id: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    quantity: { type: Number, required: true, min: 1 },
    note: { type: String, default: '' },
    item_status: { type: String, enum: ['Placed', 'Cooking', 'Delivered'], default: 'Placed' },
    is_new: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('OrderItem', orderItemSchema);
