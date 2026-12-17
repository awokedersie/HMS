const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

// GET all invoices
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, patient_id, limit = 50, offset = 0 } = req.query;
    let query = `
      SELECT i.*, 
        p.first_name || ' ' || p.last_name AS patient_name,
        p.phone AS patient_phone,
        COALESCE(SUM(py.amount), 0) AS amount_paid
      FROM invoices i
      JOIN patients p ON i.patient_id = p.id
      LEFT JOIN payments py ON py.invoice_id = i.id
      WHERE 1=1
    `;
    const params = [];
    let idx = 1;

    if (status) { query += ` AND i.status = $${idx++}`; params.push(status); }
    if (patient_id) { query += ` AND i.patient_id = $${idx++}`; params.push(patient_id); }

    query += ` GROUP BY i.id, p.first_name, p.last_name, p.phone ORDER BY i.invoice_date DESC LIMIT $${idx++} OFFSET $${idx++}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    const countRes = await pool.query(
      `SELECT COUNT(*) FROM invoices i WHERE 1=1${status ? ' AND i.status=$1' : ''}`,
      status ? [status] : []
    );

    res.json({ success: true, data: { invoices: result.rows, total: parseInt(countRes.rows[0].count) } });
  } catch (error) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET single invoice with payments
router.get('/:id', authenticate, async (req, res) => {
  try {
    const invoiceRes = await pool.query(
      `SELECT i.*, p.first_name || ' ' || p.last_name AS patient_name, p.phone AS patient_phone, p.email AS patient_email
       FROM invoices i JOIN patients p ON i.patient_id = p.id WHERE i.id = $1`,
      [req.params.id]
    );
    if (invoiceRes.rows.length === 0) return res.status(404).json({ success: false, message: 'Invoice not found' });

    const [paymentsRes, itemsRes] = await Promise.all([
      pool.query(
        `SELECT py.*, u.email AS received_by_email FROM payments py
         LEFT JOIN users u ON py.received_by = u.id WHERE py.invoice_id = $1 ORDER BY py.payment_date DESC`,
        [req.params.id]
      ),
      pool.query(
        `SELECT id, 
                COALESCE(description, 'Medical Service') AS service,
                COALESCE(quantity, 1) AS quantity,
                COALESCE(unit_price, 0) AS unit_price,
                COALESCE(subtotal, 0) AS total
         FROM invoice_items 
         WHERE invoice_id = $1 ORDER BY id ASC`,
        [req.params.id]
      )
    ]);

    res.json({ 
      success: true, 
      data: { 
        invoice: invoiceRes.rows[0], 
        payments: paymentsRes.rows,
        items: itemsRes.rows
      } 
    });
  } catch (error) {
    console.error('Error fetching invoice:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// POST create clinical invoice (for lab, pharmacy, radiology services)
router.post('/clinical', authenticate, authorize('doctor', 'nurse', 'lab_technician', 'pharmacist'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { encounter_id, items } = req.body;
    
    if (!encounter_id || !items || !Array.isArray(items)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Invalid clinical invoice data' });
    }

    // Check if clinical invoice already exists for this encounter
    const existingInvoice = await client.query(
      `SELECT id, total_amount, paid_amount FROM invoices WHERE encounter_id = $1 AND invoice_type = 'clinical'`,
      [encounter_id]
    );

    let invoiceId;
    if (existingInvoice.rows.length > 0) {
      // Update existing invoice
      invoiceId = existingInvoice.rows[0].id;
      const currentTotal = parseFloat(existingInvoice.rows[0].total_amount);
      const additionalTotal = items.reduce((sum, item) => sum + parseFloat(item.total), 0);
      const newTotal = currentTotal + additionalTotal;

      await client.query(
        `UPDATE invoices SET total_amount = $1, updated_at = NOW() WHERE id = $2`,
        [newTotal, invoiceId]
      );

      // Add new items
      for (const item of items) {
        await client.query(
          `INSERT INTO invoice_items (invoice_id, service, quantity, unit_price, total)
           VALUES ($1, $2, $3, $4, $5)`,
          [invoiceId, item.service, item.quantity, item.unit_price, item.total]
        );
      }
    } else {
      // Create new clinical invoice
      const total_amount = items.reduce((sum, item) => sum + parseFloat(item.total || item.unit_price || 0), 0);
      
      const result = await client.query(
        `INSERT INTO invoices (patient_id, encounter_id, subtotal, tax, discount, total_amount, notes, status)
         SELECT $1, $2, $3, 0, 0, $4, 'Clinical services', 'pending' RETURNING *
         FROM encounters WHERE id = $2`,
        [total_amount, encounter_id, total_amount, encounter_id]
      );

      invoiceId = result.rows[0].id;

      // Add items
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const desc = item.service || item.description || 'Clinical Service';
        const qty = parseInt(item.quantity, 10) || 1;
        const price = parseFloat(item.unit_price) || 0;
        const srcId = item.source_id || (invoiceId * 10000 + i + 1);

        await client.query(
          `INSERT INTO invoice_items 
             (invoice_id, patient_id, encounter_id, description, quantity, unit_price, source_type, source_id)
           VALUES ($1, $2, $3, $4, $5, $6, 'other', $7)`,
          [invoiceId, result.rows[0].patient_id, encounter_id, desc, qty, price, srcId]
        );
      }
    }

    await client.query('COMMIT');

    res.status(201).json({ success: true, data: { invoice_id, message: 'Clinical invoice created/updated' } });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating clinical invoice:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally {
    client.release();
  }
});

// POST create invoice
router.post('/', authenticate, authorize('cashier', 'admin', 'super_admin'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { patient_id, admission_id, due_date, subtotal, tax = 0, discount = 0, notes, items } = req.body;
    const total_amount = parseFloat(subtotal) + parseFloat(tax) - parseFloat(discount);

    const result = await client.query(
      `INSERT INTO invoices (patient_id, admission_id, due_date, subtotal, tax, discount, total_amount, notes, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending') RETURNING *`,
      [patient_id, admission_id || null, due_date || null, subtotal, tax, discount, total_amount, notes || null]
    );

    // Create invoice items if provided
    if (items && Array.isArray(items) && items.length > 0) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const desc = item.service || item.description || 'Registration Service';
        const qty = parseInt(item.quantity, 10) || 1;
        const price = parseFloat(item.unit_price) || 0;
        const srcId = item.source_id || (result.rows[0].id * 10000 + i + 1);

        await client.query(
          `INSERT INTO invoice_items 
             (invoice_id, patient_id, description, quantity, unit_price, source_type, source_id)
           VALUES ($1, $2, $3, $4, $5, 'other', $6)`,
          [result.rows[0].id, patient_id, desc, qty, price, srcId]
        );
      }
    }

    await client.query('COMMIT');

    res.status(201).json({ success: true, data: { invoice: result.rows[0] } });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating invoice:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally {
    client.release();
  }
});

