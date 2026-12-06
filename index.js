
const express = require("express");
const cors = require("cors");
const supabase = require("./config/supabase");
const menuRoutes = require("./routes/menuRoutes");
require("dotenv").config();
const authRoutes = require("./routes/authRoutes");
const reservationRoutes = require("./routes/reservationRoutes");
const pelangganRoutes = require("./routes/pelangganRoutes");
const authenticate = require("./middleware/authenticate");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(
  cors({
    exposedHeaders: ["X-Access-Token", "X-Token-Refreshed"]
  })
);
app.use(express.json());

// Endpoint utama
app.get("/", (req, res) => {
  res.json({
    message: "Taste of Nusantara backend berjalan"
  });
});

// Route Auth
app.use("/api/auth", authRoutes);

// Route reservasi: POST publik, GET diamankan di dalam router
app.use("/api/reservations", reservationRoutes);

// Route pelanggan: semua endpoint diamankan di dalam router (Bearer token)
app.use("/api/pelanggan", pelangganRoutes);

// Semua endpoint API selain route autentikasi, reservasi, dan pelanggan wajib Bearer token
app.use("/api", authenticate);
app.use("/menu", menuRoutes);

// Mengecek koneksi Supabase (perlu token)
app.get("/test-db", authenticate, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("menu")
      .select("id")
      .limit(1);

    if (error) {
      throw error;
    }

    res.status(200).json({
      message: "Supabase berhasil terhubung!",
      data: data
    });
  } catch (error) {
    res.status(500).json({
      message: "Koneksi Supabase gagal",
      error: error.message
    });
  }
});

// Endpoint tidak ditemukan (404)
app.use((req, res) => {
  res.status(404).json({
    message: "Endpoint tidak ditemukan"
  });
});

// Menjalankan server secara lokal
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
  });
}

// Export untuk Vercel
module.exports = app;
