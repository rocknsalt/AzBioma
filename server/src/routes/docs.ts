import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

export const docsRouter = Router();

// The guide is a plain markdown file at <repo>/docs/setup-guide.md. It is read on
// every request, so edits appear on the next page refresh with no rebuild.
// The path is fixed (no user-supplied file name), and the endpoint is read-only.
const GUIDE_PATH = path.join(__dirname, '../../../docs/setup-guide.md');

docsRouter.get('/setup-guide', (_req: Request, res: Response) => {
  try {
    if (!fs.existsSync(GUIDE_PATH)) {
      res.status(404).json({ error: `Guide not found. Expected file: ${GUIDE_PATH}` });
      return;
    }
    res.json({
      content: fs.readFileSync(GUIDE_PATH, 'utf-8'),
      file: 'docs/setup-guide.md',
      modified: fs.statSync(GUIDE_PATH).mtime.toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
