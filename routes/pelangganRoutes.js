const express = require("express");
const router = express.Router();

const {
    getAllPelanggan,
    getPelangganById,
    createPelanggan,
    updatePelanggan,
    deletePelanggan
} = require("../controllers/pelangganController");
const authenticate = require("../middleware/authenticate");

// Semua endpoint pelanggan butuh Bearer token (seperti GET /api/reservations
// dan GET /api/auth/me), karena data pelanggan bersifat privat.

// GET - Semua pelanggan, opsional filter ?search=nama
router.get("/", authenticate, getAllPelanggan);

// GET - Pelanggan berdasarkan ID
router.get("/:id", authenticate, getPelangganById);

// POST - Tambah pelanggan
router.post("/", authenticate, createPelanggan);

// PUT - Edit pelanggan
router.put("/:id", authenticate, updatePelanggan);

// DELETE - Hapus pelanggan
router.delete("/:id", authenticate, deletePelanggan);

module.exports = router;
