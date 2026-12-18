import { query } from '../config/db.js';

const formatSqlValue = (val) => {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (val instanceof Date) return `'${val.toISOString().replace(/'/g, "''")}'`;
  if (Buffer.isBuffer(val)) return `'\\x${val.toString('hex')}'`;
  if (typeof val === 'object') {
    return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
};

// @desc    Export full database snapshot for Admin off-site backup (JSON or SQL)
// @route   GET /api/reports/database-backup?format=json|sql
// @access  Protected (Admin only)
export const exportDatabaseBackup = async (req, res, next) => {
  try {
    const format = String(req.query.format || 'json').toLowerCase() === 'sql' ? 'sql' : 'json';
    const tablesRes = await query(
      `SELECT tablename
       FROM pg_tables
       WHERE schemaname = 'public'
       ORDER BY tablename ASC`
    );
    const tableNames = tablesRes.rows.map((r) => r.tablename);

    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const tablesData = {};
    let totalRows = 0;

    for (const tableName of tableNames) {
      const safeIdent = `"${String(tableName).replace(/"/g, '""')}"`;
      const rowsRes = await query(`SELECT * FROM ${safeIdent}`);
      tablesData[tableName] = rowsRes.rows;
      totalRows += rowsRes.rows.length;
    }

    // Best-effort audit log entry
    try {
      await query(
        `INSERT INTO audit_logs (user_id, action, entity_type, details, ip_address)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          req.user?.id || null,
          'DATABASE_BACKUP_EXPORT',
          'database',
          JSON.stringify({ format, total_tables: tableNames.length, total_rows: totalRows }),
          req.ip || null,
        ]
      );
    } catch {
      // Non-blocking if audit_logs schema differs
    }

    if (format === 'sql') {
      const lines = [
        '-- UC-METC Multipurpose Cooperative Database Backup',
        `-- Exported At: ${now.toISOString()}`,
        `-- Exported By: ${req.user?.username || req.user?.email || 'admin'}`,
        `-- Tables: ${tableNames.length} | Total Rows: ${totalRows}`,
        '',
        'BEGIN;',
        '',
      ];

      for (const tableName of tableNames) {
        const rows = tablesData[tableName];
        if (!rows || rows.length === 0) continue;
        const safeTable = `"${String(tableName).replace(/"/g, '""')}"`;
        const cols = Object.keys(rows[0]);
        const colList = cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(', ');

        lines.push(`-- Table: ${tableName} (${rows.length} rows)`);
        for (const row of rows) {
          const vals = cols.map((c) => formatSqlValue(row[c])).join(', ');
          lines.push(`INSERT INTO ${safeTable} (${colList}) VALUES (${vals}) ON CONFLICT DO NOTHING;`);
        }
        lines.push('');
      }

      lines.push('COMMIT;');
      const sqlPayload = lines.join('\n');

      res.setHeader('Content-Type', 'application/sql; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="uc-coop-backup-${stamp}.sql"`);
      return res.status(200).send(sqlPayload);
    }

    const jsonPayload = {
      exported_at: now.toISOString(),
      exported_by: req.user?.username || req.user?.email || 'admin',
      format: 'json',
      total_tables: tableNames.length,
      total_rows: totalRows,
      tables: tablesData,
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="uc-coop-backup-${stamp}.json"`);
    return res.status(200).send(JSON.stringify(jsonPayload, null, 2));
  } catch (error) {
    next(error);
  }
};
