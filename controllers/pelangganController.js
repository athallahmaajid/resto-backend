const crypto = require("node:crypto");
const supabase = require("../config/supabase");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Boleh berisi angka, spasi, +, -, dan tanda kurung. Contoh: 081234567890, +62 812-3456-7890
const TELEPON_RE = /^\+?[0-9\s\-()]+$/;
// Kolom di tabel pelanggan memakai nama `no_hp` dan `tipe_member`.
const TIPE_MEMBER_VALID = ["Reguler", "Gold"];

function canonicalTipeMember(value) {
    if (value === undefined || value === null || value === "") return "Reguler";
    if (typeof value !== "string") return null;
    const found = TIPE_MEMBER_VALID.find(
        (item) => item.toLowerCase() === value.trim().toLowerCase()
    );
    return found || null;
}

function validatePelanggan(body) {
    const { nama, email, no_hp, tipe_member } = body || {};

    if (typeof nama !== "string" || nama.trim().length < 2 || nama.trim().length > 100) {
        return "Nama wajib diisi, 2 sampai 100 karakter";
    }

    if (typeof email !== "string" || !EMAIL_RE.test(email.trim()) || email.trim().length > 254) {
        return "Email wajib diisi dan harus berformat valid";
    }

    const teleponValue = typeof no_hp === "string" ? no_hp.trim() : "";
    const jumlahDigit = teleponValue.replace(/\D/g, "").length;
    if (
        typeof no_hp !== "string" ||
        !TELEPON_RE.test(teleponValue) ||
        jumlahDigit < 9 ||
        jumlahDigit > 15
    ) {
        return "No HP wajib diisi, 9 sampai 15 digit (boleh diawali +)";
    }

    if (canonicalTipeMember(tipe_member) === null) {
        return "Tipe member harus Reguler atau Gold";
    }

    return null;
}

function normalizePelanggan(body) {
    return {
        nama: body.nama.trim(),
        email: body.email.trim().toLowerCase(),
        no_hp: body.no_hp.trim(),
        tipe_member: canonicalTipeMember(body.tipe_member)
    };
}

function handleError(res, error, fallbackMessage) {
    // 23505 = unique_violation di PostgreSQL (email pelanggan sudah terdaftar)
    if (error && error.code === "23505") {
        return res.status(409).json({
            message: "Email pelanggan sudah terdaftar"
        });
    }
    return res.status(500).json({
        message: fallbackMessage,
        error: error.message
    });
}

// 1. GET - Menampilkan semua pelanggan, opsional filter ?search=nama
const getAllPelanggan = async (req, res) => {
    try {
        const { search } = req.query;

        let query = supabase
            .from("pelanggan")
            .select("*")
            .order("created_at", { ascending: false });

        if (search) {
            query = query.ilike("nama", `%${search}%`);
        }

        const { data, error } = await query;

        if (error) throw error;

        res.status(200).json({
            message: "Berhasil mengambil semua pelanggan",
            data: data
        });

    } catch (error) {
        handleError(res, error, "Gagal mengambil data pelanggan");
    }
};

// 2. GET - Menampilkan pelanggan berdasarkan ID
const getPelangganById = async (req, res) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from("pelanggan")
            .select("*")
            .eq("id", id)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                message: "Pelanggan tidak ditemukan"
            });
        }

        res.status(200).json({
            message: "Berhasil mengambil detail pelanggan",
            data: data
        });

    } catch (error) {
        handleError(res, error, "Gagal mengambil detail pelanggan");
    }
};

// Tabel pelanggan tidak memiliki constraint unik di kolom email, jadi
// keunikan email dicek di sini sebelum insert/update (mengembalikan 409).
async function findPelangganByEmail(email) {
    const { data, error } = await supabase
        .from("pelanggan")
        .select("id")
        .eq("email", email)
        .maybeSingle();

    if (error) throw error;
    return data;
}

// 3. POST - Menambahkan pelanggan baru
const createPelanggan = async (req, res) => {
    try {
        const errorMessage = validatePelanggan(req.body);
        if (errorMessage) {
            return res.status(400).json({ message: errorMessage });
        }

        const payload = normalizePelanggan(req.body);
        const existing = await findPelangganByEmail(payload.email);
        if (existing) {
            return res.status(409).json({
                message: "Email pelanggan sudah terdaftar"
            });
        }

        const { data, error } = await supabase
            .from("pelanggan")
            .insert([{
                // Kolom id dan created_at tidak memiliki default di database,
                // jadi keduanya digenerate di sini agar insert tidak gagal.
                id: crypto.randomUUID(),
                created_at: new Date().toISOString(),
                ...payload
            }])
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            message: "Pelanggan berhasil ditambahkan",
            data: data
        });

    } catch (error) {
        handleError(res, error, "Gagal menambahkan pelanggan");
    }
};

// 4. PUT - Mengedit pelanggan
const updatePelanggan = async (req, res) => {
    try {
        const { id } = req.params;

        const errorMessage = validatePelanggan(req.body);
        if (errorMessage) {
            return res.status(400).json({ message: errorMessage });
        }

        const payload = normalizePelanggan(req.body);
        const existing = await findPelangganByEmail(payload.email);
        if (existing && existing.id !== id) {
            return res.status(409).json({
                message: "Email pelanggan sudah terdaftar"
            });
        }

        const { data, error } = await supabase
            .from("pelanggan")
            .update(payload)
            .eq("id", id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                message: "Pelanggan tidak ditemukan"
            });
        }

        res.status(200).json({
            message: "Pelanggan berhasil diperbarui",
            data: data
        });

    } catch (error) {
        handleError(res, error, "Gagal memperbarui pelanggan");
    }
};

// 5. DELETE - Menghapus pelanggan
const deletePelanggan = async (req, res) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from("pelanggan")
            .delete()
            .eq("id", id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                message: "Pelanggan tidak ditemukan"
            });
        }

        res.status(200).json({
            message: "Pelanggan berhasil dihapus",
            data: data
        });

    } catch (error) {
        handleError(res, error, "Gagal menghapus pelanggan");
    }
};

module.exports = {
    getAllPelanggan,
    getPelangganById,
    createPelanggan,
    updatePelanggan,
    deletePelanggan
};
