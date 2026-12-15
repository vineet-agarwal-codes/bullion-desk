import { randomBytes, randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  AuthUser,
  BankDetail,
  ClientGroup,
  DealerBroadcast,
  DeliveryChargeItem,
  KycSubmission,
  RateAlert,
  ScripQuote,
} from '@bullion-desk/shared';
import { hashPassword } from './authService.js';

export interface RegistrationRequest {
  id: string;
  name: string;
  firmName: string;
  phone: string;
  email: string | null;
  city: string;
  gstin: string | null;
  notes: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  assignedUsername: string | null;
  createdAt: number;
  reviewedAt: number | null;
}

export class ParityService {
  constructor(private db: Database.Database) {}

  listAlerts(clientId?: string): RateAlert[] {
    const rows = (
      clientId
        ? this.db
            .prepare('SELECT * FROM rate_alerts WHERE client_id = ? ORDER BY created_at DESC')
            .all(clientId)
        : this.db.prepare('SELECT * FROM rate_alerts ORDER BY created_at DESC').all()
    ) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      clientId: String(r.client_id),
      scripId: String(r.scrip_id),
      scripCode: String(r.scrip_code),
      targetRate: Number(r.target_rate),
      direction: String(r.direction) as 'ABOVE' | 'BELOW',
      triggered: Number(r.triggered) === 1,
      triggeredAt: r.triggered_at ? Number(r.triggered_at) : null,
      createdAt: Number(r.created_at),
    }));
  }

  createAlert(input: {
    clientId: string;
    scripId: string;
    scripCode: string;
    targetRate: number;
    direction: 'ABOVE' | 'BELOW';
  }): RateAlert {
    const alert: RateAlert = {
      id: randomUUID(),
      clientId: input.clientId,
      scripId: input.scripId,
      scripCode: input.scripCode,
      targetRate: input.targetRate,
      direction: input.direction,
      triggered: false,
      triggeredAt: null,
      createdAt: Date.now(),
    };
    this.db
      .prepare(
        `INSERT INTO rate_alerts (id, client_id, scrip_id, scrip_code, target_rate, direction, triggered, triggered_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?)`
      )
      .run(
        alert.id,
        alert.clientId,
        alert.scripId,
        alert.scripCode,
        alert.targetRate,
        alert.direction,
        alert.createdAt
      );
    return alert;
  }

  deleteAlert(id: string, clientId?: string): boolean {
    const res = clientId
      ? this.db.prepare('DELETE FROM rate_alerts WHERE id = ? AND client_id = ?').run(id, clientId)
      : this.db.prepare('DELETE FROM rate_alerts WHERE id = ?').run(id);
    return res.changes > 0;
  }

  evaluateAlerts(quotes: ScripQuote[]): RateAlert[] {
    const pending = this.db
      .prepare('SELECT * FROM rate_alerts WHERE triggered = 0')
      .all() as Array<Record<string, unknown>>;
    if (pending.length === 0) return [];

    const quoteMap = new Map(quotes.map((q) => [q.scripId, q]));
    const now = Date.now();
    const triggered: RateAlert[] = [];

    for (const row of pending) {
      const q = quoteMap.get(String(row.scrip_id));
      if (!q) continue;
      const dir = String(row.direction) as 'ABOVE' | 'BELOW';
      const target = Number(row.target_rate);
      const hit = dir === 'ABOVE' ? q.sellRate >= target : q.sellRate <= target;
      if (hit) {
        this.db
          .prepare('UPDATE rate_alerts SET triggered = 1, triggered_at = ? WHERE id = ?')
          .run(now, String(row.id));
        triggered.push({
          id: String(row.id),
          clientId: String(row.client_id),
          scripId: String(row.scrip_id),
          scripCode: String(row.scrip_code),
          targetRate: target,
          direction: dir,
          triggered: true,
          triggeredAt: now,
          createdAt: Number(row.created_at),
        });
      }
    }
    return triggered;
  }

  listBroadcasts(): DealerBroadcast[] {
    const rows = this.db
      .prepare('SELECT * FROM dealer_broadcasts ORDER BY created_at DESC LIMIT 30')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      body: String(r.body),
      category: String(r.category) as DealerBroadcast['category'],
      createdAt: Number(r.created_at),
    }));
  }

  createBroadcast(input: {
    title: string;
    body: string;
    category: DealerBroadcast['category'];
  }): DealerBroadcast {
    const item: DealerBroadcast = {
      id: randomUUID(),
      title: input.title,
      body: input.body,
      category: input.category,
      createdAt: Date.now(),
    };
    this.db
      .prepare(
        'INSERT INTO dealer_broadcasts (id, title, body, category, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(item.id, item.title, item.body, item.category, item.createdAt);
    return item;
  }

  listBankDetails(): BankDetail[] {
    const rows = this.db.prepare('SELECT * FROM bank_details').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      bankName: String(r.bank_name),
      accountName: String(r.account_name),
      accountNumber: String(r.account_number),
      ifsc: String(r.ifsc),
      branch: String(r.branch),
      upiId: r.upi_id ? String(r.upi_id) : null,
      settlementNote: String(r.settlement_note),
    }));
  }

  listDeliveryCharges(): DeliveryChargeItem[] {
    const rows = this.db
      .prepare('SELECT * FROM delivery_charges ORDER BY city, metal')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      city: String(r.city),
      metal: String(r.metal) as 'GOLD' | 'SILVER',
      chargeInr: Number(r.charge_inr),
      estimatedHours: String(r.estimated_hours),
    }));
  }

  listDeliveryDockets(clientId?: string) {
    const rows = (
      clientId
        ? this.db
            .prepare('SELECT * FROM rtgs_verifications WHERE client_id = ? ORDER BY created_at DESC')
            .all(clientId)
        : this.db.prepare('SELECT * FROM rtgs_verifications ORDER BY created_at DESC').all()
    ) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      clientId: String(r.client_id),
      amountInr: Number(r.amount_inr),
      utrNumber: String(r.utr_number),
      status: String(r.status),
      deliveryToken: r.delivery_token ? String(r.delivery_token) : null,
      barSerial: r.bar_serial ? String(r.bar_serial) : null,
      measuredGrams: r.measured_grams ? Number(r.measured_grams) : null,
      ewayBillNo: r.eway_bill_no ? String(r.eway_bill_no) : null,
      createdAt: Number(r.created_at),
    }));
  }

  getKyc(clientId: string): KycSubmission | null {
    const r = this.db
      .prepare('SELECT * FROM kyc_submissions WHERE client_id = ?')
      .get(clientId) as Record<string, unknown> | undefined;
    return r ? this.mapKyc(r) : null;
  }

  listKyc(): KycSubmission[] {
    const rows = this.db
      .prepare('SELECT * FROM kyc_submissions ORDER BY updated_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapKyc(r));
  }

  upsertKyc(
    clientId: string,
    input: {
      firmName: string;
      gstin: string;
      panNumber: string;
      aadhaarLast4: string;
      bankAccount: string;
      ifsc: string;
    }
  ): KycSubmission {
    const now = Date.now();
    const existing = this.getKyc(clientId);
    const id = existing?.id ?? randomUUID();
    this.db
      .prepare(
        `INSERT INTO kyc_submissions (id, client_id, firm_name, gstin, pan_number, aadhaar_last4, bank_account, ifsc, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
         ON CONFLICT(client_id) DO UPDATE SET
           firm_name = excluded.firm_name,
           gstin = excluded.gstin,
           pan_number = excluded.pan_number,
           aadhaar_last4 = excluded.aadhaar_last4,
           bank_account = excluded.bank_account,
           ifsc = excluded.ifsc,
           status = 'PENDING',
           updated_at = excluded.updated_at`
      )
      .run(
        id,
        clientId,
        input.firmName,
        input.gstin,
        input.panNumber,
        input.aadhaarLast4,
        input.bankAccount,
        input.ifsc,
        now
      );
    return this.getKyc(clientId)!;
  }

  updateKycStatus(id: string, status: 'PENDING' | 'VERIFIED' | 'REJECTED'): KycSubmission {
    const now = Date.now();
    const res = this.db
      .prepare('UPDATE kyc_submissions SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, now, id);
    if (res.changes === 0) throw new Error('KYC record not found');
    const row = this.db
      .prepare('SELECT * FROM kyc_submissions WHERE id = ?')
      .get(id) as Record<string, unknown>;
    return this.mapKyc(row);
  }

  private mapKyc(r: Record<string, unknown>): KycSubmission {
    return {
      id: String(r.id),
      clientId: String(r.client_id),
      firmName: String(r.firm_name),
      gstin: String(r.gstin),
      panNumber: String(r.pan_number),
      aadhaarLast4: String(r.aadhaar_last4),
      bankAccount: String(r.bank_account),
      ifsc: String(r.ifsc),
      status: String(r.status) as KycSubmission['status'],
      updatedAt: Number(r.updated_at),
    };
  }

  // --- Sub-Dealer Registration Requests & Manual Approval ---

  createRegistrationRequest(input: {
    name: string;
    firmName: string;
    phone: string;
    email?: string;
    city: string;
    gstin?: string;
    notes?: string;
  }): RegistrationRequest {
    const phone = input.phone.trim();
    const existingClient = this.db
      .prepare('SELECT id FROM clients WHERE phone = ?')
      .get(phone);
    if (existingClient) {
      throw new Error('This mobile number is already registered. Please sign in or contact desk.');
    }
    const req: RegistrationRequest = {
      id: randomUUID(),
      name: input.name.trim(),
      firmName: input.firmName.trim(),
      phone,
      email: input.email?.trim() || null,
      city: input.city.trim(),
      gstin: input.gstin?.trim().toUpperCase() || null,
      notes: input.notes?.trim() || null,
      status: 'PENDING',
      assignedUsername: null,
      createdAt: Date.now(),
      reviewedAt: null,
    };
    this.db
      .prepare(
        `INSERT INTO registration_requests (id, name, firm_name, phone, email, city, gstin, notes, status, assigned_username, created_at, reviewed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, ?, NULL)`
      )
      .run(
        req.id,
        req.name,
        req.firmName,
        req.phone,
        req.email,
        req.city,
        req.gstin,
        req.notes,
        req.createdAt
      );
    return req;
  }

  listRegistrationRequests(): RegistrationRequest[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM registration_requests
         ORDER BY CASE status WHEN 'PENDING' THEN 0 ELSE 1 END, created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      firmName: String(r.firm_name),
      phone: String(r.phone),
      email: r.email ? String(r.email) : null,
      city: String(r.city),
      gstin: r.gstin ? String(r.gstin) : null,
      notes: r.notes ? String(r.notes) : null,
      status: String(r.status) as RegistrationRequest['status'],
      assignedUsername: r.assigned_username ? String(r.assigned_username) : null,
      createdAt: Number(r.created_at),
      reviewedAt: r.reviewed_at ? Number(r.reviewed_at) : null,
    }));
  }

  private generateInviteCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(6);
    let out = 'SJ-';
    for (let i = 0; i < 6; i++) {
      out += chars[bytes[i] % chars.length];
    }
    return out;
  }

  createSubDealerWithInvite(input: {
    name: string;
    firmName: string;
    phone: string;
    gstin?: string | null;
    clientGroup: ClientGroup;
    maxGoldGrams?: number;
    maxSilverKg?: number;
    registrationId?: string;
  }): { clientId: string; inviteCode: string; expiresAt: number; firmName: string; phone: string } {
    const phone = input.phone.trim();
    if (this.db.prepare('SELECT id FROM clients WHERE phone = ?').get(phone)) {
      throw new Error(`Phone "${phone}" is already registered`);
    }
    const clientId = `client-${randomUUID().slice(0, 8)}`;
    const inviteCode = this.generateInviteCode();
    const now = Date.now();
    const expiresAt = now + 7 * 24 * 60 * 60 * 1000;

    const txn = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO clients (id, name, firm_name, phone, gstin, client_group, max_silver_kg, max_gold_grams, cash_balance_inr, metal_balance_gold_grams, metal_balance_silver_grams, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 1)`
        )
        .run(
          clientId,
          input.name.trim(),
          input.firmName.trim(),
          phone,
          input.gstin ?? null,
          input.clientGroup,
          input.maxSilverKg ?? 150,
          input.maxGoldGrams ?? 2000
        );

      this.db
        .prepare(
          `INSERT INTO invite_codes (code, client_id, registration_id, expires_at, used_at, created_at)
           VALUES (?, ?, ?, ?, NULL, ?)`
        )
        .run(inviteCode, clientId, input.registrationId ?? null, expiresAt, now);
    });
    txn.immediate();
    return { clientId, inviteCode, expiresAt, firmName: input.firmName.trim(), phone };
  }

  approveRegistrationRequest(
    id: string,
    options: {
      clientGroup: ClientGroup;
      maxGoldGrams?: number;
      maxSilverKg?: number;
    }
  ): {
    request: RegistrationRequest;
    inviteCode: string;
    expiresAt: number;
    firmName: string;
    phone: string;
  } {
    const row = this.db
      .prepare('SELECT * FROM registration_requests WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) throw new Error('Registration request not found');
    if (String(row.status) !== 'PENDING') {
      throw new Error('Registration request already reviewed');
    }

    const created = this.createSubDealerWithInvite({
      name: String(row.name),
      firmName: String(row.firm_name),
      phone: String(row.phone),
      gstin: row.gstin ? String(row.gstin) : null,
      clientGroup: options.clientGroup,
      maxGoldGrams: options.maxGoldGrams,
      maxSilverKg: options.maxSilverKg,
      registrationId: id,
    });

    const now = Date.now();
    this.db
      .prepare(
        `UPDATE registration_requests SET status = 'APPROVED', assigned_username = ?, reviewed_at = ? WHERE id = ?`
      )
      .run(created.inviteCode, now, id);

    return {
      request: this.listRegistrationRequests().find((r) => r.id === id)!,
      inviteCode: created.inviteCode,
      expiresAt: created.expiresAt,
      firmName: created.firmName,
      phone: created.phone,
    };
  }

  activateInviteCode(input: {
    inviteCode: string;
    phone: string;
    username: string;
    password: string;
  }): AuthUser {
    const code = input.inviteCode.trim().toUpperCase();
    const phone = input.phone.trim();
    const username = input.username.trim().toLowerCase();

    const invite = this.db
      .prepare('SELECT * FROM invite_codes WHERE code = ?')
      .get(code) as Record<string, unknown> | undefined;
    if (!invite) throw new Error('Invalid invite code');
    if (invite.used_at) throw new Error('This invite code has already been used');
    if (Date.now() > Number(invite.expires_at)) throw new Error('This invite code has expired');

    const client = this.db
      .prepare('SELECT * FROM clients WHERE id = ?')
      .get(String(invite.client_id)) as Record<string, unknown> | undefined;
    if (!client) throw new Error('Associated sub-dealer account not found');
    if (String(client.phone) !== phone) {
      throw new Error('Mobile number does not match the approved invite');
    }

    if (this.db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
      throw new Error(`Username "${username}" is already taken`);
    }

    const userId = `user-${randomUUID().slice(0, 8)}`;
    const now = Date.now();

    const txn = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO users (id, username, password_hash, role, display_name, client_id, phone)
           VALUES (?, ?, ?, 'SUB_DEALER', ?, ?, ?)`
        )
        .run(
          userId,
          username,
          hashPassword(input.password),
          String(client.firm_name),
          String(client.id),
          phone
        );
      this.db.prepare('UPDATE invite_codes SET used_at = ? WHERE code = ?').run(now, code);
      if (invite.registration_id) {
        this.db
          .prepare('UPDATE registration_requests SET assigned_username = ? WHERE id = ?')
          .run(username, String(invite.registration_id));
      }
    });
    txn.immediate();

    return {
      id: userId,
      username,
      role: 'SUB_DEALER',
      displayName: String(client.firm_name),
      clientId: String(client.id),
      clientGroup: String(client.client_group) as ClientGroup,
      phone,
    };
  }

  rejectRegistrationRequest(id: string): RegistrationRequest {
    const now = Date.now();
    const res = this.db
      .prepare(
        `UPDATE registration_requests SET status = 'REJECTED', reviewed_at = ? WHERE id = ? AND status = 'PENDING'`
      )
      .run(now, id);
    if (res.changes === 0) throw new Error('Pending registration request not found');
    return this.listRegistrationRequests().find((r) => r.id === id)!;
  }
}
