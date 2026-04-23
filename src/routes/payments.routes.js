const express = require("express");

const { auth } = require("../middleware/auth");
const { requireRole } = require("../middleware/roles");

const Lease = require("../models/Lease");
const Property = require("../models/Property");
const Payment = require("../models/Payment");

const router = express.Router();

router.post("/", auth, requireRole("tenant"), async (req, res) => {
  try {
    const { lease_id, amount } = req.body || {};
    if (!lease_id || amount === undefined) {
      return res.status(400).json({ message: "lease_id and amount are required." });
    }

    const lease = await Lease.findById(lease_id).populate("property_id", "landlord_id");
    if (!lease) return res.status(404).json({ message: "Lease not found." });
    if (String(lease.tenant_id) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden." });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: "amount must be a positive number." });
    }

    // MVP: mock payment always succeeds. (We can later add a "failed" toggle.)
    const payment = await Payment.create({
      lease_id,
      amount: numericAmount,
      payment_date: new Date(),
      status: "successful",
    });

    return res.status(201).json({ payment });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to create payment." });
  }
});

router.get("/", auth, async (req, res) => {
  try {
    const leaseId = req.query.lease_id;
    let leaseIds = null;

    if (req.user.role === "tenant") {
      leaseIds = await Lease.find({ tenant_id: req.user._id }).select("_id");
      leaseIds = leaseIds.map((l) => l._id);
    } else {
      const properties = await Property.find({ landlord_id: req.user._id }).select("_id");
      const propertyIds = properties.map((p) => p._id);
      leaseIds = await Lease.find({ property_id: { $in: propertyIds } }).select("_id");
      leaseIds = leaseIds.map((l) => l._id);
    }

    const filter = leaseId ? { lease_id: leaseId } : { lease_id: { $in: leaseIds } };
    const payments = await Payment.find(filter).sort({ payment_date: -1 });
    return res.json({ payments });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to load payments." });
  }
});

module.exports = router;

