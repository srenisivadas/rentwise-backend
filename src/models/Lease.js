const mongoose = require("mongoose");

const LeaseSchema = new mongoose.Schema(
  {
    property_id: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true },
    tenant_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    start_date: { type: Date, required: true },
    end_date: { type: Date, required: true },
    rent_amount: { type: Number, required: true, min: 0 },

    lease_document_url: { type: String },
  },
  { timestamps: true }
);

LeaseSchema.index({ tenant_id: 1 });
LeaseSchema.index({ property_id: 1 });

module.exports = mongoose.model("Lease", LeaseSchema);

