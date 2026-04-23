const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

const Lease = require("../models/Lease");
const Message = require("../models/Message");

function setupSocket(httpServer, app) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
      methods: ["GET", "POST", "PATCH"],
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const headerAuth = socket.handshake.headers?.authorization || "";
      const authToken =
        socket.handshake.auth?.token ||
        (headerAuth.startsWith("Bearer ") ? headerAuth.slice(7) : null);

      if (!authToken) {
        return next(new Error("Unauthorized"));
      }

      const decoded = jwt.verify(authToken, process.env.JWT_SECRET);
      socket.user = { _id: decoded.sub, role: decoded.role };
      return next();
    } catch (e) {
      return next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    // eslint-disable-next-line no-console
    console.log("Socket connected:", socket.id, "user:", socket.user?._id);

    socket.on("lease:join", async ({ leaseId } = {}) => {
      try {
        if (!leaseId) return;

        const lease = await Lease.findById(leaseId).populate("property_id", "landlord_id");
        if (!lease) return;

        const isTenant = String(lease.tenant_id) === String(socket.user._id);
        const isLandlord = String(lease.property_id.landlord_id) === String(socket.user._id);
        if (!isTenant && !isLandlord) return;

        const room = `lease:${leaseId}`;
        socket.join(room);
      } catch {
        // ignore for MVP
      }
    });

    socket.on("message:send", async ({ leaseId, content } = {}) => {
      try {
        if (!leaseId || !content) return;

        const lease = await Lease.findById(leaseId).populate("property_id", "landlord_id");
        if (!lease) return;

        const isTenant = String(lease.tenant_id) === String(socket.user._id);
        const isLandlord = String(lease.property_id.landlord_id) === String(socket.user._id);
        if (!isTenant && !isLandlord) return;

        const sender_id = socket.user._id;
        const receiver_id = isTenant ? lease.property_id.landlord_id : lease.tenant_id;

        const message = await Message.create({
          sender_id,
          receiver_id,
          lease_id: leaseId,
          content: String(content).trim(),
          timestamp: new Date(),
        });

        const room = `lease:${leaseId}`;
        const msgObj = message.toObject();
        const messagePayload = {
          ...msgObj,
          _id: msgObj._id.toString(),
          sender_id: msgObj.sender_id.toString(),
          receiver_id: msgObj.receiver_id.toString(),
          lease_id: msgObj.lease_id.toString(),
        };
        io.to(room).emit("message:new", {
          messageId: msgObj._id.toString(),
          leaseId: String(leaseId),
          senderId: String(sender_id),
          content: message.content,
          timestamp: msgObj.timestamp,
          message: messagePayload,
        });
      } catch {
        // ignore for MVP
      }
    });
  });

  return io;
}

module.exports = { setupSocket };

