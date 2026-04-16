const express = require("express");
const path = require("path");
const fs = require("fs");
const session = require("express-session");
const multer = require("multer");
const sqlite3 = require("sqlite3").verbose();
const moment = require("moment");

const app = express();
const PORT = 3000;

// =========================
// ENV / CONST
// =========================
const MASTER_PASSWORD = process.env.MASTER_PASSWORD || "admin123";
const DB_PATH = path.join(__dirname, "database.sqlite");
const UPLOADS_DIR = path.join(__dirname, "uploads");

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// =========================
// MIDDLEWARE
// =========================
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: "bouzplaystation-secret-session",
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 60 * 12 // 12 jam
    }
  })
);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use("/uploads", express.static(UPLOADS_DIR));
app.use("/static", express.static(path.join(__dirname, "public")));

// =========================
// DB INIT
// =========================
const db = new sqlite3.Database(DB_PATH);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      photo TEXT,
      hourly_rate INTEGER NOT NULL DEFAULT 5000,
      is_active INTEGER NOT NULL DEFAULT 0,
      rental_start TEXT,
      rental_end TEXT,
      customer_id INTEGER,
      created_at TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      guarantee_type TEXT,
      photo TEXT,
      created_at TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS rentals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      unit_id INTEGER NOT NULL,
      customer_id INTEGER,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      actual_end_time TEXT,
      duration_hours INTEGER NOT NULL,
      total_price INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS finance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL, -- IN / OUT
      source TEXT NOT NULL, -- RENTAL_AUTO / MANUAL
      category TEXT, -- contoh: listrik, servis, dll
      description TEXT,
      amount INTEGER NOT NULL,
      rental_id INTEGER,
      created_at TEXT NOT NULL
    )
  `);
});

// =========================
// MULTER
// =========================
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOADS_DIR);
  },
  filename: function (req, file, cb) {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname || "");
    cb(null, unique + ext);
  }
});
const upload = multer({ storage });

// =========================
// AUTH
// =========================
function requireAuth(req, res, next) {
  if (req.session && req.session.isAuthenticated) {
    return next();
  }
  return res.redirect("/login");
}

// =========================
// HELPERS
// =========================
function nowISO() {
  return moment().format("YYYY-MM-DD HH:mm:ss");
}

function calculateRemainingSeconds(rentalEnd) {
  const end = moment(rentalEnd, "YYYY-MM-DD HH:mm:ss");
  const now = moment();
  return end.diff(now, "seconds");
}

function toCurrency(num) {
  return Number(num || 0).toLocaleString("id-ID");
}

// =========================
// ROUTES - AUTH
// =========================
app.get("/", (req, res) => {
  if (req.session && req.session.isAuthenticated) {
    return res.redirect("/dashboard");
  }
  return res.redirect("/login");
});

app.get("/login", (req, res) => {
  if (req.session && req.session.isAuthenticated) {
    return res.redirect("/dashboard");
  }
  res.render("login", { error: null });
});

app.post("/login", (req, res) => {
  const { password } = req.body;
  if (password === MASTER_PASSWORD) {
    req.session.isAuthenticated = true;
    return res.redirect("/dashboard");
  }
  return res.status(401).render("login", { error: "Sandi salah." });
});

app.post("/logout", requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
});

// =========================
// ROUTES - PAGES
// =========================
function getUnitsWithCustomer(cb) {
  const unitsQuery = `
    SELECT u.*, c.name AS customer_name
    FROM units u
    LEFT JOIN customers c ON c.id = u.customer_id
    ORDER BY u.id DESC
  `;
  db.all(unitsQuery, [], (errUnits, units) => {
    if (errUnits) return cb(errUnits);
    const normalizedUnits = (units || []).map((u) => ({
      ...u,
      remaining_seconds: u.is_active ? calculateRemainingSeconds(u.rental_end) : null
    }));
    cb(null, normalizedUnits);
  });
}

function getCustomers(cb) {
  db.all(`SELECT * FROM customers ORDER BY id DESC LIMIT 200`, [], cb);
}

function getFinance(cb) {
  db.all(`SELECT * FROM finance ORDER BY id DESC LIMIT 300`, [], (err, rows) => {
    if (err) return cb(err);
    const totalIn = rows.filter((f) => f.type === "IN").reduce((acc, x) => acc + Number(x.amount || 0), 0);
    const totalOut = rows.filter((f) => f.type === "OUT").reduce((acc, x) => acc + Number(x.amount || 0), 0);
    cb(null, {
      rows,
      summary: {
        totalIn,
        totalOut,
        saldo: totalIn - totalOut
      }
    });
  });
}

app.get("/dashboard", requireAuth, (req, res) => {
  getUnitsWithCustomer((errUnits, units) => {
    if (errUnits) return res.status(500).send("Gagal load unit.");

    getCustomers((errCustomers, customers) => {
      if (errCustomers) return res.status(500).send("Gagal load customer.");

      getFinance((errFinance, financeData) => {
        if (errFinance) return res.status(500).send("Gagal load keuangan.");

        res.render("dashboard", {
          units: units || [],
          customers: customers || [],
          financeRows: financeData.rows || [],
          summary: financeData.summary,
          formatter: { toCurrency },
          activePage: "dashboard"
        });
      });
    });
  });
});

app.get("/customers", requireAuth, (req, res) => {
  getCustomers((errCustomers, customers) => {
    if (errCustomers) return res.status(500).send("Gagal load customer.");
    res.render("customers", {
      customers: customers || [],
      activePage: "customers"
    });
  });
});

app.get("/finance", requireAuth, (req, res) => {
  getFinance((errFinance, financeData) => {
    if (errFinance) return res.status(500).send("Gagal load keuangan.");
    res.render("finance", {
      financeRows: financeData.rows || [],
      summary: financeData.summary,
      formatter: { toCurrency },
      activePage: "finance"
    });
  });
});

// =========================
// ROUTES - UNIT
// =========================
app.post("/api/units", requireAuth, upload.single("photo"), (req, res) => {
  const { name, category, hourly_rate } = req.body;
  if (!name || !category) {
    return res.status(400).json({ error: "Nama dan kategori unit wajib." });
  }

  const photo = req.file ? req.file.filename : null;
  const rate = Number(hourly_rate || 5000);

  db.run(
    `INSERT INTO units (name, category, photo, hourly_rate, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [name, category, photo, rate, nowISO()],
    function (err) {
      if (err) return res.status(500).json({ error: "Gagal tambah unit." });
      return res.json({ success: true, id: this.lastID });
    }
  );
});

