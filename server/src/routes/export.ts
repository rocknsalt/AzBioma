import { Router, Request, Response } from 'express';
import ExcelJS from 'exceljs';

export const exportRouter = Router();

exportRouter.post('/csv', (req: Request, res: Response) => {
  try {
    const { columns, data, filename } = req.body;
    const name = (filename || 'azbioma-export') + '.csv';
    const header = columns.join(',');
    const rows = data.map((row: any) =>
      columns.map((col: string) => {
        const val = row[col];
        if (val === null || val === undefined) return '';
        const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
        return str.includes(',') || str.includes('"') || str.includes('\n')
          ? `"${str.replace(/"/g, '""')}"`
          : str;
      }).join(',')
    );
    const csv = [header, ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.send(csv);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

exportRouter.post('/xlsx', async (req: Request, res: Response) => {
  try {
    const { sheets, filename } = req.body;
    const name = (filename || 'azbioma-export') + '.xlsx';

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'AzBioma';
    workbook.created = new Date();

    for (const sheet of sheets) {
      const ws = workbook.addWorksheet(sheet.name.substring(0, 31));
      ws.addRow(sheet.columns);
      ws.getRow(1).font = { bold: true };
      ws.getRow(1).fill = {
        type: 'pattern', pattern: 'solid',
        fgColor: { argb: 'FF0D9488' },
      };
      ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

      for (const row of sheet.data) {
        ws.addRow(sheet.columns.map((col: string) => {
          const val = row[col];
          if (val === null || val === undefined) return '';
          if (typeof val === 'object') return JSON.stringify(val);
          return val;
        }));
      }

      ws.columns.forEach(col => { col.width = 20; });
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    const buffer = await workbook.xlsx.writeBuffer();
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
