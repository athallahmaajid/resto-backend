const express = require("express");
const router = express.Router();

const {
    createReservation,
    getAllReservations
} = require("../controllers/reservationController");
const authenticate = require("../middleware/authenticate");

// POST - Publik, dipakai form reservasi di halaman depan
router.post("/", createReservation);

// GET - Daftar reservasi, hanya untuk admin (Bearer token)
router.get("/", authenticate, getAllReservations);

module.exports = router;