app.post("/api/units/:id/start", requireAuth, (req, res) => {
  const unitId = Number(req.params.id);
  const { customer_id, duration_hours } = req.body;

  if (!duration_hours || Number(duration_hours) <= 0) {
    return res.status(400).json({ error: "Durasi sewa harus > 0 jam." });
  }

  db.get(`SELECT * FROM units WHERE id = ?`, [unitId], (err, unit) => {
    if (err || !unit) return res.status(404).json({ error: "Unit tidak ditemukan." });
    if (unit.is_active) {
      return res.status(400).json({ error: "Unit sedang disewa." });
    }

    const start = moment();
    const end = moment(start).add(Number(duration_hours), "hours");

    db.run(
      `UPDATE units
       SET is_active = 1, rental_start = ?, rental_end = ?, customer_id = ?
       WHERE id = ?`,
      [
        start.format("YYYY-MM-DD HH:mm:ss"),
        end.format("YYYY-MM-DD HH:mm:ss"),
        customer_id || null,
        unitId
      ],
      function (updErr) {
        if (updErr) return res.status(500).json({ error: "Gagal memulai sewa." });

        const totalPrice = Number(unit.hourly_rate || 0) * Number(duration_hours);

        db.run(
          `INSERT INTO rentals
           (unit_id, customer_id, start_time, end_time, duration_hours, total_price, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
          [
            unitId,
            customer_id || null,
            start.format("YYYY-MM-DD HH:mm:ss"),
            end.format("YYYY-MM-DD HH:mm:ss"),
            Number(duration_hours),
            totalPrice,
            nowISO()
          ],
          function (rentalErr) {
            if (rentalErr) return res.status(500).json({ error: "Rental gagal disimpan." });
            return res.json({ success: true, rental_id: this.lastID });
          }
        );
      }
    );
  });
});

app.post("/api/units/:id/finish", requireAuth, (req, res) => {
  const unitId = Number(req.params.id);

  db.get(`SELECT * FROM units WHERE id = ?`, [unitId], (err, unit) => {
    if (err || !unit) return res.status(404).json({ error: "Unit tidak ditemukan." });
    if (!unit.is_active) return res.status(400).json({ error: "Unit tidak sedang disewa." });

    db.get(
      `SELECT * FROM rentals WHERE unit_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1`,
      [unitId],
      (rentErr, rental) => {
        if (rentErr || !rental) {
          return res.status(500).json({ error: "Data rental aktif tidak ditemukan." });
        }

        db.run(
          `UPDATE rentals SET status = 'finished', actual_end_time = ? WHERE id = ?`,
          [nowISO(), rental.id],
          (updateRentalErr) => {
            if (updateRentalErr) {
              return res.status(500).json({ error: "Gagal menyelesaikan rental." });
            }

            // Masukkan keuangan otomatis (pendapatan)
            db.run(
              `INSERT INTO finance (type, source, category, description, amount, rental_id, created_at)
               VALUES ('IN', 'RENTAL_AUTO', 'rental', ?, ?, ?, ?)`,
              [
                `Pendapatan rental unit #${unitId}`,
                Number(rental.total_price || 0),
                rental.id,
                nowISO()
              ],
              (finErr) => {
                if (finErr) return res.status(500).json({ error: "Gagal catat keuangan otomatis." });

                db.run(
                  `UPDATE units
                   SET is_active = 0, rental_start = NULL, rental_end = NULL, customer_id = NULL
                   WHERE id = ?`,
                  [unitId],
                  (updUnitErr) => {
                    if (updUnitErr) return res.status(500).json({ error: "Gagal reset status unit." });
                    return res.json({ success: true });
                  }
                );
              }
            );
          }
        );
      }
    );
  });
});

