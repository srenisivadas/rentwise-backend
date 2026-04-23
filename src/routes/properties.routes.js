const express = require("express");

const { auth } = require("../middleware/auth");
const { requireRole } = require("../middleware/roles");

const Property = require("../models/Property");
const Lease = require("../models/Lease");

const router = express.Router();

router.post("/", auth, requireRole("landlord"), async (req, res) => {
  try {
    const { address } = req.body || {};
    if (!address) return res.status(400).json({ message: "address is required." });

    const property = await Property.create({
      address: String(address).trim(),
      landlord_id: req.user._id,
    });

    return res.status(201).json({ property });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to create property." });
  }
});

router.get("/", auth, async (req, res) => {
  try {
    if (req.user.role === "landlord") {
      const properties = await Property.find({ landlord_id: req.user._id }).sort({ createdAt: -1 });
      return res.json({ properties });
    }

    // Tenant: derive from their leases.
    const leases = await Lease.find({ tenant_id: req.user._id }).populate("property_id", "address landlord_id");
    const byId = new Map();
    for (const l of leases) {
      const p = l.property_id;
      if (!p) continue;
      byId.set(String(p._id), p);
    }
    return res.json({ properties: Array.from(byId.values()) });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to load properties." });
  }
});

module.exports = router;

