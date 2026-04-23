const express = require("express");

const { auth } = require("../middleware/auth");

const Lease = require("../models/Lease");
const Property = require("../models/Property");
const Message = require("../models/Message");

const router = express.Router();

router.get("/", auth, async (req, res) => {
  try {
    const lease_id = req.query.lease_id;
    if (!lease_id) return res.status(400).json({ message: "lease_id is required." });

    const lease = await Lease.findById(lease_id).populate("property_id", "landlord_id");
    if (!lease) return res.status(404).json({ message: "Lease not found." });

    const isTenant = String(lease.tenant_id) === String(req.user._id);
    const isLandlord = String(lease.property_id.landlord_id) === String(req.user._id);
    if (!isTenant && !isLandlord) return res.status(403).json({ message: "Forbidden." });

    const messages = await Message.find({ lease_id }).sort({ timestamp: 1 });
    return res.json({ messages });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to load messages." });
  }
});

module.exports = router;

