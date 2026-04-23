const mongoose = require("mongoose");

const PaymentSchema = new mongoose.Schema(
  {
    lease_id: { type: mongoose.Schema.Types.ObjectId, ref: "Lease", required: true },
    amount: { type: Number, required: true, min: 0 },
    payment_date: { type: Date, required: true },
    status: { type: String, required: true, enum: ["successful", "failed"] },
  },
  { timestamps: true }
);

PaymentSchema.index({ lease_id: 1, payment_date: -1 });

module.exports = mongoose.model("Payment", PaymentSchema);

