const http = require("http");
const mongoose = require("mongoose");
require("dotenv").config();

const app = require("./app");
const { setupSocket } = require("./ws/socket.io");

const PORT = process.env.PORT || 4000;
const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("Missing MONGODB_URI in environment.");
}

async function start() {
  await mongoose.connect(MONGODB_URI);

  const server = http.createServer(app);
  const io = setupSocket(server, app);
  app.set("io", io);

  server.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`RentWise API listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start server:", err);
  process.exit(1);
});

