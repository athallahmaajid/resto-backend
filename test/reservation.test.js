const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");

process.env.JWT_SECRET = "test-secret-with-more-than-32-characters";
process.env.API_CLIENT_ID = "test-client";
process.env.API_CLIENT_SECRET = "test-client-secret";
process.env.SUPABASE_URL = "http://localhost:54321";
process.env.SUPABASE_SECRET_KEY = "test-key";

const app = require("../index");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("POST /api/reservations menolak data tidak valid", async () => {
  const invalidBodies = [
    {},
    { nama: "B", tanggal: "2026-12-05", jam: "19:30", jumlah_orang: 4 },
    { nama: "Budi", tanggal: "05-12-2026", jam: "19:30", jumlah_orang: 4 },
    { nama: "Budi", tanggal: "2026-13-45", jam: "19:30", jumlah_orang: 4 },
    { nama: "Budi", tanggal: "2026-12-05", jam: "7 malam", jumlah_orang: 4 },
    { nama: "Budi", tanggal: "2026-12-05", jam: "19:30", jumlah_orang: 21 },
    { nama: "Budi", tanggal: "2026-12-05", jam: "19:30", jumlah_orang: 0 }
  ];

  for (const body of invalidBodies) {
    const response = await fetch(`${baseUrl}/api/reservations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    assert.equal(response.status, 400, JSON.stringify(body));
  }
});

test("POST /api/reservations publik, GET /api/reservations butuh token", async () => {
  const response = await fetch(`${baseUrl}/api/reservations`);
  assert.equal(response.status, 401);
});

test("POST valid menyimpan ke tabel reservations dan GET mengembalikan datanya", async () => {
  const supabase = require("../config/supabase");
  const stored = [];
  const tables = [];

  supabase.from = (table) => {
    tables.push(table);
    const chain = {
      insert(payload) {
        stored.push(...payload);
        return chain;
      },
      select() { return chain; },
      order() { return chain; },
      eq() { return chain; },
      single: async () => ({ data: stored[0], error: null }),
      then(resolve) { resolve({ data: stored, error: null }); }
    };
    return chain;
  };

  try {
    const tokenResponse = await fetch(`${baseUrl}/api/auth/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clientId: process.env.API_CLIENT_ID,
        clientSecret: process.env.API_CLIENT_SECRET
      })
    });
    const { accessToken } = await tokenResponse.json();

    const created = await fetch(`${baseUrl}/api/reservations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nama: "  Budi  ",
        tanggal: "2026-12-05",
        jam: "19:30",
        jumlah_orang: "4"
      })
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.data.jumlah_orang, 4);
    assert.deepEqual(stored[0], {
      nama: "Budi",
      tanggal: "2026-12-05",
      jam: "19:30",
      jumlah_orang: 4
    });

    const listed = await fetch(
      `${baseUrl}/api/reservations?tanggal=2026-12-05`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    assert.equal(listed.status, 200);
    assert.equal((await listed.json()).data.length, 1);
  } finally {
    delete supabase.from;
  }

  assert.deepEqual(tables, ["reservations", "reservations"]);
});