// PUT update invoice
router.put('/:id', authenticate, authorize('admin', 'cashier', 'super_admin', 'receptionist'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { subtotal, tax, discount, status, notes, due_date, intake_pathway, waiver_reason } = req.body;
    const total_amount = subtotal && (parseFloat(subtotal) + parseFloat(tax || 0) - parseFloat(discount || 0));

    const isWaiver = (intake_pathway === 'cbhi' || (notes && String(notes).toLowerCase().includes('cbhi')) || (notes && String(notes).toLowerCase().includes('waiver')));
    const waiverReasonText = waiver_reason || (isWaiver ? 'CBHI Membership Card Verified' : null);
    const waivedBy = isWaiver ? req.user.id : null;
    const waivedAt = isWaiver ? new Date() : null;

    const result = await client.query(
      `UPDATE invoices SET 
        subtotal = COALESCE($1, subtotal),
        tax = COALESCE($2, tax),
        discount = COALESCE($3, discount),
        total_amount = COALESCE($4, total_amount),
        status = COALESCE($5, status),
        notes = COALESCE($6, notes),
        due_date = COALESCE($7, due_date),
        intake_pathway = COALESCE($8, intake_pathway),
        waiver_reason = COALESCE($9, waiver_reason),
        waived_by = COALESCE($10, waived_by),
        waived_at = COALESCE($11, waived_at),
        updated_at = NOW()
       WHERE id = $12 RETURNING *`,
      [subtotal || null, tax || null, discount || null, total_amount || null, status || null, notes || null, due_date || null,
       intake_pathway || (isWaiver ? 'cbhi' : null), waiverReasonText, waivedBy, waivedAt, req.params.id]
    );

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const updatedInvoice = result.rows[0];

    // If waived or paid, automatically advance linked encounter to waiting_for_triage if currently registered
    if ((updatedInvoice.status === 'paid' || updatedInvoice.status === 'waived') && updatedInvoice.encounter_id) {
      const enc = await client.query('SELECT id, status FROM patient_encounters WHERE id = $1', [updatedInvoice.encounter_id]);
      if (enc.rows.length && (String(enc.rows[0].status).toLowerCase() === 'registered' || !enc.rows[0].status)) {
        const newBillingStatus = isWaiver ? 'waived' : 'paid';
        await client.query(
          `UPDATE patient_encounters SET status = 'waiting_for_triage', billing_status = $1, updated_at = NOW() WHERE id = $2`,
          [newBillingStatus, updatedInvoice.encounter_id]
        );
        await client.query(
          `INSERT INTO workflow_status_history (entity_type, entity_id, from_status, to_status, changed_by, notes)
           VALUES ('encounter', $1, 'registered', 'waiting_for_triage', $2, $3)`,
          [updatedInvoice.encounter_id, req.user.id, isWaiver ? 'CBHI fee waiver approved; automatically authorized for Triage' : 'Registration invoice settled; authorized for Triage']
        );
      }
    }

    await client.query('COMMIT');
    res.json({ success: true, data: { invoice: updatedInvoice } });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error updating invoice:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally {
    client.release();
  }
});

// DELETE invoice — blocked to preserve financial accountability and audit history
router.delete('/:id', authenticate, authorize('admin', 'super_admin'), async (req, res) => {
  return res.status(405).json({
    success: false,
    message: 'Invoices are permanent financial records and cannot be deleted. Cancel or void unpaid invoices instead.'
  });
});

module.exports = router;
