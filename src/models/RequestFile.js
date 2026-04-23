const mongoose = require("mongoose");

const RequestFileSchema = new mongoose.Schema(
  {
    request_id: { type: mongoose.Schema.Types.ObjectId, ref: "MaintenanceRequest", required: true },
    file_url: { type: String, required: true },
    mime_type: { type: String },
    original_name: { type: String },
  },
  { timestamps: true }
);

RequestFileSchema.index({ request_id: 1 });

module.exports = mongoose.model("RequestFile", RequestFileSchema);

