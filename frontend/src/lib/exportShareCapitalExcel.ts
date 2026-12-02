export interface ShareCapitalExportRow {
  member_no?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  middle_name?: string | null;
  membership_type?: string | null;
  status?: string | null;
  tx_count?: number | string | null;
  total_shared_capital?: number | string | null;
  average_shared_capital?: number | string | null;
}

export interface ShareCapitalExportOptions {
  rows: ShareCapitalExportRow[];
  membershipFilter: string;
  statusFilter: string;
  searchQuery: string;
}

const STATUS_LABELS: Record<string, string> = {
  active: 'Active',
  pending: 'Pending Review',
  dormant: 'Dormant',
  withdrawn: 'Withdrawn',
  approved: 'Approved',
  disapproved: 'Disapproved',
  suspended: 'Suspended',
  inactive: 'Inactive',
};

export async function exportShareCapitalLedgerToExcel({
  rows,
  membershipFilter,
  statusFilter,
  searchQuery,
}: ShareCapitalExportOptions): Promise<void> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'University of Cebu-METC Multipurpose Cooperative';
  wb.created = new Date();

  const ws = wb.addWorksheet('Share Capital Ledger', {
    views: [{ state: 'frozen', ySplit: 7, showGridLines: false }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.45, right: 0.45, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 },
    },
  });

  ws.columns = [
    { width: 15 }, // Member ID
    { width: 34 }, // Member Name
    { width: 18 }, // Membership Type
    { width: 17 }, // Status
    { width: 12 }, // Entries
    { width: 22 }, // Total Shared Capital
    { width: 22 }, // Average Shared Capital
  ];

  const FONT_NAME = 'Calibri';
  const CURRENCY_FMT = '₱#,##0.00;(₱#,##0.00);"₱0.00"';
  const INT_FMT = '#,##0';

  const now = new Date();
  const dateLabel = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const filterParts = [
    membershipFilter ? `Membership: ${membershipFilter}` : 'All Memberships',
    statusFilter ? `Status: ${STATUS_LABELS[statusFilter] || statusFilter}` : 'All Statuses',
    searchQuery.trim() ? `Search: "${searchQuery.trim()}"` : null,
  ].filter(Boolean);

  // Title Block (Rows 1-3)
  const r1 = ws.addRow(['UNIVERSITY OF CEBU-METC MULTIPURPOSE COOPERATIVE']);
  ws.mergeCells('A1:G1');
  r1.height = 24;
  r1.getCell(1).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FF064E3B' } };
  r1.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

  const r2 = ws.addRow(['SHARE CAPITAL LEDGER']);
  ws.mergeCells('A2:G2');
  r2.height = 20;
  r2.getCell(1).font = { name: FONT_NAME, size: 12, bold: true, color: { argb: 'FF111827' } };
  r2.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

  const r3 = ws.addRow([`As of ${dateLabel}  •  ${filterParts.join('  |  ')}`]);
  ws.mergeCells('A3:G3');
  r3.height = 18;
  r3.getCell(1).font = { name: FONT_NAME, size: 10, italic: true, color: { argb: 'FF4B5563' } };
  r3.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 1; c <= 7; c++) {
    r3.getCell(c).border = { bottom: { style: 'medium', color: { argb: 'FF064E3B' } } };
  }

  const r4 = ws.addRow([]);
  r4.height = 8;

  // Compute summary metrics from exported rows
  const totalCapital = rows.reduce((sum, r) => sum + (Number(r.total_shared_capital) || 0), 0);
  const contributors = rows.filter((r) => (Number(r.total_shared_capital) || 0) > 0).length;
  const totalEntries = rows.reduce((sum, r) => sum + (Number(r.tx_count) || 0), 0);
  const overallAvg = contributors > 0 ? totalCapital / contributors : 0;

  // Summary Strip (Row 5)
  const summaryRow = ws.addRow([
    'SUMMARY',
    `Members: ${rows.length}  |  Contributors: ${contributors}`,
    '',
    'Average / Contributor:',
    overallAvg,
    'Combined Share Capital:',
    totalCapital,
  ]);
  ws.mergeCells('B5:C5');
  summaryRow.height = 22;
  for (let c = 1; c <= 7; c++) {
    const cell = summaryRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFA7F3D0' } },
      bottom: { style: 'thin', color: { argb: 'FFA7F3D0' } },
    };
  }
  summaryRow.getCell(1).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: 'FF065F46' } };
  summaryRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
  summaryRow.getCell(2).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: 'FF1F2937' } };
  summaryRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
  summaryRow.getCell(4).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: 'FF065F46' } };
  summaryRow.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
  summaryRow.getCell(5).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: 'FF0369A1' } };
  summaryRow.getCell(5).numFmt = CURRENCY_FMT;
  summaryRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
  summaryRow.getCell(6).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: 'FF065F46' } };
  summaryRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
  summaryRow.getCell(7).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: 'FF047857' } };
  summaryRow.getCell(7).numFmt = CURRENCY_FMT;
  summaryRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };

  const r6 = ws.addRow([]);
  r6.height = 8;

  // Table Header (Row 7)
  const headers = [
    'Member ID',
    'Member Name',
    'Membership Type',
    'Status',
    'Entries',
    'Total Shared Capital',
    'Average Shared Capital',
  ];
  const hdr = ws.addRow(headers);
  hdr.height = 26;
  hdr.eachCell((cell, colNumber) => {
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
    cell.alignment = {
      horizontal: colNumber === 2 ? 'left' : colNumber >= 5 ? 'right' : 'center',
      vertical: 'middle',
      indent: colNumber === 2 ? 1 : 0,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF064E3B' } },
      bottom: { style: 'medium', color: { argb: 'FF064E3B' } },
    };
  });

  // Data Rows (sorted alphabetically by Last Name, First Name, Middle Name)
  const sortedRows = [...rows].sort((a, b) => {
    const lastCmp = String(a.last_name || '').trim().localeCompare(String(b.last_name || '').trim(), undefined, { sensitivity: 'base' });
    if (lastCmp !== 0) return lastCmp;
    const firstCmp = String(a.first_name || '').trim().localeCompare(String(b.first_name || '').trim(), undefined, { sensitivity: 'base' });
    if (firstCmp !== 0) return firstCmp;
    return String(a.middle_name || '').trim().localeCompare(String(b.middle_name || '').trim(), undefined, { sensitivity: 'base' });
  });

  sortedRows.forEach((row, idx) => {
    const memberName = `${row.last_name || ''}, ${row.first_name || ''}${row.middle_name ? ` ${row.middle_name}` : ''}`.trim();
    const membershipLabel = row.membership_type === 'Associate' ? 'Associate' : 'Regular';
    const rawStatus = String(row.status || '').toLowerCase();
    const statusLabel = STATUS_LABELS[rawStatus] || (row.status ? String(row.status) : 'Active');
    const entries = Number(row.tx_count) || 0;
    const totalVal = Number(row.total_shared_capital) || 0;
    const avgVal = Number(row.average_shared_capital) || 0;

    const dataRow = ws.addRow([
      row.member_no || 'N/A',
      memberName,
      membershipLabel,
      statusLabel,
      entries,
      totalVal,
      avgVal,
    ]);
    dataRow.height = 20;
    const isEven = idx % 2 === 1;
    const rowBg = isEven ? 'FFF9FAFB' : 'FFFFFFFF';

    for (let c = 1; c <= 7; c++) {
      const cell = dataRow.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFF3F4F6' } },
        right: { style: 'thin', color: { argb: 'FFF3F4F6' } },
      };
    }

    dataRow.getCell(1).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: 'FF065F46' } };
    dataRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

    dataRow.getCell(2).font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: 'FF111827' } };
    dataRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

    dataRow.getCell(3).font = {
      name: FONT_NAME,
      size: 9.5,
      bold: true,
      color: { argb: membershipLabel === 'Associate' ? 'FF7E22CE' : 'FF0369A1' },
    };
    dataRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

    dataRow.getCell(4).font = {
      name: FONT_NAME,
      size: 9.5,
      color: {
        argb:
          rawStatus === 'withdrawn' || rawStatus === 'dormant'
            ? 'FFB45309'
            : rawStatus === 'active' || rawStatus === 'approved'
            ? 'FF047857'
            : 'FF4B5563',
      },
    };
    dataRow.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };

    dataRow.getCell(5).font = { name: FONT_NAME, size: 9.5, color: { argb: 'FF4B5563' } };
    dataRow.getCell(5).numFmt = INT_FMT;
    dataRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };

    dataRow.getCell(6).font = {
      name: FONT_NAME,
      size: 9.5,
      bold: true,
      color: { argb: totalVal > 0 ? 'FF047857' : 'FF6B7280' },
    };
    dataRow.getCell(6).numFmt = CURRENCY_FMT;
    dataRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };

    dataRow.getCell(7).font = {
      name: FONT_NAME,
      size: 9.5,
      color: { argb: avgVal > 0 ? 'FF1F2937' : 'FF6B7280' },
    };
    dataRow.getCell(7).numFmt = CURRENCY_FMT;
    dataRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
  });

  // Grand Total Row
  const firstDataRowNum = 8;
  const lastDataRowNum = 7 + rows.length;
  const totalRow = ws.addRow([
    `TOTAL (${rows.length} ${rows.length === 1 ? 'member' : 'members'})`,
    '',
    '',
    '',
    rows.length > 0 ? { formula: `SUM(E${firstDataRowNum}:E${lastDataRowNum})`, result: totalEntries } : 0,
    rows.length > 0 ? { formula: `SUM(F${firstDataRowNum}:F${lastDataRowNum})`, result: totalCapital } : 0,
    overallAvg,
  ]);
  ws.mergeCells(totalRow.number, 1, totalRow.number, 4);
  totalRow.height = 24;
  for (let c = 1; c <= 7; c++) {
    const cell = totalRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF064E3B' } },
      bottom: { style: 'double', color: { argb: 'FF064E3B' } },
    };
  }
  totalRow.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  totalRow.getCell(5).numFmt = INT_FMT;
  totalRow.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
  totalRow.getCell(6).numFmt = CURRENCY_FMT;
  totalRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
  totalRow.getCell(7).numFmt = CURRENCY_FMT;
  totalRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };

  ws.addRow([]);
  const footerRow = ws.addRow([
    `Generated by UC-METC Coop Loan Monitoring System on ${now.toLocaleString('en-US')}`,
  ]);
  ws.mergeCells(footerRow.number, 1, footerRow.number, 7);
  footerRow.getCell(1).font = { name: FONT_NAME, size: 8.5, italic: true, color: { argb: 'FF6B7280' } };
  footerRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const stamp = now.toISOString().slice(0, 10);
  link.download = `Share_Capital_Ledger_${stamp}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
