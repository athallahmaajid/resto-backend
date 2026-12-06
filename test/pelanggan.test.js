const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");

process.env.JWT_SECRET = "test-secret-with-more-than-32-characters";
process.env.API_CLIENT_ID = "test-client";
process.env.API_CLIENT_SECRET = "test-client-secret";
process.env.SUPABASE_URL = "http://localhost:54321";
process.env.SUPABASE_SECRET_KEY = "test-key";

const app = require("../index");
const supabase = require("../config/supabase");

let server;
let baseUrl;
let accessToken;
let rows;
const tables = [];

function installSupabaseMock() {
  rows = [];
  tables.length = 0;

  supabase.from = (table) => {
    tables.push(table);
    let operation = null;
    let payload = null;
    const filters = {};

    const chain = {
      select() { return chain; },
      order() { return chain; },
      ilike(column, value) { filters[column] = value; return chain; },
      eq(column, value) { filters[column] = value; return chain; },
      insert(data) { operation = "insert"; payload = data; return chain; },
      update(data) { operation = "update"; payload = data; return chain; },
      delete() { operation = "delete"; return chain; },
      async single() {
        if (operation === "insert") {
          const row = payload[0];
          if (rows.some((r) => r.email === row.email)) {
            return { data: null, error: { code: "23505", message: "duplicate key" } };
          }
          rows.push(row);
          return { data: row, error: null };
        }
        return { data: rows[0] || null, error: null };
      },
      async maybeSingle() {
        const found = rows.find((r) => r.id === filters.id);
        if (!found) return { data: null, error: null };
        if (operation === "update") Object.assign(found, payload);
        if (operation === "delete") rows = rows.filter((r) => r.id !== filters.id);
        return { data: found, error: null };
      },
      then(resolve) {
        let result = [...rows];
        if (filters.nama) {
          const keyword = filters.nama.replace(/%/g, "").toLowerCase();
          result = result.filter((r) => r.nama.toLowerCase().includes(keyword));
        }
        resolve({ data: result, error: null });
      }
    };
    return chain;
  };
}

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://localhost:${server.address().port}`;

  const tokenResponse = await fetch(`${baseUrl}/api/auth/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clientId: process.env.API_CLIENT_ID,
      clientSecret: process.env.API_CLIENT_SECRET
    })
  });
  assert.equal(tokenResponse.status, 200);
  ({ accessToken } = await tokenResponse.json());
});

after(async () => {
  delete supabase.from;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

function authHeaders(extra = {}) {
  return {
    authorization: `Bearer ${accessToken}`,
    "content-type": "application/json",
    ...extra
  };
}

test("Semua endpoint pelanggan menolak request tanpa token", async () => {
  const cases = [
    ["GET", "/api/pelanggan"],
    ["GET", "/api/pelanggan/abc"],
    ["POST", "/api/pelanggan"],
    ["PUT", "/api/pelanggan/abc"],
    ["DELETE", "/api/pelanggan/abc"]
  ];
  for (const [method, path] of cases) {
    const response = await fetch(`${baseUrl}${path}`, { method });
    assert.equal(response.status, 401, `${method} ${path}`);
  }
});

test("POST /api/pelanggan menolak data tidak valid", async () => {
  installSupabaseMock();
  try {
    const invalidBodies = [
      {},
      { nama: "B", email: "budi@mail.com", no_hp: "081234567890" },
      { nama: "Budi", email: "bukan-email", no_hp: "081234567890" },
      { nama: "Budi", email: "budi@mail.com", no_hp: "123" },
      { nama: "Budi", email: "budi@mail.com", no_hp: "0812abc67890" },
      { nama: "Budi", email: "budi@mail.com", no_hp: "081234567890", tipe_member: "Platinum" }
    ];

    for (const body of invalidBodies) {
      const response = await fetch(`${baseUrl}/api/pelanggan`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(body)
      });
      assert.equal(response.status, 400, JSON.stringify(body));
    }
    assert.equal(rows.length, 0);
  } finally {
    delete supabase.from;
  }
});

test("CRUD pelanggan: buat, tampilkan, cari, ubah, hapus", async () => {
  installSupabaseMock();
  try {
    // CREATE - email dinormalisasi ke huruf kecil, nama/no_hp di-trim
    const created = await fetch(`${baseUrl}/api/pelanggan`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        nama: "  Budi Santoso  ",
        email: "Budi@Mail.com",
        no_hp: " 081234567890 ",
        tipe_member: "Gold"
      })
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.data.email, "budi@mail.com");
    assert.equal(createdBody.data.nama, "Budi Santoso");
    assert.equal(createdBody.data.tipe_member, "Gold");
    assert.ok(createdBody.data.id);
    const id = createdBody.data.id;

    // CREATE duplikat email -> 409
    const duplicated = await fetch(`${baseUrl}/api/pelanggan`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        nama: "Budi Lain",
        email: "budi@mail.com",
        no_hp: "081298765432"
      })
    });
    assert.equal(duplicated.status, 409);
    assert.equal(rows.length, 1);

    // GET semua + search
    const listed = await fetch(`${baseUrl}/api/pelanggan?search=budi`, {
      headers: authHeaders()
    });
    assert.equal(listed.status, 200);
    assert.equal((await listed.json()).data.length, 1);

    const notFoundBySearch = await fetch(`${baseUrl}/api/pelanggan?search=tidakada`, {
      headers: authHeaders()
    });
    assert.equal((await notFoundBySearch.json()).data.length, 0);

    // GET by id
    const detail = await fetch(`${baseUrl}/api/pelanggan/${id}`, {
      headers: authHeaders()
    });
    assert.equal(detail.status, 200);
    assert.equal((await detail.json()).data.id, id);

    const missing = await fetch(`${baseUrl}/api/pelanggan/tidak-ada`, {
      headers: authHeaders()
    });
    assert.equal(missing.status, 404);

    // UPDATE
    const updated = await fetch(`${baseUrl}/api/pelanggan/${id}`, {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({
        nama: "Budi Santoso",
        email: "budi.baru@mail.com",
        no_hp: "+62 812-3456-7890",
        tipe_member: "Reguler"
      })
    });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).data.email, "budi.baru@mail.com");

    const updateMissing = await fetch(`${baseUrl}/api/pelanggan/tidak-ada`, {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({
        nama: "Hantu",
        email: "hantu@mail.com",
        no_hp: "081234567890"
      })
    });
    assert.equal(updateMissing.status, 404);

    // DELETE
    const deleted = await fetch(`${baseUrl}/api/pelanggan/${id}`, {
      method: "DELETE",
      headers: authHeaders()
    });
    assert.equal(deleted.status, 200);
    assert.equal(rows.length, 0);

    const deleteMissing = await fetch(`${baseUrl}/api/pelanggan/${id}`, {
      method: "DELETE",
      headers: authHeaders()
    });
    assert.equal(deleteMissing.status, 404);
  } finally {
    delete supabase.from;
  }

  assert.ok(tables.every((table) => table === "pelanggan"));
  assert.ok(tables.length > 0);
});
