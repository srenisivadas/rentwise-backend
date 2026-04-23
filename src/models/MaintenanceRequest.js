const mongoose = require("mongoose");

const MaintenanceRequestSchema = new mongoose.Schema(
  {
    lease_id: { type: mongoose.Schema.Types.ObjectId, ref: "Lease", required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },

    status: {
      type: String,
      required: true,
      enum: ["submitted", "in-progress", "resolved"],
      default: "submitted",
    },
    urgency: {
      type: String,
      required: true,
      enum: ["low", "medium", "high"],
      default: "medium",
    },

    status_history: [
      {
        status: { type: String, required: true, enum: ["submitted", "in-progress", "resolved"] },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        updated_at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

MaintenanceRequestSchema.index({ lease_id: 1, status: 1 });

module.exports = mongoose.model("MaintenanceRequest", MaintenanceRequestSchema);

