import Database from 'better-sqlite3';
import type { ClientProfile, ScripConfig } from '@bullion-desk/shared';
import { hashPassword } from './authService.js';

export function initDatabase(dbPath: string = './bullion-desk.db'): Database.Database {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS market_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scrips (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      metal TEXT NOT NULL,
      purity REAL NOT NULL,
      settlement TEXT NOT NULL,
      unit TEXT NOT NULL,
      unit_grams REAL NOT NULL,
      manual_offset REAL NOT NULL DEFAULT 0,
      bid_spread REAL NOT NULL DEFAULT 100,
      purity_discount REAL NOT NULL DEFAULT 0,
      gst_percent REAL NOT NULL DEFAULT 3,
      is_active INTEGER NOT NULL DEFAULT 1,
      min_qty REAL NOT NULL DEFAULT 1,
      max_qty REAL NOT NULL DEFAULT 100
    );

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      firm_name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      gstin TEXT,
      client_group TEXT NOT NULL DEFAULT 'GROUP_B',
      max_silver_kg REAL NOT NULL DEFAULT 150,
      max_gold_grams REAL NOT NULL DEFAULT 2000,
      cash_balance_inr REAL NOT NULL DEFAULT 0,
      metal_balance_gold_grams REAL NOT NULL DEFAULT 0,
      metal_balance_silver_grams REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      deal_number INTEGER NOT NULL,
      client_id TEXT NOT NULL REFERENCES clients(id),
      client_name TEXT NOT NULL,
      scrip_id TEXT NOT NULL REFERENCES scrips(id),
      scrip_code TEXT NOT NULL,
      metal TEXT NOT NULL,
      settlement TEXT NOT NULL,
      side TEXT NOT NULL,
      order_type TEXT NOT NULL,
      qty_units REAL NOT NULL,
      total_grams REAL NOT NULL,
      quoted_rate REAL NOT NULL,
      limit_rate REAL,
      gst_amount REAL NOT NULL,
      total_inr REAL NOT NULL,
      status TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'WEB',
      expires_at INTEGER,
      confirmed_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hedge_executions (
      id TEXT PRIMARY KEY,
      metal TEXT NOT NULL,
      contract TEXT NOT NULL,
      side TEXT NOT NULL,
      lots INTEGER NOT NULL,
      grams REAL NOT NULL,
      mcx_price REAL NOT NULL,
      mode TEXT NOT NULL,
      slippage_saved_inr REAL NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS unfixed_positions (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      client_name TEXT NOT NULL,
      metal TEXT NOT NULL,
      grams REAL NOT NULL,
      entry_rate_per_unit REAL NOT NULL,
      margin_deposited_inr REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at INTEGER NOT NULL,
      closed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS rtgs_verifications (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      remitter_name TEXT NOT NULL,
      expected_legal_name TEXT NOT NULL,
      amount_inr REAL NOT NULL,
      utr_number TEXT NOT NULL,
      status TEXT NOT NULL,
      delivery_token TEXT,
      bar_serial TEXT,
      measured_grams REAL,
      eway_bill_no TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      display_name TEXT NOT NULL,
      client_id TEXT REFERENCES clients(id),
      phone TEXT
    );

    CREATE TABLE IF NOT EXISTS rate_alerts (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      scrip_id TEXT NOT NULL REFERENCES scrips(id),
      scrip_code TEXT NOT NULL,
      target_rate REAL NOT NULL,
      direction TEXT NOT NULL,
      triggered INTEGER NOT NULL DEFAULT 0,
      triggered_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dealer_broadcasts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'CIRCULAR',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bank_details (
      id TEXT PRIMARY KEY,
      bank_name TEXT NOT NULL,
      account_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      ifsc TEXT NOT NULL,
      branch TEXT NOT NULL,
      upi_id TEXT,
      settlement_note TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kyc_submissions (
      id TEXT PRIMARY KEY,
      client_id TEXT UNIQUE NOT NULL REFERENCES clients(id),
      firm_name TEXT NOT NULL,
      gstin TEXT NOT NULL,
      pan_number TEXT NOT NULL,
      aadhaar_last4 TEXT NOT NULL,
      bank_account TEXT NOT NULL,
      ifsc TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS delivery_charges (
      id TEXT PRIMARY KEY,
      city TEXT NOT NULL,
      metal TEXT NOT NULL,
      charge_inr REAL NOT NULL,
      estimated_hours TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS registration_requests (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      firm_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      city TEXT NOT NULL,
      gstin TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      assigned_username TEXT,
      created_at INTEGER NOT NULL,
      reviewed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS invite_codes (
      code TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      registration_id TEXT,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(db: Database.Database) {
  const existingSetting = db
    .prepare('SELECT value FROM market_settings WHERE key = ?')
    .get('is_frozen');
  if (!existingSetting) {
    db.prepare('INSERT INTO market_settings (key, value) VALUES (?, ?)').run('is_frozen', '0');
    db.prepare('INSERT INTO market_settings (key, value) VALUES (?, ?)').run('freeze_reason', '');
    db.prepare('INSERT INTO market_settings (key, value) VALUES (?, ?)').run('next_deal_number', '4001');
    db.prepare('INSERT INTO market_settings (key, value) VALUES (?, ?)').run('hedge_mode', 'LIVE');
    db.prepare('INSERT INTO market_settings (key, value) VALUES (?, ?)').run('gold_vault_grams', '4500');
    db.prepare('INSERT INTO market_settings (key, value) VALUES (?, ?)').run('silver_vault_kg', '240');
  }

  const scripCount = (db.prepare('SELECT COUNT(*) as c FROM scrips').get() as { c: number }).c;
  if (scripCount === 0) {
    const defaultScrips: ScripConfig[] = [
      {
        id: 'gold-24k-100-rtgs',
        code: 'GOLD_24K_100_RTGS',
        name: 'Gold 24K (100% Pure) RTGS',
        metal: 'GOLD',
        purity: 1000,
        settlement: 'RTGS',
        unit: '10G',
        unitGrams: 10,
        manualOffset: 300,
        bidSpread: 120,
        purityDiscount: 0,
        gstPercent: 3,
        isActive: true,
        minQty: 1,
        maxQty: 100,
      },
      {
        id: 'gold-999-rtgs',
        code: 'GOLD_999_RTGS',
        name: 'Gold 999 RTGS (10g)',
        metal: 'GOLD',
        purity: 999,
        settlement: 'RTGS',
        unit: '10G',
        unitGrams: 10,
        manualOffset: 250,
        bidSpread: 100,
        purityDiscount: 0,
        gstPercent: 3,
        isActive: true,
        minQty: 1,
        maxQty: 100,
      },
      {
        id: 'gold-999-cash',
        code: 'GOLD_999_CASH',
        name: 'Gold 999 Cash / Badla (10g)',
        metal: 'GOLD',
        purity: 999,
        settlement: 'CASH',
        unit: '10G',
        unitGrams: 10,
        manualOffset: 150,
        bidSpread: 120,
        purityDiscount: 0,
        gstPercent: 0,
        isActive: true,
        minQty: 1,
        maxQty: 100,
      },
      {
        id: 'gold-995-rtgs',
        code: 'GOLD_995_RTGS',
        name: 'Gold 995 RTGS (10g)',
        metal: 'GOLD',
        purity: 995,
        settlement: 'RTGS',
        unit: '10G',
        unitGrams: 10,
        manualOffset: 220,
        bidSpread: 120,
        purityDiscount: 350,
        gstPercent: 3,
        isActive: true,
        minQty: 1,
        maxQty: 100,
      },
      {
        id: 'gold-995-cash',
        code: 'GOLD_995_CASH',
        name: 'Gold 995 Cash (10g)',
        metal: 'GOLD',
        purity: 995,
        settlement: 'CASH',
        unit: '10G',
        unitGrams: 10,
        manualOffset: 100,
        bidSpread: 150,
        purityDiscount: 350,
        gstPercent: 0,
        isActive: true,
        minQty: 1,
        maxQty: 100,
      },
      {
        id: 'silver-9999-rtgs',
        code: 'SILVER_9999_RTGS',
        name: 'Silver 999.9 Fine RTGS (1kg)',
        metal: 'SILVER',
        purity: 999.9,
        settlement: 'RTGS',
        unit: '1KG',
        unitGrams: 1000,
        manualOffset: 850,
        bidSpread: 350,
        purityDiscount: 0,
        gstPercent: 3,
        isActive: true,
        minQty: 1,
        maxQty: 200,
      },
      {
        id: 'silver-999-rtgs',
        code: 'SILVER_999_RTGS',
        name: 'Silver 999 Chorsa RTGS (1kg)',
        metal: 'SILVER',
        purity: 999,
        settlement: 'RTGS',
        unit: '1KG',
        unitGrams: 1000,
        manualOffset: 650,
        bidSpread: 300,
        purityDiscount: 0,
        gstPercent: 3,
        isActive: true,
        minQty: 1,
        maxQty: 200,
      },
      {
        id: 'silver-999-cash',
        code: 'SILVER_999_CASH',
        name: 'Silver 999 Chorsa Cash (1kg)',
        metal: 'SILVER',
        purity: 999,
        settlement: 'CASH',
        unit: '1KG',
        unitGrams: 1000,
        manualOffset: 450,
        bidSpread: 350,
        purityDiscount: 0,
        gstPercent: 0,
        isActive: true,
        minQty: 1,
        maxQty: 200,
      },
      {
        id: 'silver-999-peti-cash',
        code: 'SILVER_999_PETI_CASH',
        name: 'Silver 999 Peti Cash (30kg Bar)',
        metal: 'SILVER',
        purity: 999,
        settlement: 'CASH',
        unit: '30KG_PETI',
        unitGrams: 30000,
        manualOffset: 400,
        bidSpread: 300,
        purityDiscount: 0,
        gstPercent: 0,
        isActive: true,
        minQty: 1,
        maxQty: 10,
      },
      {
        id: 'gold-coin-10g-rtgs',
        code: 'GOLD_COIN_10G_RTGS',
        name: 'Gold 999 Mint Coin (10g)',
        metal: 'GOLD',
        purity: 999,
        settlement: 'RTGS',
        unit: '10G_COIN',
        unitGrams: 10,
        manualOffset: 450,
        bidSpread: 180,
        purityDiscount: 0,
        gstPercent: 3,
        isActive: true,
        minQty: 1,
        maxQty: 50,
      },
      {
        id: 'silver-coin-100g-cash',
        code: 'SILVER_COIN_100G_CASH',
        name: 'Silver 999 Mint Coin (100g)',
        metal: 'SILVER',
        purity: 999,
        settlement: 'CASH',
        unit: '100G_COIN',
        unitGrams: 100,
        manualOffset: 900,
        bidSpread: 450,
        purityDiscount: 0,
        gstPercent: 0,
        isActive: true,
        minQty: 1,
        maxQty: 100,
      },
    ];

    const insertScrip = db.prepare(`
      INSERT INTO scrips (id, code, name, metal, purity, settlement, unit, unit_grams, manual_offset, bid_spread, purity_discount, gst_percent, is_active, min_qty, max_qty)
      VALUES (@id, @code, @name, @metal, @purity, @settlement, @unit, @unitGrams, @manualOffset, @bidSpread, @purityDiscount, @gstPercent, @isActive, @minQty, @maxQty)
    `);
    for (const s of defaultScrips) {
      insertScrip.run({ ...s, isActive: s.isActive ? 1 : 0 });
    }
  }

  const clientCount = (db.prepare('SELECT COUNT(*) as c FROM clients').get() as { c: number }).c;
  if (clientCount === 0) {
    const defaultClients: ClientProfile[] = [
      {
        id: 'client-mehra',
        name: 'Rajesh Mehra',
        firmName: 'Mehra Sons Bullion (Kucha Mahajani)',
        phone: '+919811001122',
        gstin: '07AAACM1234F1Z5',
        clientGroup: 'GROUP_A',
        maxSilverKg: 300,
        maxGoldGrams: 5000,
        cashBalanceInr: 2500000,
        metalBalanceGoldGrams: 0,
        metalBalanceSilverGrams: 0,
        isActive: true,
      },
      {
        id: 'client-agarwal',
        name: 'Vikram Agarwal',
        firmName: 'Agarwal Payal & Bullion (Agra)',
        phone: '+919837002233',
        gstin: '09AABCA9876K1Z2',
        clientGroup: 'GROUP_A',
        maxSilverKg: 500,
        maxGoldGrams: 3000,
        cashBalanceInr: 1800000,
        metalBalanceGoldGrams: 0,
        metalBalanceSilverGrams: 0,
        isActive: true,
      },
      {
        id: 'client-sharma',
        name: 'Deepak Sharma',
        firmName: 'Sharma Chains (Meerut)',
        phone: '+919719003344',
        gstin: '09AADCS4567L1Z9',
        clientGroup: 'GROUP_B',
        maxSilverKg: 120,
        maxGoldGrams: 1000,
        cashBalanceInr: 500000,
        metalBalanceGoldGrams: 0,
        metalBalanceSilverGrams: 0,
        isActive: true,
      },
    ];

    const insertClient = db.prepare(`
      INSERT INTO clients (id, name, firm_name, phone, gstin, client_group, max_silver_kg, max_gold_grams, cash_balance_inr, metal_balance_gold_grams, metal_balance_silver_grams, is_active)
      VALUES (@id, @name, @firmName, @phone, @gstin, @clientGroup, @maxSilverKg, @maxGoldGrams, @cashBalanceInr, @metalBalanceGoldGrams, @metalBalanceSilverGrams, @isActive)
    `);
    for (const c of defaultClients) {
      insertClient.run({ ...c, isActive: c.isActive ? 1 : 0 });
    }
  }

  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (id, username, password_hash, role, display_name, client_id, phone)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertUser.run(
      'user-admin',
      'admin',
      hashPassword('admin123'),
      'ADMIN',
      'Bullion House Owner (Admin)',
      null,
      '+919999999999'
    );
    insertUser.run(
      'user-mehra',
      'mehra',
      hashPassword('mehra123'),
      'SUB_DEALER',
      'Mehra Sons Bullion (Kucha Mahajani)',
      'client-mehra',
      '+919811001122'
    );
    insertUser.run(
      'user-agarwal',
      'agarwal',
      hashPassword('agarwal123'),
      'SUB_DEALER',
      'Agarwal Payal & Bullion (Agra)',
      'client-agarwal',
      '+919837002233'
    );
    insertUser.run(
      'user-sharma',
      'sharma',
      hashPassword('sharma123'),
      'SUB_DEALER',
      'Sharma Chains (Meerut)',
      'client-sharma',
      '+919719003344'
    );
  }

  const bankCount = (db.prepare('SELECT COUNT(*) as c FROM bank_details').get() as { c: number }).c;
  if (bankCount === 0) {
    const insertBank = db.prepare(`
      INSERT INTO bank_details (id, bank_name, account_name, account_number, ifsc, branch, upi_id, settlement_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertBank.run(
      'bank-hdfc',
      'HDFC Bank Ltd.',
      'SHUBH JEWELLERS BULLION PVT LTD',
      '50200048912340',
      'HDFC0000154',
      'Chandni Chowk, New Delhi - 110006',
      'shubhbullion@hdfcbank',
      'RTGS / NEFT only from registered firm bank account. Share UTR on WhatsApp or RTGS Shield.'
    );
    insertBank.run(
      'bank-kotak',
      'Kotak Mahindra Bank',
      'SHUBH JEWELLERS BULLION PVT LTD',
      '3912847501',
      'KKBK0000192',
      'Kucha Mahajani, Delhi - 110006',
      null,
      'Instant settlement for Kotak-to-Kotak bullion transfers.'
    );
    insertBank.run(
      'bank-sbi',
      'State Bank of India',
      'SHUBH JEWELLERS BULLION PVT LTD',
      '30894127654',
      'SBIN0000691',
      'Main Branch, Chandni Chowk, Delhi',
      null,
      'Accepted for PSU / high-value RTGS bullion settlements.'
    );
  }

  const delivCount = (db.prepare('SELECT COUNT(*) as c FROM delivery_charges').get() as { c: number }).c;
  if (delivCount === 0) {
    const insertDeliv = db.prepare(`
      INSERT INTO delivery_charges (id, city, metal, charge_inr, estimated_hours)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertDeliv.run('dc-del-g', 'Delhi NCR (Kucha Mahajani / Karol Bagh)', 'GOLD', 0, 'Same Day (2 hrs)');
    insertDeliv.run('dc-del-s', 'Delhi NCR (30kg Peti / Chorsa)', 'SILVER', 350, 'Same Day (3 hrs)');
    insertDeliv.run('dc-agr-g', 'Agra / Mathura', 'GOLD', 500, 'Next Day (12 hrs)');
    insertDeliv.run('dc-agr-s', 'Agra / Mathura', 'SILVER', 900, 'Next Day (18 hrs)');
    insertDeliv.run('dc-jpr-g', 'Jaipur / Ahmedabad', 'GOLD', 850, '24 hrs (Insured Angadia)');
    insertDeliv.run('dc-jpr-s', 'Jaipur / Ahmedabad', 'SILVER', 1500, '24-36 hrs (Armoured)');
  }

  const msgCount = (db.prepare('SELECT COUNT(*) as c FROM dealer_broadcasts').get() as { c: number }).c;
  if (msgCount === 0) {
    const now = Date.now();
    const insertMsg = db.prepare(`
      INSERT INTO dealer_broadcasts (id, title, body, category, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertMsg.run(
      'bc-1',
      'MCX & Physical Desk Timings',
      'Live RTGS & Cash bookings open 10:00 AM to 11:30 PM IST. Same-day Delhi vault pickup cut-off is 6:30 PM.',
      'CIRCULAR',
      now - 3600_000 * 4
    );
    insertMsg.run(
      'bc-2',
      '3% GST & 0.1% TCS Compliance Reminder',
      'All RTGS (Pakka) invoices attract 3% GST. Section 206C(1H) TCS / 194Q TDS applies on turnover above ₹50L.',
      'RATE_ALERT',
      now - 3600_000 * 2
    );
  }

  const kycCount = (db.prepare('SELECT COUNT(*) as c FROM kyc_submissions').get() as { c: number }).c;
  if (kycCount === 0) {
    const now = Date.now();
    const insertKyc = db.prepare(`
      INSERT INTO kyc_submissions (id, client_id, firm_name, gstin, pan_number, aadhaar_last4, bank_account, ifsc, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertKyc.run(
      'kyc-mehra',
      'client-mehra',
      'Mehra Sons Bullion Pvt Ltd',
      '07AABCM1234F1Z5',
      'AABCM1234F',
      '4821',
      '50200011223344',
      'HDFC0000154',
      'VERIFIED',
      now - 86400_000
    );
    insertKyc.run(
      'kyc-agarwal',
      'client-agarwal',
      'Agarwal Payal & Bullion',
      '09AADCA9876K1Z2',
      'AADCA9876K',
      '9104',
      '391200889911',
      'KKBK0000192',
      'VERIFIED',
      now - 86400_000
    );
  }
}
