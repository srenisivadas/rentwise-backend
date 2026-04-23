const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const requestLib = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { io: ioClient } = require("socket.io-client");
const mongoose = require("mongoose");

const app = require("../src/app");
const { setupSocket } = require("../src/ws/socket.io");

function writeTempFile(name, base64) {
  const filePath = path.join(os.tmpdir(), `rentwise-${Date.now()}-${name}`);
  fs.writeFileSync(filePath, base64, "base64");
  return filePath;
}

const PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/k1kAAAAASUVORK5CYII=";

const PDF_MIN_BASE64 =
  "JVBERi0xLjMKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyA+PiBlbmRvYmoKc3RhcnR4cmVmCjAgMAolJUVPRgo=";

function onceEvent(client, eventName, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      client.off(eventName, handler);
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, timeoutMs);

    function handler(payload) {
      clearTimeout(t);
      client.off(eventName, handler);
      resolve(payload);
    }

    client.on(eventName, handler);
  });
}

describe("RentWise MVP (auth + upload + websocket)", () => {
  let mongo;
  let httpServer;
  let port;
  let request;

  const JWT_SECRET = "test_jwt_secret";
  const CLIENT_ORIGIN = "http://localhost:5173";

  beforeAll(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.CLIENT_ORIGIN = CLIENT_ORIGIN;

    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri();
    await mongoose.connect(process.env.MONGODB_URI);

    httpServer = http.createServer(app);
    const io = setupSocket(httpServer, app);
    app.set("io", io);

    await new Promise((resolve) => {
      httpServer.listen(0, () => {
        port = httpServer.address().port;
        resolve();
      });
    });

    request = requestLib(httpServer);
  });

  afterAll(async () => {
    await new Promise((resolve) => httpServer.close(resolve));
    if (mongo) await mongo.stop();
    await mongoose.disconnect();
  });

  test("register/login/me works", async () => {
    const landlordRes = await request
      .post("/api/auth/register")
      .send({
        name: "Landlord One",
        email: "landlord@example.com",
        password: "password123",
        role: "landlord",
      });
    expect(landlordRes.status).toBe(201);
    expect(landlordRes.body.token).toBeTruthy();

    const tenantRes = await request
      .post("/api/auth/register")
      .send({
        name: "Tenant One",
        email: "tenant@example.com",
        password: "password123",
        role: "tenant",
      });
    expect(tenantRes.status).toBe(201);
    expect(tenantRes.body.token).toBeTruthy();

    const meRes = await request
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${tenantRes.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe("tenant");
  });

  test("maintenance upload triggers websocket event to the lease room", async () => {
    const landlordReg = await request
      .post("/api/auth/register")
      .send({
        name: "Landlord Two",
        email: "landlord2@example.com",
        password: "password123",
        role: "landlord",
      });
    const tenantReg = await request
      .post("/api/auth/register")
      .send({
        name: "Tenant Two",
        email: "tenant2@example.com",
        password: "password123",
        role: "tenant",
      });

    const landlordToken = landlordReg.body.token;
    const tenantToken = tenantReg.body.token;

    const propertyRes = await request
      .post("/api/properties")
      .set("Authorization", `Bearer ${landlordToken}`)
      .send({ address: "12 Test St" });
    expect(propertyRes.status).toBe(201);
    const propertyId = propertyRes.body.property._id;

    const leasePdfPath = writeTempFile("lease.pdf", PDF_MIN_BASE64);
    const start = new Date(Date.now() - 86400000);
    const end = new Date(Date.now() + 86400000 * 365);

    const leaseRes = await request
      .post("/api/leases")
      .set("Authorization", `Bearer ${landlordToken}`)
      .field("property_id", String(propertyId))
      .field("tenant_id", String(tenantReg.body.user._id))
      .field("start_date", start.toISOString())
      .field("end_date", end.toISOString())
      .field("rent_amount", "1200")
      .attach("leaseDocument", leasePdfPath, { contentType: "application/pdf" });
    expect(leaseRes.status).toBe(201);
    const leaseId = leaseRes.body.lease._id;

    const tenantSocket = ioClient(`http://localhost:${port}`, {
      transports: ["websocket"],
      auth: { token: tenantToken },
    });
    try {
      await new Promise((resolve, reject) => {
        tenantSocket.on("connect", resolve);
        tenantSocket.on("connect_error", reject);
      });

      tenantSocket.emit("lease:join", { leaseId });
      // socket room join is async; give it a brief moment before triggering the HTTP event.
      await new Promise((r) => setTimeout(r, 150));

      const imgPath = writeTempFile("issue.png", PNG_1X1_BASE64);
      const eventPromise = onceEvent(tenantSocket, "maintenance:statusUpdated", 10000);
      const maintRes = await request
        .post("/api/maintenance")
        .set("Authorization", `Bearer ${tenantToken}`)
        .field("lease_id", String(leaseId))
        .field("title", "Broken sink")
        .field("description", "The sink leaks every time we use it.")
        .field("urgency", "high")
        .attach("files", imgPath, { contentType: "image/png" });

      expect(maintRes.status).toBe(201);
      const requestId = maintRes.body.request._id.toString();

      const payload = await eventPromise;
      expect(payload.requestId).toBe(requestId);
      expect(payload.status).toBe("submitted");
    } finally {
      tenantSocket.disconnect();
    }
  });
});

