const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { RouterOSClient } = require("routeros-client");

const app = express();

loadEnvFile();

const PORT = Number(process.env.PORT || 3000);
const MIKROTIK_HOST = process.env.MIKROTIK_HOST || "192.168.25.1";
const MIKROTIK_USER = process.env.MIKROTIK_USER || "admin";
const MIKROTIK_PASSWORD = process.env.MIKROTIK_PASSWORD || "";
const MIKROTIK_PORT = Number(process.env.MIKROTIK_PORT || 8728);

app.use(cors());
app.use(express.json());
app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && "body" in error) {
    return res.status(400).json({
      message: "Format JSON request tidak valid.",
    });
  }

  return next(error);
});

function loadEnvFile() {
  const envPath = path.join(__dirname, "..", ".env");

  if (!fs.existsSync(envPath)) return;

  const rows = fs.readFileSync(envPath, "utf8").split(/\r?\n/);

  rows.forEach((row) => {
    const trimmed = row.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) return;

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (!process.env[key]) {
      process.env[key] = value.replace(/^["']|["']$/g, "");
    }
  });
}

function createRouterClient(credentials = {}) {
  return new RouterOSClient({
    host: MIKROTIK_HOST,
    user: credentials.user || MIKROTIK_USER,
    password:
      typeof credentials.password === "string"
        ? credentials.password
        : MIKROTIK_PASSWORD,
    port: MIKROTIK_PORT,
    timeout: 8,
  });
}

async function withRouter(action, credentials) {
  const api = createRouterClient(credentials);

  try {
    const client = await api.connect();
    return await action(client);
  } finally {
    if (api.isConnected()) {
      await api.close();
    }
  }
}

function toRateLimit(uploadSpeed, downloadSpeed) {
  return `${Number(uploadSpeed)}M/${Number(downloadSpeed)}M`;
}

function parseRateLimit(rateLimit = "") {
  const [upload, download] = rateLimit.split("/");

  return {
    uploadSpeed: Number.parseInt(upload, 10) || 0,
    downloadSpeed: Number.parseInt(download, 10) || 0,
  };
}

function validatePayload(payload) {
  const username = String(payload.username || "").trim();
  const password = String(payload.password || "").trim();
  const downloadSpeed = Number(payload.downloadSpeed);
  const uploadSpeed = Number(payload.uploadSpeed);

  if (!username || !password) {
    return { error: "Username dan password wajib diisi." };
  }

  if (!Number.isFinite(downloadSpeed) || downloadSpeed < 1) {
    return { error: "Kecepatan download minimal 1 Mbps." };
  }

  if (!Number.isFinite(uploadSpeed) || uploadSpeed < 1) {
    return { error: "Kecepatan upload minimal 1 Mbps." };
  }

  return {
    data: {
      username,
      password,
      downloadSpeed,
      uploadSpeed,
    },
  };
}

function mapHotspotUser(user, profileByName) {
  const profile = profileByName.get(user.profile) || {};
  const speeds = parseRateLimit(profile.rateLimit);

  return {
    id: user.id,
    username: user.name,
    password: user.password || "",
    downloadSpeed: speeds.downloadSpeed,
    uploadSpeed: speeds.uploadSpeed,
    profile: user.profile || "",
  };
}

async function findHotspotUserByName(client, username) {
  const users = await client.menu("/ip hotspot user").get();
  return users.find((user) => user.name === username) || null;
}

async function ensureSpeedProfile(client, uploadSpeed, downloadSpeed) {
  const profileMenu = client.menu("/ip hotspot user profile");
  const rateLimit = toRateLimit(uploadSpeed, downloadSpeed);
  const profileName = `limit-${uploadSpeed}M-upload-${downloadSpeed}M-download`;
  const existingProfile = await profileMenu.find({ name: profileName });

  if (existingProfile) {
    await profileMenu.update({ rateLimit }, existingProfile.id);
    return profileName;
  }

  await profileMenu.add({
    name: profileName,
    rateLimit,
  });

  return profileName;
}

app.get("/api/status", async (req, res) => {
  try {
    const identity = await withRouter((client) =>
      client.menu("/system identity").getOnly()
    );

    res.json({
      connected: true,
      host: MIKROTIK_HOST,
      identity: identity.name || identity.identity || "MikroTik",
    });
  } catch (error) {
    res.status(503).json({
      connected: false,
      host: MIKROTIK_HOST,
      message: "Backend belum bisa terhubung ke MikroTik.",
      detail: error.message,
    });
  }
});

app.post("/api/login", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");

  if (!username || !password) {
    return res.status(400).json({
      message: "Username dan password wajib diisi.",
    });
  }

  try {
    const identity = await withRouter(
      (client) => client.menu("/system identity").getOnly(),
      {
        user: username,
        password,
      }
    );

    res.json({
      success: true,
      host: MIKROTIK_HOST,
      identity: identity.name || identity.identity || "MikroTik",
    });
  } catch (error) {
    res.status(401).json({
      success: false,
      message: "Login gagal. Periksa username, password, atau izin API user.",
      detail: error.message,
    });
  }
});

