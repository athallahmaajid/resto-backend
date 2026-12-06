# Resto Backend Authentication

API menggunakan Bearer access token bertanda tangan HMAC-SHA256. Access token berlaku 15 menit dan refresh token berlaku 7 hari. Jika access token kedaluwarsa, middleware akan menerbitkan access token baru secara otomatis saat request menyertakan refresh token yang masih valid.

## Konfigurasi

Tambahkan variabel dari `.env.example` ke file `.env` dan ganti semua nilai contoh dengan kredensial rahasia yang kuat. `JWT_SECRET` minimal 32 karakter. Kredensial client dipakai untuk meminta token; jangan kirim atau commit file `.env`.

## Meminta token

`POST /api/auth/token`

```json
{
  "clientId": "resto-api-client",
  "clientSecret": "client-secret-anda"
}
```

Response berisi `accessToken`, `refreshToken`, `expiresIn` (detik), dan `tokenType`.

## Memanggil API terlindungi

Kirim header berikut untuk request API:

```text
Authorization: Bearer <accessToken>
X-Refresh-Token: <refreshToken>
```

Endpoint contoh `GET /api/auth/me` akan mengembalikan identitas dari token. Jika access token kedaluwarsa tetapi refresh token valid, request tetap diproses dan response menyertakan access token baru pada header `X-Access-Token` serta `X-Token-Refreshed: true`. Simpan token baru dari header tersebut dan gunakan untuk request selanjutnya.

Pembaruan juga dapat dilakukan secara eksplisit melalui `POST /api/auth/refresh` dengan body:

```json
{
  "refreshToken": "<refreshToken>"
}
```

## Reservasi

Buat tabel `reservations` di Supabase:

```sql
create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (char_length(nama) between 2 and 100),
  tanggal date not null,
  jam time not null,
  jumlah_orang integer not null check (jumlah_orang between 1 and 20),
  created_at timestamptz not null default now()
);
```

`POST /api/reservations` bersifat publik (form di halaman depan), body:

```json
{ "nama": "Budi", "tanggal": "2026-12-05", "jam": "19:30", "jumlah_orang": 4 }
```

`GET /api/reservations` butuh Bearer token dan menerima filter opsional `?tanggal=YYYY-MM-DD`.

## Pelanggan

Semua endpoint pelanggan butuh Bearer token (seperti `GET /api/auth/me`). Tabel `pelanggan` di Supabase:

```sql
create table if not exists public.pelanggan (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (char_length(nama) between 2 and 100),
  no_hp text not null,
  email text not null unique,
  tipe_member text not null default 'Reguler'
    check (tipe_member in ('Reguler', 'Gold')),
  created_at timestamptz not null default now()
);
```

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/api/pelanggan` | Semua pelanggan, filter opsional `?search=nama` |
| `GET` | `/api/pelanggan/:id` | Detail pelanggan |
| `POST` | `/api/pelanggan` | Tambah pelanggan, body `{ "nama": "...", "email": "...", "no_hp": "...", "tipe_member": "Reguler" }` (`tipe_member` opsional, default `Reguler`) |
| `PUT` | `/api/pelanggan/:id` | Edit pelanggan (body sama seperti POST) |
| `DELETE` | `/api/pelanggan/:id` | Hapus pelanggan |

Response memakai format `{ "message": "...", "data": ... }` seperti menu. Email harus valid dan unik (duplikat ditolak dengan `409`), no HP 9–15 digit (boleh diawali `+`), dan tipe member hanya `Reguler` atau `Gold`.
