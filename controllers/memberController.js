import pool, { query } from '../config/db.js';
import bcrypt from 'bcryptjs';
import { exportToExcel } from '../services/reportExporter.js';
import { generateNextMemberNo } from '../utils/memberIdGenerator.js';

// One-time safe migration: move existing 'approved' members to 'pending' (Pending Review) once per database
(async () => {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS system_one_time_migrations (
        name VARCHAR(120) PRIMARY KEY,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const ins = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('reset_approved_members_to_pending_20261119')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (ins.rowCount > 0) {
      await query(
        `UPDATE members
         SET status = 'pending',
             is_verified = false,
             updated_at = CURRENT_TIMESTAMP
         WHERE LOWER(COALESCE(status, '')) = 'approved'`
      );
    }

    // One-time safe migration: allow 'withdrawn' and 'dormant' statuses in members_status_check constraint
    const withdrawnMig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('allow_withdrawn_member_status_20261120')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (withdrawnMig.rowCount > 0) {
      await query(`ALTER TABLE members DROP CONSTRAINT IF EXISTS members_status_check`);
      await query(`
        ALTER TABLE members
        ADD CONSTRAINT members_status_check
        CHECK (status IN ('active', 'dormant', 'withdrawn', 'suspended', 'inactive', 'pending', 'approved', 'disapproved'))
      `);
    }

    const dormantMig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('allow_dormant_member_status_20261123')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (dormantMig.rowCount > 0) {
      await query(`ALTER TABLE members DROP CONSTRAINT IF EXISTS members_status_check`);
      await query(`
        ALTER TABLE members
        ADD CONSTRAINT members_status_check
        CHECK (status IN ('active', 'dormant', 'withdrawn', 'suspended', 'inactive', 'pending', 'approved', 'disapproved'))
      `);
    }

    // One-time safe migration: mark Dormant members from the imported roster Excel sheet
    const dormantSeedMig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('mark_dormant_members_from_excel_20261123')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (dormantSeedMig.rowCount > 0) {
      const dormantTargets = [
        { ln: 'tan', fn: 'rosielyn' },
        { ln: 'aban', fn: 'lurina' },
        { ln: 'pahamutang', fn: 'danilo' },
        { ln: 'abella', fn: 'malcom' },
        { ln: 'yu', fn: 'wellington' },
        { ln: 'mata', fn: 'angel' },
        { ln: 'miñoza', fn: 'hanna marie' },
        { ln: 'minoza', fn: 'hanna marie' },
        { ln: 'egay', fn: 'alvin carlos' },
        { ln: 'kahulugan', fn: 'benjamin' },
        { ln: 'cornejo', fn: 'mary margaret' },
        { ln: 'ancheta', fn: 'rebecca' },
        { ln: 'brizo', fn: 'samantha' },
        { ln: 'diaz', fn: 'henry' },
        { ln: 'polistico', fn: 'dave' }
      ];
      for (const dt of dormantTargets) {
        await query(
          `UPDATE members
           SET status = 'dormant', is_verified = false, updated_at = CURRENT_TIMESTAMP
           WHERE LOWER(TRIM(last_name)) = $1
             AND (LOWER(TRIM(first_name)) = $2 OR LOWER(TRIM(first_name)) LIKE $3)
             AND status <> 'withdrawn'`,
          [dt.ln, dt.fn, `${dt.fn}%`]
        );
      }
      // 2014-015 Alberto Felisilda (distinct from 2025-261 Alberto Jr. Felisilda who is Active)
      await query(
        `UPDATE members
         SET status = 'dormant', is_verified = false, updated_at = CURRENT_TIMESTAMP
         WHERE member_no = '2014-015'
           AND LOWER(TRIM(last_name)) = 'felisilda'
           AND status <> 'withdrawn'`
      );
    }

    // One-time safe migration: merge known duplicate/placeholder member rows into official profiles
    const mergeMig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('merge_duplicate_members_20261120')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (mergeMig.rowCount > 0) {
      const mClient = await pool.connect();
      try {
        await mClient.query('BEGIN');
        const mergeMember = async (dupId, dupUserId, targetId) => {
          await mClient.query('UPDATE loans SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await mClient.query('UPDATE share_capital_transactions SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await mClient.query('UPDATE collections SET member_id = $1::text WHERE member_id = $2::text', [targetId, dupId]);
          await mClient.query('UPDATE fixed_deposits SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await mClient.query('UPDATE investments SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await mClient.query('UPDATE appointments SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await mClient.query('DELETE FROM members WHERE id = $1', [dupId]);
          if (dupUserId) {
            await mClient.query("DELETE FROM users WHERE id = $1 AND role = 'member' AND id NOT IN (SELECT user_id FROM members WHERE user_id IS NOT NULL)", [dupUserId]);
          }
        };

        const idPairs = [
          ['2026-19', '2025-227'], ['2026-75', '2014-053'], ['2026-107', '2023-159'],
          ['2026-199', '2025-238'], ['2026-202', '2026-283'], ['2026-204', '2014-017'],
          ['2026-188', '2016-093'], ['2026-165', '2019-114'], ['2026-166', '2023-167'],
          ['2026-215', '2026-309']
        ];
        for (const [dupNo, targetNo] of idPairs) {
          const d = await mClient.query('SELECT id, user_id FROM members WHERE member_no = $1', [dupNo]);
          const t = await mClient.query('SELECT id FROM members WHERE member_no = $1', [targetNo]);
          if (d.rowCount === 1 && t.rowCount === 1 && d.rows[0].id !== t.rows[0].id) {
            await mergeMember(d.rows[0].id, d.rows[0].user_id, t.rows[0].id);
          }
        }

        const nullLastPairs = [
          ['EVARDO', '2018-106'], ['LABANDRIA', '2020-131'], ['CALISA', '2023-154'],
          ['DILUVIO', '2023-157'], ['LAGUS', '2023-163'], ['SARMIENTO', '2023-169'],
          ['DOLOJOL', '2014-036'], ['BENATIRO', '2024-184'], ['RAMOS', '2014-04'],
          ['MARTINEZ', '2014-012'], ['YU', '2016-088'], ['ESCARAN', '2016-091'],
          ['TIGLEY', '2019-127'], ['ASENSI', '2025-218'], ['Vilanoba', '2025-242'],
          ['ARIESGA', '2025-253'], ['ACABADO', '2026-288'], ['CONSTANTINO', '2026-301'],
          ['Miasco', '2014-022'], ['PABLE', '2014-063']
        ];
        for (const [lastName, targetNo] of nullLastPairs) {
          const d = await mClient.query('SELECT id, user_id FROM members WHERE member_no IS NULL AND LOWER(last_name) = LOWER($1)', [lastName]);
          const t = await mClient.query('SELECT id FROM members WHERE member_no = $1', [targetNo]);
          if (d.rowCount === 1 && t.rowCount === 1 && d.rows[0].id !== t.rows[0].id) {
            await mergeMember(d.rows[0].id, d.rows[0].user_id, t.rows[0].id);
          }
        }

        for (const cond of [
          "member_no IS NULL AND LOWER(last_name) = 'test' AND LOWER(first_name) = 'test'",
          "member_no = '2026-152' AND LOWER(last_name) = 'chevalier'"
        ]) {
          const d = await mClient.query(`SELECT id, user_id FROM members WHERE ${cond}`);
          if (d.rowCount === 1) {
            const l = await mClient.query('SELECT COUNT(*)::int AS c FROM loans WHERE member_id = $1', [d.rows[0].id]);
            if (l.rows[0].c === 0) {
              await mClient.query('DELETE FROM members WHERE id = $1', [d.rows[0].id]);
              if (d.rows[0].user_id) {
                await mClient.query("DELETE FROM users WHERE id = $1 AND role = 'member' AND id NOT IN (SELECT user_id FROM members WHERE user_id IS NOT NULL)", [d.rows[0].user_id]);
              }
            }
          }
        }
        await mClient.query('COMMIT');
      } catch (mergeErr) {
        await mClient.query('ROLLBACK');
        console.error('Duplicate member merge migration error:', mergeErr);
      } finally {
        mClient.release();
      }
    }

    // One-time safe migration: merge any remaining duplicate member rows sharing the same member_no & last_name
    const dedupeSameNoMig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('dedupe_same_member_no_20261123')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (dedupeSameNoMig.rowCount > 0) {
      const dClient = await pool.connect();
      try {
        await dClient.query('BEGIN');
        const dupGroups = await dClient.query(
          `SELECT TRIM(member_no) AS mno, LOWER(TRIM(last_name)) AS ln
           FROM members
           WHERE member_no IS NOT NULL AND TRIM(member_no) <> ''
           GROUP BY TRIM(member_no), LOWER(TRIM(last_name))
           HAVING COUNT(*) > 1`
        );
        for (const grp of dupGroups.rows) {
          const rowsRes = await dClient.query(
            `SELECT id, user_id
             FROM members
             WHERE TRIM(member_no) = $1 AND LOWER(TRIM(last_name)) = $2
             ORDER BY (CASE WHEN middle_name IS NOT NULL AND TRIM(middle_name) <> '' THEN 0 ELSE 1 END), id ASC`,
            [grp.mno, grp.ln]
          );
          if (rowsRes.rowCount > 1) {
            const targetId = rowsRes.rows[0].id;
            for (let i = 1; i < rowsRes.rows.length; i++) {
              const dupId = rowsRes.rows[i].id;
              const dupUserId = rowsRes.rows[i].user_id;
              await dClient.query('UPDATE loans SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
              await dClient.query('UPDATE share_capital_transactions SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
              await dClient.query('UPDATE collections SET member_id = $1::text WHERE member_id = $2::text', [targetId, dupId]);
              await dClient.query('UPDATE fixed_deposits SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
              await dClient.query('UPDATE investments SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
              await dClient.query('UPDATE appointments SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
              await dClient.query('DELETE FROM members WHERE id = $1', [dupId]);
              if (dupUserId) {
                await dClient.query("DELETE FROM users WHERE id = $1 AND role = 'member' AND id NOT IN (SELECT user_id FROM members WHERE user_id IS NOT NULL)", [dupUserId]);
              }
            }
          }
        }
        await dClient.query('COMMIT');
      } catch (dedupeErr) {
        await dClient.query('ROLLBACK');
        console.error('Same-member_no dedupe migration error:', dedupeErr);
      } finally {
        dClient.release();
      }
    }

    // One-time safe migration: blank member_no starting from 2026-282 onward
    const blankFrom282Mig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('blank_member_no_from_2026_282_20261205')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (blankFrom282Mig.rowCount > 0) {
      await query(
        `UPDATE members
         SET member_no = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE TRIM(member_no) ~ '^2026-[0-9]+$'
           AND SPLIT_PART(TRIM(member_no), '-', 2)::INT >= 282`
      );
    }

    // One-time safe migration: shift 2026-281+ forward by +1 and move Oaper from 2026-280 to 2026-281
    const shiftOaperMig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('shift_oaper_to_2026_281_and_bump_281_plus_20261205')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (shiftOaperMig.rowCount > 0) {
      const oClient = await pool.connect();
      try {
        await oClient.query('BEGIN');
        const toBump = await oClient.query(
          `SELECT id, member_no, SPLIT_PART(TRIM(member_no), '-', 2)::INT AS seq
           FROM members
           WHERE TRIM(member_no) ~ '^2026-[0-9]+$'
             AND SPLIT_PART(TRIM(member_no), '-', 2)::INT >= 281
           ORDER BY SPLIT_PART(TRIM(member_no), '-', 2)::INT DESC`
        );
        for (const row of toBump.rows) {
          const nextNo = `2026-${String(row.seq + 1).padStart(3, '0')}`;
          await oClient.query(
            'UPDATE members SET member_no = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [nextNo, row.id]
          );
        }
        await oClient.query(
          `UPDATE members
           SET member_no = '2026-281', updated_at = CURRENT_TIMESTAMP
           WHERE TRIM(member_no) = '2026-280'
             AND LOWER(TRIM(last_name)) = 'oaper'`
        );
        await oClient.query('COMMIT');
      } catch (oErr) {
        await oClient.query('ROLLBACK');
        console.error('Shift Oaper 2026-281 migration error:', oErr);
      } finally {
        oClient.release();
      }
    }

    // One-time safe migration: shift 2026-302+ member IDs backwards by 1 after Carnalna Constantino's duplicate 2026-301 was merged into 2021-136
    const shift301Mig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('shift_member_ids_after_2026_301_20261127')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (shift301Mig.rowCount > 0) {
      const sClient = await pool.connect();
      try {
        await sClient.query('BEGIN');
        const dup301 = await sClient.query(
          `SELECT id, user_id, first_name, last_name FROM members WHERE member_no = '2026-301' LIMIT 1`
        );
        const orig136 = await sClient.query(
          `SELECT id FROM members WHERE member_no = '2021-136' LIMIT 1`
        );
        if (
          dup301.rowCount === 1 &&
          orig136.rowCount === 1 &&
          dup301.rows[0].id !== orig136.rows[0].id &&
          /carnalna|constantino/i.test(`${dup301.rows[0].last_name || ''} ${dup301.rows[0].first_name || ''}`)
        ) {
          const dupId = dup301.rows[0].id;
          const dupUserId = dup301.rows[0].user_id;
          const targetId = orig136.rows[0].id;
          await sClient.query('UPDATE loans SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await sClient.query('UPDATE share_capital_transactions SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await sClient.query('UPDATE collections SET member_id = $1::text WHERE member_id = $2::text', [targetId, dupId]);
          await sClient.query('UPDATE fixed_deposits SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await sClient.query('UPDATE investments SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await sClient.query('UPDATE appointments SET member_id = $1 WHERE member_id = $2', [targetId, dupId]);
          await sClient.query('DELETE FROM members WHERE id = $1', [dupId]);
          if (dupUserId) {
            await sClient.query(
              "DELETE FROM users WHERE id = $1 AND role = 'member' AND id NOT IN (SELECT user_id FROM members WHERE user_id IS NOT NULL)",
              [dupUserId]
            );
          }
        }

        const still301 = await sClient.query(`SELECT id FROM members WHERE member_no = '2026-301' LIMIT 1`);
        if (still301.rowCount === 0) {
          const toShift = await sClient.query(`
            SELECT id, member_no, SPLIT_PART(member_no, '-', 2)::INT AS seq
            FROM members
            WHERE member_no ~ '^2026-[0-9]+$'
              AND SPLIT_PART(member_no, '-', 2)::INT >= 302
            ORDER BY SPLIT_PART(member_no, '-', 2)::INT ASC
            FOR UPDATE
          `);
          for (const row of toShift.rows) {
            const nextNo = `2026-${String(row.seq - 1).padStart(3, '0')}`;
            await sClient.query('UPDATE members SET member_no = $1 WHERE id = $2', [nextNo, row.id]);
          }
        }
        await sClient.query('COMMIT');
      } catch (shiftErr) {
        await sClient.query('ROLLBACK');
        console.error('Shift member_no after 2026-301 migration error:', shiftErr);
      } finally {
        sClient.release();
      }
    }

    // One-time safe migration: unlink official cooperative member profiles from staff/admin logins
    // so they receive a dedicated 'member' login account while keeping the staff/admin account separate
    const staffMemberMig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('provision_member_account_for_staff_members_20261120')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (staffMemberMig.rowCount > 0) {
      await query(
        `UPDATE members m
         SET user_id = NULL,
             updated_at = CURRENT_TIMESTAMP
         FROM users u
         WHERE m.user_id = u.id
           AND u.role IN ('staff', 'admin')
           AND m.member_no IS NOT NULL
           AND TRIM(m.member_no) != ''
           AND m.member_no NOT LIKE 'ADM-%'
           AND m.member_no NOT LIKE 'STF-%'`
      );
    }

    // One-time safe migration: restore Noemi Filomeno (2025-267) LAF 26-230 active balance (₱7,403.33 principal) and missing ₱15,000 Share Capital deposit (Invoice 2706 -> ₱30,000 total)
    const filomenoMig = await query(
      `INSERT INTO system_one_time_migrations (name)
       VALUES ('fix_filomeno_26_230_and_sc_v2_20261120')
       ON CONFLICT (name) DO NOTHING
       RETURNING name`
    );
    if (filomenoMig.rowCount > 0) {
      const fClient = await pool.connect();
      try {
        await fClient.query('BEGIN');
        const memRes = await fClient.query(`SELECT id FROM members WHERE member_no = '2025-267' LIMIT 1`);
        if (memRes.rowCount > 0) {
          const mid = memRes.rows[0].id;
          // 1. Fix LAF 26-230 (45,000, 6 terms, 11/28/2026 installment has ₱7,403.33 remaining principal)
          const loanRes = await fClient.query(
            `SELECT id FROM loans WHERE member_id = $1 AND laf_no = '26-230' LIMIT 1`,
            [mid]
          );
          if (loanRes.rowCount > 0) {
            const lid = loanRes.rows[0].id;
            await fClient.query(`UPDATE loans SET status = 'disbursed', updated_at = CURRENT_TIMESTAMP WHERE id = $1`, [lid]);
            // Remove duplicate 0-interest extra schedule rows if > 6 rows exist
            const schedRes = await fClient.query(
              `SELECT id, installment_number, interest_due FROM repayment_schedules WHERE loan_id = $1 ORDER BY installment_number ASC`,
              [lid]
            );
            if (schedRes.rowCount > 6) {
              const zeroIntIds = schedRes.rows.filter(r => parseFloat(r.interest_due) === 0).map(r => r.id);
              if (zeroIntIds.length > 0) {
                await fClient.query(`DELETE FROM loan_payment_allocations WHERE repayment_schedule_id = ANY($1::uuid[])`, [zeroIntIds]);
                await fClient.query(`DELETE FROM repayment_schedules WHERE id = ANY($1::uuid[])`, [zeroIntIds]);
              }
            }
            // Renumber remaining 6 schedules cleanly 1..6 and set #6 (11/28/2026) to partially_paid with ₱96.67 principal paid & ₱121.66 interest paid
            const remSched = await fClient.query(
              `SELECT id FROM repayment_schedules WHERE loan_id = $1 ORDER BY due_date ASC, installment_number ASC`,
              [lid]
            );
            for (let i = 0; i < remSched.rows.length; i++) {
              const sid = remSched.rows[i].id;
              if (i === remSched.rows.length - 1) {
                await fClient.query(
                  `UPDATE repayment_schedules
                   SET installment_number = $1,
                       principal_due = 7500.00,
                       interest_due = 155.00,
                       total_due = 7655.00,
                       principal_paid = 96.67,
                       interest_paid = 121.66,
                       status = 'partially_paid',
                       updated_at = CURRENT_TIMESTAMP
                   WHERE id = $2`,
                  [i + 1, sid]
                );
              } else {
                await fClient.query(
                  `UPDATE repayment_schedules SET installment_number = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
                  [i + 1, sid]
                );
              }
            }
          }

          // 2. Clean up any temporary 30,000 Row 30 entry and ensure Invoice 2706 (11/19/2026, ₱15,000.00) is recorded so total = ₱30,000.00
          await fClient.query(
            `DELETE FROM share_capital_transactions
             WHERE member_id = $1 AND remarks = 'Imported Share Capital deposit (Excel Row 30)'`,
            [mid]
          );
          const scExist = await fClient.query(
            `SELECT id FROM share_capital_transactions WHERE member_id = $1 AND (invoice_no = '2706' OR (amount = 15000.00 AND transaction_date::date = '2026-11-19')) LIMIT 1`,
            [mid]
          );
          if (scExist.rowCount === 0) {
            await fClient.query(
              `INSERT INTO share_capital_transactions (member_id, transaction_type, amount, balance_after, transaction_date, invoice_no, remarks, status)
               VALUES ($1, 'credit', 15000.00, 30000.00, '2026-11-19', '2706', 'Imported from Excel - LAF/Invoice: 2706', 'completed')`,
              [mid]
            );
          }
        }
        await fClient.query('COMMIT');
      } catch (fErr) {
        await fClient.query('ROLLBACK');
        console.error('Filomeno fix migration error:', fErr);
      } finally {
        fClient.release();
      }
    }

    // Auto-provision login accounts for any existing members who do not have a linked user account yet
    const unlinkedRes = await query(
      `SELECT id, first_name, last_name
       FROM members
       WHERE user_id IS NULL
       ORDER BY last_name, first_name`
    );
    if (unlinkedRes.rowCount > 0) {
      const existingUsersRes = await query('SELECT username FROM users');
      const existingUsernames = new Set(existingUsersRes.rows.map(r => String(r.username || '').toLowerCase()));
      const passwordHash = await bcrypt.hash('UCCoop@2026', 10);
      const cleanPart = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanFirstPart = (s) => {
        if (!s) return '';
        const parts = s.trim().split(/\s+/);
        const mainFirst = parts.filter(p => !p.match(/^[A-Za-z]\.?$/)).join('') || parts[0];
        return cleanPart(mainFirst);
      };

      for (const m of unlinkedRes.rows) {
        const baseFirst = cleanFirstPart(m.first_name) || 'member';
        const baseLast = cleanPart(m.last_name) || 'user';
        const baseUsername = `${baseFirst}.${baseLast}`;
        let username = baseUsername;
        let suffix = 1;
        while (existingUsernames.has(username)) {
          suffix++;
          username = `${baseUsername}${suffix}`;
        }
        existingUsernames.add(username);
        const userRes = await query(
          `INSERT INTO users (username, password_hash, role)
           VALUES ($1, $2, 'member')
           RETURNING id`,
          [username, passwordHash]
        );
        if (userRes.rows[0]?.id) {
          await query(
            `UPDATE members SET user_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND user_id IS NULL`,
            [userRes.rows[0].id, m.id]
          );
        }
      }
    }
  } catch (err) {
    console.error('One-time member status migration failed:', err.message);
  }
})();

// @desc    Create a new member profile
// @route   POST /api/members
// @access  Protected (Admin, Manager)
export const createMember = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { member_no, first_name, last_name, middle_name, age, email, phone, address, date_of_birth, gender, civil_status, tin, title, status, user_id, is_verified, membership_type } = req.body;

    if (!first_name || !last_name) {
      return res.status(400).json({
        success: false,
        error: { message: 'First name and last name are required.' }
      });
    }

    if (membership_type && !['Regular', 'Associate'].includes(membership_type)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid membership type. Must be Regular or Associate.' }
      });
    }

    if (gender && !['Male', 'Female'].includes(gender)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid gender option. Must be Male or Female.' }
      });
    }

    if (civil_status && !['Single', 'Married', 'Widowed', 'Separated', 'Divorced'].includes(civil_status)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid civil status option.' }
      });
    }

    let computedAge = age ? parseInt(age, 10) : null;
    if (!computedAge && date_of_birth) {
      const birthDate = new Date(date_of_birth);
      const today = new Date();
      let calculated = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        calculated--;
      }
      if (!isNaN(calculated) && calculated >= 0) {
        computedAge = calculated;
      }
    }

    // Start Transaction
    await client.query('BEGIN');

    let assignedUserId = user_id || null;
    let provisionedUsername = null;

    // Auto-provision user login account if no existing user_id is linked
    if (!assignedUserId) {
      const cleanFirst = first_name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanLast = last_name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      let baseUsername = `${cleanFirst}.${cleanLast}` || `user${Date.now()}`;
      let candidateUsername = baseUsername;
      let counter = 1;

      while (true) {
        const checkUserRes = await client.query(`SELECT id FROM users WHERE username = $1`, [candidateUsername]);
        if (checkUserRes.rows.length === 0) {
          break;
        }
        candidateUsername = `${baseUsername}${counter}`;
        counter++;
      }

      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash('UCCoop@2026', salt);

      const createUserRes = await client.query(
        `INSERT INTO users (username, password_hash, role) VALUES ($1, $2, 'member') RETURNING id`,
        [candidateUsername, passwordHash]
      );
      assignedUserId = createUserRes.rows[0].id;
      provisionedUsername = candidateUsername;
    }

    // Use provided Member ID if supplied, otherwise generate atomic sequential Member ID (YYYY-N)
    const customMemberNo = member_no ? String(member_no).trim() : '';
    let memberNo = customMemberNo;
    if (customMemberNo) {
      const existingNo = await client.query('SELECT id FROM members WHERE member_no = $1 LIMIT 1', [customMemberNo]);
      if (existingNo.rowCount > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          success: false,
          error: { message: `Member ID "${customMemberNo}" is already assigned to another member.` }
        });
      }
    } else {
      memberNo = await generateNextMemberNo(client, new Date().getFullYear());
    }

    // 1. Insert Member
    const insertMemberQuery = `
      INSERT INTO members (member_no, first_name, last_name, middle_name, age, email, phone, address, date_of_birth, gender, civil_status, tin, title, status, user_id, membership_type)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *
    `;
    const memberResult = await client.query(insertMemberQuery, [
      memberNo,
      first_name.trim(),
      last_name.trim(),
      middle_name?.trim() || null,
      computedAge,
      email?.toLowerCase() || null,
      phone?.trim() || null,
      address?.trim() || null,
      date_of_birth || null,
      gender || null,
      civil_status || null,
      tin?.trim() || null,
      title?.trim() || null,
      status || 'active',
      assignedUserId,
      membership_type || 'Regular'
    ]);

    const newMember = memberResult.rows[0];

    // 2. Log initial status
    const insertLogQuery = `
      INSERT INTO member_status_logs (member_id, previous_status, new_status, changed_by, remarks)
      VALUES ($1, $2, $3, $4, $5)
    `;
    await client.query(insertLogQuery, [
      newMember.id,
      null,
      newMember.status,
      req.user.id,
      'Member profile created.'
    ]);

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      data: newMember,
      provisioned_account: provisionedUsername ? {
        username: provisionedUsername,
        default_password: 'UCCoop@2026'
      } : null
    });
  } catch (error) {
    await client.query('ROLLBACK');
    // Handle unique constraint violation on email
    if (error.code === '23505') {
      return res.status(400).json({
        success: false,
        error: { message: 'A member with this email or user link already exists.' }
      });
    }
    next(error);
  } finally {
    client.release();
  }
};

// @desc    Get all member profiles (with filtering, search, & sorting)
// @route   GET /api/members
// @access  Protected (Admin, Manager)
export const getAllMembers = async (req, res, next) => {
  try {
    const { search, status, sortBy, membership_type } = req.query;

    let queryText = `
      SELECT 
        m.*, 
        u.profile_picture_url,
        u.role AS user_role,
        COALESCE((
          SELECT sct.balance_after 
          FROM share_capital_transactions sct 
          WHERE sct.member_id = m.id AND sct.status = 'completed' 
          ORDER BY sct.transaction_date DESC LIMIT 1
        ), 0) AS share_capital_balance,
        COALESCE((
          SELECT SUM(l.principal_amount) 
          FROM loans l 
          WHERE l.member_id = m.id AND l.status IN ('disbursed', 'active')
        ), 0) AS total_loans_taken,
        COALESCE((
          SELECT COUNT(*) 
          FROM loans l 
          WHERE l.member_id = m.id AND l.status IN ('disbursed', 'active')
        ), 0) AS active_loans_count,
        COALESCE((
          SELECT json_agg(json_build_object(
            'loan_id', l.id,
            'status', l.status,
            'product_name', COALESCE(lp.name, 'N/A'),
            'principal_amount', l.principal_amount
          ) ORDER BY 
            CASE WHEN l.status IN ('disbursed', 'active') THEN 1 WHEN l.status = 'pending_approval' THEN 2 ELSE 3 END,
            l.created_at DESC)
          FROM loans l
          LEFT JOIN loan_products lp ON l.loan_product_id = lp.id
          WHERE l.member_id = m.id AND l.status IN ('disbursed', 'active', 'pending_approval', 'defaulted')
        ), '[]'::json) AS member_loans
      FROM members m
      LEFT JOIN users u ON m.user_id = u.id
      WHERE 1=1
        AND (m.member_no IS NULL OR (m.member_no NOT LIKE 'ADM-%' AND m.member_no NOT LIKE 'STF-%'))
        AND (
          u.role IS NULL
          OR u.role = 'member'
          OR (m.member_no IS NOT NULL AND m.member_no != '' AND m.member_no NOT LIKE 'ADM-%' AND m.member_no NOT LIKE 'STF-%')
        )
    `;
    const queryParams = [];
    let paramIndex = 1;

    if (status) {
      queryText += ` AND m.status = $${paramIndex}`;
      queryParams.push(status);
      paramIndex++;
    }

    if (membership_type) {
      queryText += ` AND m.membership_type = $${paramIndex}`;
      queryParams.push(membership_type);
      paramIndex++;
    }

    if (search) {
      queryText += ` AND (
        COALESCE(m.member_no, '') ILIKE $${paramIndex} OR
        m.first_name ILIKE $${paramIndex} OR 
        m.last_name ILIKE $${paramIndex} OR 
        COALESCE(m.middle_name, '') ILIKE $${paramIndex} OR
        COALESCE(m.email, '') ILIKE $${paramIndex} OR
        COALESCE(m.phone, '') ILIKE $${paramIndex} OR
        COALESCE(m.gender, '') ILIKE $${paramIndex} OR
        COALESCE(m.civil_status, '') ILIKE $${paramIndex} OR
        COALESCE(m.membership_type, '') ILIKE $${paramIndex}
      )`;
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    // Dynamic sorting
    switch (sortBy) {
      case 'name_desc':
      case 'name_z_a':
        queryText += ' ORDER BY m.last_name DESC, m.first_name DESC';
        break;
      case 'age_asc':
        queryText += ' ORDER BY COALESCE(m.age, 999) ASC, m.last_name ASC';
        break;
      case 'age_desc':
        queryText += ' ORDER BY COALESCE(m.age, 0) DESC, m.last_name ASC';
        break;
      case 'created_at_asc':
      case 'oldest':
        queryText += ' ORDER BY m.created_at ASC';
        break;
      case 'created_at_desc':
      case 'newest':
        queryText += ' ORDER BY m.created_at DESC';
        break;
      case 'status':
        queryText += " ORDER BY CASE WHEN m.status = 'active' THEN 1 WHEN m.status = 'suspended' THEN 2 ELSE 3 END, m.last_name ASC";
        break;
      case 'updated_at_desc':
      case 'updated':
        queryText += ' ORDER BY m.updated_at DESC';
        break;
      case 'name_asc':
      case 'name_a_z':
        queryText += ' ORDER BY m.last_name ASC, m.first_name ASC';
        break;
      case 'member_no_desc':
        queryText += ` ORDER BY
          CASE WHEN TRIM(m.member_no) ~ '^[0-9]+-[0-9]+$' THEN 0 ELSE 1 END ASC,
          CASE WHEN TRIM(m.member_no) ~ '^[0-9]+-[0-9]+$' THEN SPLIT_PART(TRIM(m.member_no), '-', 2)::INT ELSE 0 END DESC,
          CASE WHEN TRIM(m.member_no) ~ '^[0-9]+-[0-9]+$' THEN SPLIT_PART(TRIM(m.member_no), '-', 1)::INT ELSE 0 END DESC,
          TRIM(m.member_no) DESC NULLS LAST,
          m.last_name ASC`;
        break;
      case 'member_no_asc':
      default:
        queryText += ` ORDER BY
          CASE WHEN TRIM(m.member_no) ~ '^[0-9]+-[0-9]+$' THEN 0 ELSE 1 END ASC,
          CASE WHEN TRIM(m.member_no) ~ '^[0-9]+-[0-9]+$' THEN SPLIT_PART(TRIM(m.member_no), '-', 2)::INT ELSE 999999 END ASC,
          CASE WHEN TRIM(m.member_no) ~ '^[0-9]+-[0-9]+$' THEN SPLIT_PART(TRIM(m.member_no), '-', 1)::INT ELSE 9999 END ASC,
          TRIM(m.member_no) ASC NULLS LAST,
          m.last_name ASC`;
        break;
    }

    const result = await query(queryText, queryParams);

    res.status(200).json({
      success: true,
      count: result.rowCount,
      data: result.rows
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single member profile by ID (including status history logs)
// @route   GET /api/members/:id
// @access  Protected (Admin, Manager, Member-Owner)
export const getMemberById = async (req, res, next) => {
  try {
    const { id } = req.params;

    // RBAC check: Members can only see their own profile
    if (req.user.role === 'member') {
      const ownMemberCheck = await query('SELECT id FROM members WHERE user_id = $1', [req.user.id]);
      if (ownMemberCheck.rowCount === 0 || ownMemberCheck.rows[0].id !== id) {
        return res.status(403).json({
          success: false,
          error: { message: 'You are not authorized to view this profile.' }
        });
      }
    }

    // Fetch member
    const memberResult = await query(
      `SELECT m.*, u.profile_picture_url 
       FROM members m 
       LEFT JOIN users u ON m.user_id = u.id 
       WHERE m.id = $1`,
      [id]
    );
    if (memberResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Member not found.' }
      });
    }

    const member = memberResult.rows[0];

    // Fetch status change logs (with names of users who made the changes)
    const logsResult = await query(
      `SELECT l.*, u.username as changed_by_username 
       FROM member_status_logs l
       LEFT JOIN users u ON l.changed_by = u.id
       WHERE l.member_id = $1 
       ORDER BY l.changed_at DESC`,
      [id]
    );

    res.status(200).json({
      success: true,
      data: {
        ...member,
        status_history: logsResult.rows
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update member profile details
// @route   PUT /api/members/:id
// @access  Protected (Admin, Manager)
let memberNoUniqueDropped = false;
async function ensureMemberNoAllowsManualArrange() {
  if (memberNoUniqueDropped) return;
  await query(`
    DO $$
    DECLARE
      r RECORD;
    BEGIN
      FOR r IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'members'::regclass
          AND contype = 'u'
          AND pg_get_constraintdef(oid) ILIKE '%member_no%'
      LOOP
        EXECUTE format('ALTER TABLE members DROP CONSTRAINT IF EXISTS %I', r.conname);
      END LOOP;
      FOR r IN
        SELECT indexname
        FROM pg_indexes
        WHERE tablename = 'members'
          AND indexdef ILIKE 'CREATE UNIQUE INDEX%'
          AND indexdef ILIKE '%member_no%'
      LOOP
        EXECUTE format('DROP INDEX IF EXISTS %I', r.indexname);
      END LOOP;
    END $$;
  `);
  memberNoUniqueDropped = true;
}

export const updateMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { member_no, first_name, last_name, middle_name, age, email, phone, address, date_of_birth, gender, civil_status, tin, title, is_verified, membership_type, join_date, created_at, shift_following_ids } = req.body;

    if (!first_name || !last_name) {
      return res.status(400).json({
        success: false,
        error: { message: 'First name and last name are required.' }
      });
    }

    if (membership_type && !['Regular', 'Associate'].includes(membership_type)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid membership type. Must be Regular or Associate.' }
      });
    }

    if (gender && !['Male', 'Female'].includes(gender)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid gender option. Must be Male or Female.' }
      });
    }

    if (civil_status && !['Single', 'Married', 'Widowed', 'Separated', 'Divorced'].includes(civil_status)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid civil status option.' }
      });
    }

    let computedAge = age ? parseInt(age, 10) : null;
    if (!computedAge && date_of_birth) {
      const birthDate = new Date(date_of_birth);
      const today = new Date();
      let calculated = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        calculated--;
      }
      if (!isNaN(calculated) && calculated >= 0) {
        computedAge = calculated;
      }
    }

    const isVerifiedVal = is_verified !== undefined ? !!is_verified : undefined;
    const memberNoVal = member_no !== undefined ? (member_no?.trim() || null) : undefined;
    if (memberNoVal !== undefined) {
      await ensureMemberNoAllowsManualArrange();
    }
    const rawJoinDate = join_date || created_at;
    let joinDateVal = null;
    if (rawJoinDate) {
      const parsedJoin = new Date(rawJoinDate);
      if (isNaN(parsedJoin.getTime())) {
        return res.status(400).json({
          success: false,
          error: { message: 'Invalid join date format.' }
        });
      }
      joinDateVal = parsedJoin.toISOString();
    }

    let updateQuery;
    let queryParams;
    if (isVerifiedVal !== undefined) {
      updateQuery = `
        UPDATE members
        SET first_name = $1, last_name = $2, middle_name = $3, age = $4, email = $5, phone = $6, address = $7, date_of_birth = $8, gender = $9, civil_status = $10, tin = $11, title = $12, is_verified = $13,
            membership_type = COALESCE($14, membership_type),
            member_no = COALESCE($15, member_no),
            created_at = COALESCE($16::timestamptz, created_at),
            status = (CASE WHEN $13 = true AND status = 'pending' THEN 'approved' ELSE status END),
            profile_completed = (CASE WHEN $13 = true THEN true ELSE profile_completed END),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $17
        RETURNING *
      `;
      queryParams = [
        first_name.trim(),
        last_name.trim(),
        middle_name?.trim() || null,
        computedAge,
        email?.toLowerCase() || null,
        phone?.trim() || null,
        address?.trim() || null,
        date_of_birth || null,
        gender || null,
        civil_status || null,
        tin?.trim() || null,
        title?.trim() || null,
        isVerifiedVal,
        membership_type || null,
        memberNoVal,
        joinDateVal,
        id
      ];
    } else {
      updateQuery = `
        UPDATE members
        SET first_name = $1, last_name = $2, middle_name = $3, age = $4, email = $5, phone = $6, address = $7, date_of_birth = $8, gender = $9, civil_status = $10, tin = $11, title = $12,
            membership_type = COALESCE($13, membership_type),
            member_no = COALESCE($14, member_no),
            created_at = COALESCE($15::timestamptz, created_at),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $16
        RETURNING *
      `;
      queryParams = [
        first_name.trim(),
        last_name.trim(),
        middle_name?.trim() || null,
        computedAge,
        email?.toLowerCase() || null,
        phone?.trim() || null,
        address?.trim() || null,
        date_of_birth || null,
        gender || null,
        civil_status || null,
        tin?.trim() || null,
        title?.trim() || null,
        membership_type || null,
        memberNoVal,
        joinDateVal,
        id
      ];
    }

    let updatedRow;
    let shiftedCount = 0;

    if (shift_following_ids && memberNoVal !== undefined) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const currentRes = await client.query('SELECT member_no FROM members WHERE id = $1 FOR UPDATE', [id]);
        if (currentRes.rowCount === 0) {
          await client.query('ROLLBACK');
          return res.status(404).json({
            success: false,
            error: { message: 'Member not found.' }
          });
        }
        const oldMemberNo = currentRes.rows[0].member_no;
        const result = await client.query(updateQuery, queryParams);
        updatedRow = result.rows[0];

        const oldMatch = typeof oldMemberNo === 'string' ? oldMemberNo.trim().match(/^(\d{4})-(\d+)$/) : null;
        if (oldMatch && oldMemberNo.trim() !== memberNoVal) {
          const [, yearPrefix, oldSeqStr] = oldMatch;
          const oldSeq = parseInt(oldSeqStr, 10);
          const newMatch = typeof memberNoVal === 'string' ? memberNoVal.trim().match(/^(\d{4})-(\d+)$/) : null;
          const newSeqInSameYear = newMatch && newMatch[1] === yearPrefix ? parseInt(newMatch[2], 10) : null;

          const followingRes = await client.query(
            `SELECT id, member_no
             FROM members
             WHERE id != $1
               AND member_no ~ $2
               AND SPLIT_PART(member_no, '-', 2)::INT > $3
               AND ($4::INT IS NULL OR SPLIT_PART(member_no, '-', 2)::INT < $4::INT)
             ORDER BY SPLIT_PART(member_no, '-', 2)::INT ASC`,
            [id, `^${yearPrefix}-[0-9]+$`, oldSeq, newSeqInSameYear && newSeqInSameYear > oldSeq ? newSeqInSameYear : null]
          );

          for (const row of followingRes.rows) {
            const m = String(row.member_no || '').match(/^(\d{4})-(\d+)$/);
            if (!m) continue;
            const curSeq = parseInt(m[2], 10);
            const nextSeq = curSeq - 1;
            if (nextSeq < 1) continue;
            const nextMemberNo = `${yearPrefix}-${String(nextSeq).padStart(m[2].length, '0')}`;
            if (nextMemberNo === memberNoVal) continue;
            await client.query(
              'UPDATE members SET member_no = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
              [nextMemberNo, row.id]
            );
            shiftedCount++;
          }
        }
        await client.query('COMMIT');
      } catch (txErr) {
        await client.query('ROLLBACK');
        throw txErr;
      } finally {
        client.release();
      }
    } else {
      const result = await query(updateQuery, queryParams);
      if (result.rowCount === 0) {
        return res.status(404).json({
          success: false,
          error: { message: 'Member not found.' }
        });
      }
      updatedRow = result.rows[0];
    }

    res.status(200).json({
      success: true,
      data: updatedRow,
      shifted_count: shiftedCount
    });
  } catch (error) {
    if (error.code === '23505') {
      const isEmailDup = /email/i.test(`${error.constraint || ''} ${error.detail || ''}`);
      return res.status(400).json({
        success: false,
        error: {
          message: isEmailDup
            ? 'Email address is already in use by another member.'
            : 'Member ID is already in use by another member.'
        }
      });
    }
    next(error);
  }
};

// @desc    Update member status & log the change for audit (Records Maintenance Engine)
// @route   PATCH /api/members/:id/status
// @access  Protected (Admin, Manager)
export const updateMemberStatus = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { status, remarks, membership_type, regularization_date, effective_date } = req.body;

    if (!status || !['active', 'dormant', 'withdrawn', 'suspended', 'inactive', 'pending', 'approved', 'disapproved'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Please provide a valid status: pending, approved, disapproved, active, dormant, or withdrawn.' }
      });
    }

    if (membership_type && !['Regular', 'Associate'].includes(membership_type)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid membership type. Must be Regular or Associate.' }
      });
    }

    const rawRegDate = (regularization_date || effective_date) ? String(regularization_date || effective_date).trim() : null;
    const regDateVal = rawRegDate && !isNaN(new Date(rawRegDate).getTime()) ? rawRegDate : null;

    await client.query('ALTER TABLE members ADD COLUMN IF NOT EXISTS regularization_date DATE;').catch(() => {});

    // Start transaction
    await client.query('BEGIN');

    // 1. Fetch current status, membership_type & regularization_date (never touches created_at)
    const currentMemberResult = await client.query(
      'SELECT status, membership_type, regularization_date FROM members WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (currentMemberResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: 'Member not found.' }
      });
    }

    const previousStatus = currentMemberResult.rows[0].status;
    const previousMembership = currentMemberResult.rows[0].membership_type;
    const previousRegDate = currentMemberResult.rows[0].regularization_date
      ? new Date(currentMemberResult.rows[0].regularization_date).toISOString().split('T')[0]
      : null;

    const statusChanged = previousStatus !== status;
    const membershipChanged = Boolean(membership_type && membership_type !== previousMembership);
    const regDateChanged = Boolean(regDateVal && regDateVal !== previousRegDate);

    if (['withdrawn', 'dormant'].includes(status) && membership_type === 'Regular' && previousMembership !== 'Regular') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        error: {
          message: 'Withdrawn or Dormant members cannot become Regular Members. Change status to Active or Pending Review first.'
        }
      });
    }

    // If nothing changed, return early
    if (!statusChanged && !membershipChanged && !regDateChanged) {
      await client.query('COMMIT');
      return res.status(200).json({
        success: true,
        message: `Member status is already ${status}.`,
        data: currentMemberResult.rows[0]
      });
    }

    // 2. Update status, membership_type, regularization_date & sync flags (preserving created_at Join Date)
    const updateRes = await client.query(
      `UPDATE members
       SET status = $1::text::varchar,
           membership_type = COALESCE($2::text::varchar, membership_type),
           regularization_date = COALESCE($3::date, regularization_date),
           is_verified = (CASE WHEN $1::text::varchar IN ('approved', 'active') THEN true ELSE false END),
           profile_completed = (CASE WHEN $1::text::varchar IN ('approved', 'active') THEN true ELSE profile_completed END),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [status, membership_type || null, regDateVal, id]
    );

    // 3. Log change
    const extraNotes = [
      membershipChanged ? `Membership: ${previousMembership || 'Regular'} -> ${membership_type}` : null,
      regDateChanged ? `Effective Date: ${regDateVal}` : null,
    ].filter(Boolean);
    const combinedRemarks = [remarks || null, extraNotes.length > 0 ? extraNotes.join(' | ') : null]
      .filter(Boolean)
      .join(' — ');

    await client.query(
      `INSERT INTO member_status_logs (member_id, previous_status, new_status, changed_by, remarks)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, previousStatus, status, req.user.id, combinedRemarks || 'Updated account status']
    );

    await client.query('COMMIT');

    res.status(200).json({
      success: true,
      message: `Member account updated successfully.`,
      data: updateRes.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};


// @desc    Permanently delete a member profile and all associated financial & ledger records
// @route   DELETE /api/members/:id
// @access  Protected (Admin)
export const deleteMember = async (req, res, next) => {
  try {
    const { id } = req.params;

    const memberCheck = await query('SELECT id, user_id, first_name, last_name FROM members WHERE id = $1', [id]);
    if (memberCheck.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Member profile not found.' }
      });
    }

    const member = memberCheck.rows[0];

    // Begin cascade deletion transaction
    await query('BEGIN');

    // 1. Delete loan payment allocations for all loans belonging to this member
    await query(`
      DELETE FROM loan_payment_allocations 
      WHERE loan_payment_id IN (
        SELECT id FROM loan_payments WHERE loan_id IN (SELECT id FROM loans WHERE member_id = $1)
      )
      OR repayment_schedule_id IN (
        SELECT id FROM repayment_schedules WHERE loan_id IN (SELECT id FROM loans WHERE member_id = $1)
      )
    `, [id]);

    // 2. Delete loan payments
    await query(`
      DELETE FROM loan_payments 
      WHERE loan_id IN (SELECT id FROM loans WHERE member_id = $1)
    `, [id]);

    // 3. Delete repayment schedules
    await query(`
      DELETE FROM repayment_schedules 
      WHERE loan_id IN (SELECT id FROM loans WHERE member_id = $1)
    `, [id]);

    // 4. Delete loans
    await query('DELETE FROM loans WHERE member_id = $1', [id]);

    // 5. Delete fixed deposits & investments
    await query('DELETE FROM fixed_deposits WHERE member_id = $1', [id]);
    await query('DELETE FROM investments WHERE member_id = $1', [id]);

    // 6. Delete share capital transactions
    await query('DELETE FROM share_capital_transactions WHERE member_id = $1', [id]);

    // 7. Delete appointments
    await query('DELETE FROM appointments WHERE member_id = $1', [id]);

    // 8. Delete member status logs
    await query('DELETE FROM member_status_logs WHERE member_id = $1', [id]);

    // 9. Delete the member record
    await query('DELETE FROM members WHERE id = $1', [id]);

    // 10. Delete associated auth user record if they have a dedicated member account
    if (member.user_id) {
      await query('DELETE FROM users WHERE id = $1 AND role = \'member\'', [member.user_id]);
    }

    await query('COMMIT');

    res.status(200).json({
      success: true,
      message: `Member profile for ${member.first_name} ${member.last_name} and all associated financial records were permanently deleted.`
    });
  } catch (error) {
    await query('ROLLBACK');
    next(error);
  }
};

// @desc    Get complete real-time financial dashboard summary for a single member
// @route   GET /api/members/:id/dashboard-summary
// @access  Protected (Admin, Manager, Member-Owner)
export const getMemberDashboardSummary = async (req, res, next) => {
  try {
    const { id } = req.params;

    // RBAC Check: Members can only view their own dashboard summary
    if (req.user.role === 'member') {
      const ownCheck = await query('SELECT id FROM members WHERE user_id = $1', [req.user.id]);
      if (ownCheck.rowCount === 0 || ownCheck.rows[0].id !== id) {
        return res.status(403).json({
          success: false,
          error: { message: 'You are not authorized to view this financial summary.' }
        });
      }
    }

    // Verify member exists first
    const memberCheck = await query('SELECT member_no, first_name, last_name, status, investment_goal, age, date_of_birth FROM members WHERE id = $1', [id]);
    if (memberCheck.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Member profile not found.' }
      });
    }

    // Run parallel summary aggregations across financial ledgers
    const summaryQuery = `
      SELECT
        -- Share Capital Balance (latest completed balance)
        COALESCE((SELECT balance_after FROM share_capital_transactions WHERE member_id = $1 AND status = 'completed' ORDER BY transaction_date DESC LIMIT 1), 0) as share_capital_balance,
        
        -- Fixed Deposit Balance
        COALESCE((SELECT SUM(principal_amount) FROM fixed_deposits WHERE member_id = $1 AND status = 'active'), 0) as fixed_deposit_balance,
        
        -- Total Investments Placement
        COALESCE((SELECT SUM(current_balance) FROM investments WHERE member_id = $1 AND status = 'active'), 0) as active_investments_total,
        
        -- Outstanding Active Loans Summary
        COALESCE((
          SELECT COUNT(*) FROM loans l 
          WHERE l.member_id = $1 
            AND l.status IN ('disbursed', 'approved', 'active', 'defaulted')
            AND COALESCE((SELECT SUM(rs.total_due - (rs.principal_paid + rs.interest_paid)) FROM repayment_schedules rs WHERE rs.loan_id = l.id), 1) > 0
        ), 0) as active_loans_count,
        COALESCE((SELECT SUM(principal_amount) FROM loans WHERE member_id = $1 AND status IN ('disbursed', 'approved', 'active', 'defaulted')), 0) as original_loan_principal,
        COALESCE((SELECT COUNT(*) FROM loans WHERE member_id = $1 AND status IN ('approved', 'disbursed', 'active', 'fully_paid', 'defaulted')), 0) as historical_loans_count,
        
        -- Counts of active loans by category
        COALESCE((
          SELECT COUNT(*) 
          FROM loans l
          JOIN loan_products lp ON l.loan_product_id = lp.id
          WHERE l.member_id = $1 
            AND l.status IN ('pending_approval', 'approved', 'disbursed', 'active', 'defaulted')
            AND LOWER(lp.name) LIKE '%regular loan%'
            AND LOWER(lp.name) NOT LIKE '%calamity%'
            AND LOWER(lp.name) NOT LIKE '%special loan%'
        ), 0) as active_regular_loans_count,
        COALESCE((
          SELECT COUNT(*) 
          FROM loans l
          JOIN loan_products lp ON l.loan_product_id = lp.id
          WHERE l.member_id = $1 
            AND l.status IN ('pending_approval', 'approved', 'disbursed', 'active', 'defaulted')
            AND (LOWER(lp.name) LIKE '%special loan%' OR LOWER(lp.name) LIKE '%calamity%')
        ), 0) as active_special_loans_count,
        COALESCE((
          SELECT COUNT(*) 
          FROM loans l
          JOIN loan_products lp ON l.loan_product_id = lp.id
          WHERE l.member_id = $1 
            AND l.status IN ('pending_approval', 'approved', 'disbursed', 'active', 'defaulted')
            AND (LOWER(lp.name) LIKE '%short term loan%' OR LOWER(lp.name) LIKE '%stl%')
            AND LOWER(lp.name) NOT LIKE '%special loan%'
        ), 0) as active_stl_loans_count,
        COALESCE((
          SELECT EXISTS (
            SELECT 1
            FROM loans l
            JOIN loan_products lp ON l.loan_product_id = lp.id
            WHERE l.member_id = $1 
              AND l.status IN ('pending_approval', 'approved', 'disbursed', 'active', 'defaulted')
              AND (LOWER(lp.name) LIKE '%short term loan%' OR LOWER(lp.name) LIKE '%stl%')
              AND (
                COALESCE(l.disbursed_at, l.created_at) <= NOW() - INTERVAL '30 days'
                OR EXISTS (
                  SELECT 1 FROM repayment_schedules rs 
                  WHERE rs.loan_id = l.id AND (rs.status = 'paid' OR rs.status = 'partially_paid' OR rs.principal_paid > 0)
                )
              )
          )
        ), false) as has_stl_with_1month_repayment,
        COALESCE((
          SELECT SUM(principal_amount) 
          FROM loans 
          WHERE member_id = $1 
            AND status IN ('pending_approval', 'approved', 'disbursed', 'active', 'defaulted')
        ), 0) as active_loans_principal_total,
        
        -- Remaining Outstanding Balance (total due minus paid)
        COALESCE(
          (SELECT SUM(rs.total_due - (rs.principal_paid + rs.interest_paid)) 
           FROM repayment_schedules rs 
           JOIN loans l ON rs.loan_id = l.id 
           WHERE l.member_id = $1 AND l.status IN ('disbursed', 'approved', 'active', 'defaulted')),
          0
        ) as outstanding_loan_balance,

        -- Total Repaid to Date
        COALESCE(
          (SELECT SUM(rs.principal_paid + rs.interest_paid) 
           FROM repayment_schedules rs 
           JOIN loans l ON rs.loan_id = l.id 
           WHERE l.member_id = $1),
          0
        ) as total_repaid
    `;

    const summaryResult = await query(summaryQuery, [id]);
    const metrics = summaryResult.rows[0];

    const accessCountResult = await query(
      "SELECT COUNT(*) as count FROM user_access_logs WHERE user_id = (SELECT user_id FROM members WHERE id = $1) AND (LOWER(status) = 'success' OR status = 'Active')",
      [id]
    );
    const loginCount = parseInt(accessCountResult.rows[0]?.count || '1', 10);

    res.status(200).json({
      success: true,
      data: {
        member_id: id,
        member_no: memberCheck.rows[0].member_no,
        first_name: memberCheck.rows[0].first_name,
        last_name: memberCheck.rows[0].last_name,
        full_name: `${memberCheck.rows[0].first_name} ${memberCheck.rows[0].last_name}`,
        age: memberCheck.rows[0].age,
        date_of_birth: memberCheck.rows[0].date_of_birth,
        profile_status: memberCheck.rows[0].status,
        investment_goal: parseFloat(memberCheck.rows[0].investment_goal ?? 0.00),
        login_count: loginCount,
        balances: {
          share_capital: parseFloat(metrics.share_capital_balance),
          fixed_deposits: parseFloat(metrics.fixed_deposit_balance),
          investments: parseFloat(metrics.active_investments_total),
          total_assets: parseFloat(metrics.share_capital_balance) + parseFloat(metrics.fixed_deposit_balance) + parseFloat(metrics.active_investments_total)
        },
        loans: {
          active_count: parseInt(metrics.active_loans_count, 10),
          active_regular_count: parseInt(metrics.active_regular_loans_count, 10),
          active_special_count: parseInt(metrics.active_special_loans_count, 10),
          active_stl_count: parseInt(metrics.active_stl_loans_count, 10),
          has_stl_with_1month_repayment: metrics.has_stl_with_1month_repayment === true || metrics.has_stl_with_1month_repayment === 't',
          active_principal: parseFloat(metrics.active_loans_principal_total),
          historical_count: parseInt(metrics.historical_loans_count, 10),
          original_principal: parseFloat(metrics.original_loan_principal),
          outstanding_balance: parseFloat(metrics.outstanding_loan_balance),
          total_repaid: parseFloat(metrics.total_repaid || 0)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Export filtered/searched member directory list straight to Excel sheet
// @route   GET /api/members/export/excel
// @access  Protected (Admin, Manager)
export const exportMembersReport = async (req, res, next) => {
  try {
    const { search, status, membership_type } = req.query;

    let queryText = `
      SELECT m.id, m.member_no, m.first_name, m.middle_name, m.last_name, m.age, m.gender, m.civil_status, m.email, m.phone, m.status, m.membership_type, m.created_at 
      FROM members m
      LEFT JOIN users u ON m.user_id = u.id
      WHERE 1=1
        AND (m.member_no IS NULL OR (m.member_no NOT LIKE 'ADM-%' AND m.member_no NOT LIKE 'STF-%'))
        AND (
          u.role IS NULL
          OR u.role = 'member'
          OR (m.member_no IS NOT NULL AND m.member_no != '' AND m.member_no NOT LIKE 'ADM-%' AND m.member_no NOT LIKE 'STF-%')
        )
    `;
    const queryParams = [];
    let paramIndex = 1;

    if (status) {
      queryText += ` AND status = $${paramIndex}`;
      queryParams.push(status);
      paramIndex++;
    }

    if (membership_type) {
      queryText += ` AND membership_type = $${paramIndex}`;
      queryParams.push(membership_type);
      paramIndex++;
    }

    if (search) {
      queryText += ` AND (COALESCE(member_no, '') ILIKE $${paramIndex} OR first_name ILIKE $${paramIndex} OR last_name ILIKE $${paramIndex} OR COALESCE(middle_name, '') ILIKE $${paramIndex} OR COALESCE(email, '') ILIKE $${paramIndex} OR COALESCE(phone, '') ILIKE $${paramIndex} OR COALESCE(gender, '') ILIKE $${paramIndex} OR COALESCE(civil_status, '') ILIKE $${paramIndex} OR COALESCE(membership_type, '') ILIKE $${paramIndex})`;
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    queryText += ' ORDER BY last_name ASC, first_name ASC';
    const result = await query(queryText, queryParams);

    const formattedMembers = result.rows.map(row => ({
      ...row,
      member_id_display: row.member_no || row.id,
      full_name: `${row.last_name}, ${row.first_name}${row.middle_name ? ' ' + row.middle_name : ''}`,
      membership_type: row.membership_type || 'Regular',
      age: row.age != null ? row.age : 'N/A',
      gender: row.gender || 'N/A',
      civil_status: row.civil_status || 'N/A',
      phone: row.phone || 'N/A',
      email: row.email || 'N/A',
      created_at: row.created_at ? new Date(row.created_at).toISOString().split('T')[0] : 'N/A'
    }));

    const columns = [
      { header: 'Member ID', key: 'member_id_display', width: 15 },
      { header: 'Full Name', key: 'full_name', width: 28 },
      { header: 'Membership Type', key: 'membership_type', width: 18 },
      { header: 'Age', key: 'age', width: 10 },
      { header: 'Sex / Gender', key: 'gender', width: 15 },
      { header: 'Civil Status', key: 'civil_status', width: 15 },
      { header: 'Mobile/Contact Number', key: 'phone', width: 22 },
      { header: 'Email Address', key: 'email', width: 25 },
      { header: 'Account Status', key: 'status', width: 15 },
      { header: 'Registration Date', key: 'created_at', width: 18 }
    ];

    return await exportToExcel(
      res,
      'Cooperative_Members_Directory',
      'Members_List',
      columns,
      formattedMembers
    );
  } catch (error) {
    next(error);
  }
};

// @desc    Update investment milestone goal for a member
// @route   PATCH /api/members/:id/milestone-goal
// @access  Protected (Admin, Manager, Member-Owner)
export const updateMemberGoal = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { investment_goal, target_amount } = req.body;
    const rawGoal = investment_goal !== undefined ? investment_goal : target_amount;

    if (rawGoal === undefined || isNaN(parseFloat(rawGoal))) {
      return res.status(400).json({
        success: false,
        error: { message: 'Please provide a valid investment goal amount.' }
      });
    }

    const goalAmount = parseFloat(rawGoal);
    if (goalAmount < 5000 || goalAmount > 150000) {
      return res.status(400).json({
        success: false,
        error: { message: 'Investment milestone goal must be between ₱5,000 and ₱150,000.' }
      });
    }

    // RBAC Check: Members can only update their own goal
    if (req.user.role === 'member') {
      const ownCheck = await query('SELECT id FROM members WHERE user_id = $1', [req.user.id]);
      if (ownCheck.rowCount === 0 || ownCheck.rows[0].id !== id) {
        return res.status(403).json({
          success: false,
          error: { message: 'You are not authorized to update this investment goal.' }
        });
      }
    }

    const result = await query(
      'UPDATE members SET investment_goal = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING investment_goal',
      [parseFloat(investment_goal), id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Member profile not found.' }
      });
    }

    res.status(200).json({
      success: true,
      message: 'Investment milestone goal updated successfully.',
      data: {
        investment_goal: parseFloat(result.rows[0].investment_goal)
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Complete member profile with deferred personal information (Step 2 Onboarding)
// @route   POST /api/members/complete-profile
// @access  Protected (Member)
export const completeMemberProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { gender, civil_status, address, tin, title } = req.body;

    if (!gender || !civil_status || !address) {
      return res.status(400).json({
        success: false,
        error: { message: 'Gender, civil status, and complete address are required.' }
      });
    }

    if (!['Male', 'Female'].includes(gender)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Gender must be Male or Female.' }
      });
    }

    if (!['Single', 'Married', 'Widowed', 'Separated', 'Divorced'].includes(civil_status)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid civil status.' }
      });
    }

    const cleanAddress = address.trim();
    const cleanTin = tin ? tin.trim() : null;
    const cleanTitle = title ? title.trim() : null;

    // Update member profile
    const updateRes = await query(
      `UPDATE members
       SET gender = $1,
           civil_status = $2,
           address = $3,
           tin = $4,
           title = $5,
           profile_completed = true,
           status = 'pending',
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $6
       RETURNING *`,
      [gender, civil_status, cleanAddress, cleanTin, cleanTitle, userId]
    );

    if (updateRes.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: { message: 'Member profile not found for this account.' }
      });
    }

    const member = updateRes.rows[0];

    // Notify Admin and Staff about new profile submission
    try {
      const notifTitle = 'New Profile Submitted for Verification';
      const notifMsg = `Member ${member.first_name} ${member.last_name} has completed their personal information and is awaiting approval.`;
      await query(
        `INSERT INTO notifications (role_target, type, title, message, reference_id)
         VALUES ($1, $2, $3, $4, $5)`,
        ['admin', 'profile_review', notifTitle, notifMsg, member.id]
      );
      await query(
        `INSERT INTO notifications (role_target, type, title, message, reference_id)
         VALUES ($1, $2, $3, $4, $5)`,
        ['staff', 'profile_review', notifTitle, notifMsg, member.id]
      );
    } catch (notifErr) {
      console.error('Failed to dispatch admin/staff notification for profile completion:', notifErr.message);
    }

    res.status(200).json({
      success: true,
      message: 'Your profile has been submitted successfully. Your information is currently under review. Approval typically takes 24–48 hours.',
      data: member
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin & Staff review and approval/disapproval of member profile
// @route   PATCH /api/members/:id/approval
// @access  Protected (Admin, Staff)
export const reviewMemberProfile = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { status, remarks } = req.body;

    if (!status || !['approved', 'disapproved'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Status must be either approved or disapproved.' }
      });
    }

    await client.query('BEGIN');

    const memberRes = await client.query('SELECT * FROM members WHERE id = $1 FOR UPDATE', [id]);
    if (memberRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: 'Member profile not found.' }
      });
    }

    const member = memberRes.rows[0];
    const targetStatus = status === 'approved' ? 'approved' : 'disapproved';

    // Update status and mark profile_completed = true if approved
    const updateRes = await client.query(
      `UPDATE members SET status = $1::text::varchar, profile_completed = (CASE WHEN $1::text::varchar = 'approved' THEN true ELSE profile_completed END), updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *`,
      [targetStatus, id]
    );

    // Audit log
    await client.query(
      `INSERT INTO member_status_logs (member_id, previous_status, new_status, changed_by, remarks)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, member.status, targetStatus, req.user.id, remarks || null]
    );

    // Notify Member
    if (member.user_id) {
      const notifTitle = targetStatus === 'approved' ? 'Account Profile Approved' : 'Profile Submission Decision';
      const notifMsg = targetStatus === 'approved'
        ? 'Your profile information has been approved. You now have full access to loan and investment services.'
        : `Your profile submission requires revisions. ${remarks ? `Remarks: ${remarks}` : 'Please contact support or update your information.'}`;

      await client.query(
        `INSERT INTO notifications (user_id, type, title, message, reference_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [member.user_id, 'profile_decision', notifTitle, notifMsg, member.id]
      );
    }

    await client.query('COMMIT');

    res.status(200).json({
      success: true,
      message: `Member status updated to ${targetStatus}.`,
      data: updateRes.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};