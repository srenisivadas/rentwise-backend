const express = require("express");

const { auth } = require("../middleware/auth");
const { requireRole } = require("../middleware/roles");

const { uploadLeaseDocument } = require("../middleware/upload");

const Property = require("../models/Property");
const Lease = require("../models/Lease");
const User = require("../models/User");

const router = express.Router();

// Landlord creates leases (and uploads a PDF agreement).
router.post("/", auth, requireRole("landlord"), uploadLeaseDocument.single("leaseDocument"), async (req, res) => {
  try {
    const { property_id, tenant_id, start_date, end_date, rent_amount } = req.body || {};

    if (!property_id || !tenant_id || !start_date || !end_date || rent_amount === undefined) {
      return res.status(400).json({ message: "property_id, tenant_id, start_date, end_date, rent_amount are required." });
    }
    if (!req.file) {
      return res.status(400).json({ message: "leaseDocument PDF is required." });
    }

    const property = await Property.findById(property_id);
    if (!property) return res.status(404).json({ message: "Property not found." });
    if (String(property.landlord_id) !== String(req.user._id)) {
      return res.status(403).json({ message: "You do not own this property." });
    }

    const tenant = await User.findById(tenant_id).select("role");
    if (!tenant || tenant.role !== "tenant") {
      return res.status(400).json({ message: "tenant_id must refer to a tenant user." });
    }

    const lease = await Lease.create({
      property_id,
      tenant_id,
      start_date: new Date(start_date),
      end_date: new Date(end_date),
      rent_amount: Number(rent_amount),
      lease_document_url: `/uploads/${req.file.filename}`,
    });

    return res.status(201).json({ lease });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to create lease." });
  }
});

// Scoped reads: tenants see their leases; landlords see leases for their properties.
router.get("/", auth, async (req, res) => {
  try {
    const queryMine = req.query.mine === "true";

    if (req.user.role === "tenant") {
      const leases = await Lease.find({ tenant_id: req.user._id })
        .populate("property_id", "address landlord_id")
        .populate("tenant_id", "name email")
        .sort({ createdAt: -1 });
      return res.json({ leases });
    }

    // landlord
    const properties = await Property.find({ landlord_id: req.user._id }).select("_id");
    const propertyIds = properties.map((p) => p._id);
    const leases = await Lease.find({ property_id: { $in: propertyIds } })
      .populate("property_id", "address landlord_id")
      .populate("tenant_id", "name email")
      .sort({ createdAt: -1 });

    return res.json({ leases });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to load leases." });
  }
});

module.exports = router;