app.get("/api/units/status", requireAuth, (req, res) => {
  const query = `
    SELECT u.*, c.name AS customer_name
    FROM units u
    LEFT JOIN customers c ON c.id = u.customer_id
    ORDER BY u.id DESC
  `;
  db.all(query, [], (err, units) => {
    if (err) return res.status(500).json({ error: "Gagal ambil status unit." });

    const data = (units || []).map((u) => ({
      ...u,
      remaining_seconds: u.is_active ? calculateRemainingSeconds(u.rental_end) : null
    }));
    return res.json({ units: data });
  });
});

// =========================
// ROUTES - CUSTOMER
// =========================
app.post("/api/customers", requireAuth, upload.single("photo"), (req, res) => {
  const { name, phone, address, guarantee_type } = req.body;
  if (!name) return res.status(400).json({ error: "Nama customer wajib." });

  const photo = req.file ? req.file.filename : null;

  db.run(
    `INSERT INTO customers (name, phone, address, guarantee_type, photo, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [name, phone || "", address || "", guarantee_type || "", photo, nowISO()],
    function (err) {
      if (err) return res.status(500).json({ error: "Gagal tambah customer." });
      return res.json({ success: true, id: this.lastID });
    }
  );
});

// =========================
// ROUTES - FINANCE MANUAL
// =========================
app.post("/api/finance/manual", requireAuth, (req, res) => {
  const { type, category, description, amount } = req.body;
  const finalAmount = Number(amount || 0);

  if (!["IN", "OUT"].includes(type)) {
    return res.status(400).json({ error: "Tipe keuangan harus IN atau OUT." });
  }
  if (finalAmount <= 0) {
    return res.status(400).json({ error: "Nominal harus > 0." });
  }

  db.run(
    `INSERT INTO finance (type, source, category, description, amount, created_at)
     VALUES (?, 'MANUAL', ?, ?, ?, ?)`,
    [type, category || "manual", description || "", finalAmount, nowISO()],
    function (err) {
      if (err) return res.status(500).json({ error: "Gagal simpan transaksi manual." });
      return res.json({ success: true, id: this.lastID });
    }
  );
});

// =========================
// START
// =========================
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