app.get("/api/hotspot-users", async (req, res) => {
  try {
    const users = await withRouter(async (client) => {
      const [hotspotUsers, profiles] = await Promise.all([
        client.menu("/ip hotspot user").get(),
        client.menu("/ip hotspot user profile").get(),
      ]);

      const profileByName = new Map(
        profiles.map((profile) => [profile.name, profile])
      );

      return hotspotUsers.map((user) => mapHotspotUser(user, profileByName));
    });

    res.json(users);
  } catch (error) {
    res.status(500).json({
      message: "Gagal mengambil pengguna hotspot dari MikroTik.",
      detail: error.message,
    });
  }
});

app.post("/api/hotspot-users", async (req, res) => {
  const validation = validatePayload(req.body);
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const createdUser = await withRouter(async (client) => {
      const userMenu = client.menu("/ip hotspot user");
      const { username, password, downloadSpeed, uploadSpeed } = validation.data;
      const duplicateUser = await findHotspotUserByName(client, username);

      if (duplicateUser) {
        const error = new Error("Username sudah ada di MikroTik.");
        error.status = 409;
        throw error;
      }

      const profile = await ensureSpeedProfile(client, uploadSpeed, downloadSpeed);
      const created = await userMenu.add({
        name: username,
        password,
        profile,
      });
      const savedUser = await findHotspotUserByName(client, username);

      return {
        id: created.ret || (savedUser && savedUser.id),
        username,
        password,
        downloadSpeed,
        uploadSpeed,
        profile,
      };
    });

    res.status(201).json(createdUser);
  } catch (error) {
    res.status(error.status || 500).json({
      message: "Gagal menambahkan pengguna hotspot ke MikroTik.",
      detail: error.message,
    });
  }
});

app.put("/api/hotspot-users/:id", async (req, res) => {
  const validation = validatePayload(req.body);
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const updatedUser = await withRouter(async (client) => {
      const userMenu = client.menu("/ip hotspot user");
      const { username, password, downloadSpeed, uploadSpeed } = validation.data;
      const profile = await ensureSpeedProfile(client, uploadSpeed, downloadSpeed);

      await userMenu.update(
        {
          name: username,
          password,
          profile,
        },
        req.params.id
      );

      return {
        id: req.params.id,
        username,
        password,
        downloadSpeed,
        uploadSpeed,
        profile,
      };
    });

    res.json(updatedUser);
  } catch (error) {
    res.status(500).json({
      message: "Gagal mengedit pengguna hotspot di MikroTik.",
      detail: error.message,
    });
  }
});

app.delete("/api/hotspot-users/:id", async (req, res) => {
  try {
    await withRouter((client) =>
      client.menu("/ip hotspot user").remove(req.params.id)
    );

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({
      message: "Gagal menghapus pengguna hotspot dari MikroTik.",
      detail: error.message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`Backend berjalan di http://localhost:${PORT}`);
  console.log(`MikroTik target: ${MIKROTIK_HOST}:${MIKROTIK_PORT}`);
});
