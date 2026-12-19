const pool = require('../config/database');

/**
 * Safely write a structured entry into audit_logs.
 * Sets res.locals.auditLogged = true when res is provided so the global
 * auditLog middleware does not emit a duplicate row for the same request.
 */
async function writeAuditLog({
  db = pool,
  req = null,
  res = null,
  userId = null,
  action,
  entityType,
  entityId = null,
  oldValues = null,
  newValues = null
}) {
  try {
    const effectiveUserId = userId ?? req?.user?.id ?? null;
    if (!effectiveUserId || !action || !entityType) return;

    const ipAddress = req ? (req.ip || req.connection?.remoteAddress || null) : null;
    const userAgent = req && typeof req.get === 'function' ? req.get('user-agent') : null;
    const parsedEntityId = entityId !== null && entityId !== undefined && Number.isFinite(Number(entityId))
      ? Number(entityId)
      : null;

    await db.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        effectiveUserId,
        action,
        entityType,
        parsedEntityId,
        oldValues ? JSON.stringify(oldValues) : null,
        newValues ? JSON.stringify(newValues) : null,
        ipAddress,
        userAgent
      ]
    );

    if (res && res.locals) {
      res.locals.auditLogged = true;
    }
  } catch (err) {
    console.error('Audit log write error:', err.message);
  }
}

module.exports = { writeAuditLog };
