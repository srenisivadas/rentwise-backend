const mongoose = require("mongoose");

const MessageSchema = new mongoose.Schema(
  {
    sender_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    receiver_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    lease_id: { type: mongoose.Schema.Types.ObjectId, ref: "Lease", required: true },
    content: { type: String, required: true, trim: true },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

MessageSchema.index({ lease_id: 1, timestamp: 1 });

module.exports = mongoose.model("Message", MessageSchema);

