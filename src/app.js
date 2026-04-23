const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const path = require("path");

const authRoutes = require("./routes/auth.routes");
const leasesRoutes = require("./routes/leases.routes");
const maintenanceRoutes = require("./routes/maintenance.routes");
const propertiesRoutes = require("./routes/properties.routes");
const paymentsRoutes = require("./routes/payments.routes");
const messagesRoutes = require("./routes/messages.routes");
const usersRoutes = require("./routes/users.routes");
// Other routes will be added as MVP grows.

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(morgan("dev"));

// MVP: serve locally uploaded files.
app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.use("/api/auth", authRoutes);
app.use("/api/leases", leasesRoutes);
app.use("/api/maintenance", maintenanceRoutes);
app.use("/api/properties", propertiesRoutes);
app.use("/api/payments", paymentsRoutes);
app.use("/api/messages", messagesRoutes);
app.use("/api/users", usersRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Not found" });
});

module.exports = app;

