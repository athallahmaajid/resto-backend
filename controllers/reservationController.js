const supabase = require("../config/supabase");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_ORANG = 20;

function validateReservation(body) {
    const { nama, tanggal, jam, jumlah_orang } = body || {};

    if (typeof nama !== "string" || nama.trim().length < 2 || nama.trim().length > 100) {
        return "Nama wajib diisi, 2 sampai 100 karakter";
    }

    if (typeof tanggal !== "string" || !DATE_RE.test(tanggal) || Number.isNaN(Date.parse(tanggal))) {
        return "Tanggal harus berformat YYYY-MM-DD";
    }

    if (typeof jam !== "string" || !TIME_RE.test(jam)) {
        return "Jam harus berformat HH:MM";
    }

    const orang = Number(jumlah_orang);
    if (!Number.isInteger(orang) || orang < 1 || orang > MAX_ORANG) {
        return `Jumlah orang harus angka 1 sampai ${MAX_ORANG}`;
    }

    return null;
}

// 1. POST - Membuat reservasi (publik)
const createReservation = async (req, res) => {
    try {
        const errorMessage = validateReservation(req.body);
        if (errorMessage) {
            return res.status(400).json({ message: errorMessage });
        }

        const { data, error } = await supabase
            .from("reservations")
            .insert([{
                nama: req.body.nama.trim(),
                tanggal: req.body.tanggal,
                jam: req.body.jam,
                jumlah_orang: Number(req.body.jumlah_orang)
            }])
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            message: "Reservasi berhasil dibuat",
            data: data
        });

    } catch (error) {
        res.status(500).json({
            message: "Gagal membuat reservasi",
            error: error.message
        });
    }
};

// 2. GET - Menampilkan semua reservasi, opsional filter ?tanggal=YYYY-MM-DD
const getAllReservations = async (req, res) => {
    try {
        const { tanggal } = req.query;

        if (tanggal && !DATE_RE.test(tanggal)) {
            return res.status(400).json({
                message: "Tanggal harus berformat YYYY-MM-DD"
            });
        }

        let query = supabase
            .from("reservations")
            .select("*")
            .order("tanggal", { ascending: true })
            .order("jam", { ascending: true });

        if (tanggal) {
            query = query.eq("tanggal", tanggal);
        }

        const { data, error } = await query;

        if (error) throw error;

        res.status(200).json({
            message: "Berhasil mengambil reservasi",
            data: data
        });

    } catch (error) {
        res.status(500).json({
            message: "Gagal mengambil data reservasi",
            error: error.message
        });
    }
};

module.exports = {
    createReservation,
    getAllReservations
};
