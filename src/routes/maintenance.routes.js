const express = require("express");

const { auth } = require("../middleware/auth");
const { requireRole } = require("../middleware/roles");
const { uploadMaintenanceFiles } = require("../middleware/upload");

const Lease = require("../models/Lease");
const Property = require("../models/Property");
const MaintenanceRequest = require("../models/MaintenanceRequest");
const RequestFile = require("../models/RequestFile");

const router = express.Router();

router.post(
  "/",
  auth,
  requireRole("tenant"),
  uploadMaintenanceFiles.array("files", 10),
  async (req, res) => {
    try {
      const { lease_id, title, description, urgency } = req.body || {};

      if (!lease_id || !title || !description || !urgency) {
        return res.status(400).json({
          message: "lease_id, title, description, urgency are required.",
        });
      }
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ message: "At least one file is required." });
      }

      const lease = await Lease.findById(lease_id).populate("property_id", "landlord_id");
      if (!lease) return res.status(404).json({ message: "Lease not found." });
      if (String(lease.tenant_id) !== String(req.user._id)) {
        return res.status(403).json({ message: "You cannot file a request for this lease." });
      }

      const request = await MaintenanceRequest.create({
        lease_id,
        title,
        description,
        urgency,
        status: "submitted",
        status_history: [{ status: "submitted", updatedBy: req.user._id }],
      });

      const fileDocs = req.files.map((f) => ({
        request_id: request._id,
        file_url: `/uploads/${f.filename}`,
        mime_type: f.mimetype,
        original_name: f.originalname,
      }));
      await RequestFile.insertMany(fileDocs);

      const io = req.app.get("io");
      const room = `lease:${lease_id}`;
      if (io) {
        io.to(room).emit("maintenance:statusUpdated", {
          requestId: request._id.toString(),
          leaseId: lease_id.toString(),
          status: request.status,
          updatedBy: req.user._id.toString(),
        });
      }

      return res.status(201).json({ request });
    } catch (e) {
      return res.status(500).json({ message: e.message || "Failed to create maintenance request." });
    }
  }
);

// Scoped reads: tenants see their requests; landlords see requests for their properties.
router.get("/", auth, async (req, res) => {
  try {
    let filter = {};

    if (req.user.role === "tenant") {
      filter = { "lease_id.tenant_id": req.user._id };
    } else {
      // landlord: find their property ids first
      const properties = await Property.find({ landlord_id: req.user._id }).select("_id");
      const propertyIds = properties.map((p) => p._id);

      const leases = await Lease.find({ property_id: { $in: propertyIds } }).select("_id");
      const leaseIds = leases.map((l) => l._id);
      filter = { lease_id: { $in: leaseIds } };
    }

    // Note: for tenant filter we used an incorrect shape above; fix with direct query.
    if (req.user.role === "tenant") {
      const leases = await Lease.find({ tenant_id: req.user._id }).select("_id");
      const leaseIds = leases.map((l) => l._id);
      filter = { lease_id: { $in: leaseIds } };
    }

    const requests = await MaintenanceRequest.find(filter)
      .sort({ createdAt: -1 })
      .populate("lease_id", "tenant_id property_id");

    // Attach files for the MVP list view.
    const requestIds = requests.map((r) => r._id);
    const files = await RequestFile.find({ request_id: { $in: requestIds } }).select("request_id file_url mime_type original_name");

    const filesByRequest = new Map();
    for (const f of files) {
      const arr = filesByRequest.get(String(f.request_id)) || [];
      arr.push(f);
      filesByRequest.set(String(f.request_id), arr);
    }

    const shaped = requests.map((r) => ({
      ...r.toObject(),
      files: filesByRequest.get(String(r._id)) || [],
    }));

    return res.json({ requests: shaped });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to load requests." });
  }
});

router.get("/:id", auth, async (req, res) => {
  try {
    const request = await MaintenanceRequest.findById(req.params.id).populate({
      path: "lease_id",
      populate: [{ path: "property_id" }],
    });
    if (!request) return res.status(404).json({ message: "Request not found." });

    // Validate participant access via lease participation.
    const lease = await Lease.findById(request.lease_id._id).populate("property_id", "landlord_id");
    if (!lease) return res.status(404).json({ message: "Lease not found." });

    const isTenant = String(lease.tenant_id) === String(req.user._id);
    const isLandlord = String(lease.property_id.landlord_id) === String(req.user._id);
    if (!isTenant && !isLandlord) return res.status(403).json({ message: "Forbidden." });

    const files = await RequestFile.find({ request_id: request._id }).select("file_url mime_type original_name");

    return res.json({
      request: {
        ...request.toObject(),
        files,
      },
    });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to load request." });
  }
});

// Status updates will be wired to Socket.IO later (this endpoint updates the timeline immediately).
router.patch("/:id/status", auth, requireRole("landlord"), async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!["submitted", "in-progress", "resolved"].includes(status)) {
      return res.status(400).json({ message: "Invalid status." });
    }

    const request = await MaintenanceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: "Request not found." });

    const lease = await Lease.findById(request.lease_id).populate("property_id", "landlord_id");
    if (!lease) return res.status(404).json({ message: "Lease not found." });
    if (String(lease.property_id.landlord_id) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden." });
    }

    request.status = status;
    request.status_history.push({ status, updatedBy: req.user._id });
    await request.save();

    const io = req.app.get("io");
    const room = `lease:${request.lease_id}`;
    if (io) {
      io.to(room).emit("maintenance:statusUpdated", {
        requestId: request._id.toString(),
        leaseId: request.lease_id.toString(),
        status: request.status,
        updatedBy: req.user._id.toString(),
      });
    }

    const updatedFiles = await RequestFile.find({ request_id: request._id }).select("file_url mime_type original_name");

    return res.json({
      request: {
        ...request.toObject(),
        files: updatedFiles,
      },
    });
  } catch (e) {
    return res.status(500).json({ message: e.message || "Failed to update status." });
  }
});

module.exports = router;

