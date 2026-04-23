const mongoose = require("mongoose");

const PropertySchema = new mongoose.Schema(
  {
    address: { type: String, required: true, trim: true },
    landlord_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

PropertySchema.index({ landlord_id: 1 });

module.exports = mongoose.model("Property", PropertySchema);

