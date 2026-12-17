const pool = require('../config/database');
const { sendSuccess, sendError, handleAsync } = require('../utils/response');

const getPublicDoctors = handleAsync(async (req, res) => {
  const result = await pool.query(
    `SELECT d.id, d.first_name, d.last_name, d.specialization,
            d.qualification, d.experience_years, d.is_available,
            d.department_id, dep.name AS department_name,
            (u.profile_photo IS NOT NULL) AS has_profile_photo
     FROM doctors d
     LEFT JOIN departments dep ON dep.id = d.department_id
     LEFT JOIN users u ON u.id = d.user_id
     ORDER BY d.is_available DESC, d.experience_years DESC NULLS LAST, d.id ASC`
  );
  sendSuccess(res, { doctors: result.rows });
});

const getPublicDoctorPhoto = handleAsync(async (req, res) => {
  const doctorId = Number(req.params.id);
  if (!Number.isInteger(doctorId) || doctorId < 1) {
    return sendError(res, 'Invalid doctor ID', 400);
  }
  const result = await pool.query(
    `SELECT u.profile_photo, u.profile_photo_mime_type
     FROM doctors d
     JOIN users u ON u.id = d.user_id
     WHERE d.id = $1`,
    [doctorId]
  );
  if (!result.rows.length || !result.rows[0].profile_photo) {
    return sendError(res, 'Doctor photo not found', 404);
  }
  res.set({
    'Content-Type': result.rows[0].profile_photo_mime_type || 'image/jpeg',
    'Cache-Control': 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff'
  });
  res.send(result.rows[0].profile_photo);
});

const getAllDoctors = handleAsync(async (req, res) => {
  const { departmentId, specialization, isAvailable } = req.query;

  let query = `
    SELECT d.*, dep.name AS department_name
    FROM doctors d
    LEFT JOIN departments dep ON dep.id = d.department_id
    WHERE 1=1
  `;
  const params = [];
  let paramCount = 0;

  if (departmentId) {
    paramCount++;
    query += ` AND d.department_id = $${paramCount}`;
    params.push(departmentId);
  }

  if (specialization) {
    paramCount++;
    query += ` AND d.specialization ILIKE $${paramCount}`;
    params.push(`%${specialization}%`);
  }

  if (isAvailable !== undefined) {
    paramCount++;
    query += ` AND d.is_available = $${paramCount}`;
    params.push(isAvailable === 'true');
  }

  query += ' ORDER BY d.id ASC';

  const result = await pool.query(query, params);
  sendSuccess(res, { doctors: result.rows });
});

const getDoctorById = handleAsync(async (req, res) => {
  const { id } = req.params;

  const result = await pool.query(
    'SELECT * FROM doctors WHERE id = $1',
    [id]
  );

  if (result.rows.length === 0) {
    return sendError(res, 'Doctor not found', 404);
  }

  sendSuccess(res, result.rows[0]);
});

const createDoctor = handleAsync(async (req, res) => {
  const {
    firstName, lastName, specialization, phone, email,
    departmentId, licenseNumber, qualification, experienceYears, consultationFee
  } = req.body;

  const result = await pool.query(
    `INSERT INTO doctors (first_name, last_name, specialization, phone, email, department_id, license_number, qualification, experience_years, consultation_fee)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [firstName, lastName, specialization, phone, email, departmentId, licenseNumber, qualification, experienceYears, consultationFee]
  );

  sendSuccess(res, result.rows[0], 'Doctor created successfully', 201);
});

// Helper: convert camelCase keys to snake_case for SQL
const toSnakeCase = (obj) => {
  const result = {};
  for (const key in obj) {
    const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
    result[snakeKey] = obj[key];
  }
  return result;
};

const updateDoctor = handleAsync(async (req, res) => {
  const { id } = req.params;
  // Convert camelCase body keys to snake_case to match DB column names
  const updates = toSnakeCase(req.body);

  if (Object.keys(updates).length === 0) {
    return sendError(res, 'No fields provided for update', 400);
  }

  const setClause = Object.keys(updates)
    .map((key, index) => `${key} = $${index + 2}`)
    .join(', ');

  const values = [id, ...Object.values(updates)];

  const result = await pool.query(
    `UPDATE doctors SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
    values
  );

  if (result.rows.length === 0) {
    return sendError(res, 'Doctor not found', 404);
  }

  sendSuccess(res, result.rows[0], 'Doctor updated successfully');
});

const deleteDoctor = handleAsync(async (req, res) => {
  const { id } = req.params;

  const result = await pool.query(
    'DELETE FROM doctors WHERE id = $1 RETURNING *',
    [id]
  );

  if (result.rows.length === 0) {
    return sendError(res, 'Doctor not found', 404);
  }

  sendSuccess(res, null, 'Doctor deleted successfully');
});

const getDoctorSchedule = handleAsync(async (req, res) => {
  const { id } = req.params;
  const { startDate, endDate } = req.query;

  const result = await pool.query(
    `SELECT * FROM appointments 
     WHERE doctor_id = $1 AND appointment_date BETWEEN $2 AND $3
     ORDER BY appointment_date`,
    [id, startDate, endDate]
  );

  sendSuccess(res, { schedule: result.rows });
});

module.exports = {
  getPublicDoctors,
  getPublicDoctorPhoto,
  getAllDoctors,
  getDoctorById,
  createDoctor,
  updateDoctor,
  deleteDoctor,
  getDoctorSchedule
};
