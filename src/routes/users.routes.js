const express = require("express");

const { auth } = require("../middleware/auth");
const { requireRole } = require("../middleware/roles");
const User = require("../models/User");

const router = express.Router();

// Landlord helper endpoint: list all tenant users for lease assignment.
router.get("/tenants", auth, requireRole("landlord"), async (req, res) => {
  try {
    const tenants = await User.find({ role: "tenant" })
      .select("_id name email")
      .sort({ createdAt: -1 });
    return res.json({ tenants });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to load tenants." });
  }
});

module.exports = router;

