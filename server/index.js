/* eslint-env node */
import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import bodyParser from 'body-parser';
import multer from 'multer';
import sqlite3 from 'sqlite3';
import { dirname } from 'path';
import fs from 'fs';

dotenv.config();

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(bodyParser.json({ limit: '5mb' }));
app.use(bodyParser.urlencoded({ extended: true }));

// Ensure data directory exists
const dataDir = process.env.DATABASE_PATH ? dirname(process.env.DATABASE_PATH) : 'data';
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

// Database setup
const db = new sqlite3.Database(process.env.DATABASE_PATH || 'data/faces.db');

// Enable foreign keys
db.run('PRAGMA foreign_keys = ON');

// Ensure tables
const initSql = `
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS embeddings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id INTEGER NOT NULL,
  descriptor BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE
);
`;
db.exec(initSql);

// Helpers
const toBuffer = (arr) => Buffer.from(new Float32Array(arr).buffer);
const fromBuffer = (buf) => Array.from(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4));

// Routes
app.get('/health', (_req, res) => res.json({ ok: true }));

// Register a face: { name, descriptor: number[128] }
app.post('/api/register', (req, res) => {
  try {
    const { name, descriptor } = req.body;
    if (!name || !descriptor || !Array.isArray(descriptor) || descriptor.length === 0) {
      return res.status(400).json({ error: 'name and descriptor are required' });
    }

    db.serialize(() => {
      db.run('BEGIN TRANSACTION');
      
      db.run('INSERT OR IGNORE INTO people(name) VALUES (?)', [name.trim()], function(err) {
        if (err) {
          db.run('ROLLBACK');
          console.error(err);
          return res.status(500).json({ error: 'internal_error' });
        }

        db.get('SELECT id FROM people WHERE name = ?', [name.trim()], (err, person) => {
          if (err) {
            db.run('ROLLBACK');
            console.error(err);
            return res.status(500).json({ error: 'internal_error' });
          }

          db.run('INSERT INTO embeddings(person_id, descriptor) VALUES(?, ?)', 
            [person.id, toBuffer(descriptor)], 
            (err) => {
              if (err) {
                db.run('ROLLBACK');
                console.error(err);
                return res.status(500).json({ error: 'internal_error' });
              }

              db.run('COMMIT');
              console.log(`✅ Successfully registered new face data:`, {
                personId: person.id,
                name: name,
                timestamp: new Date().toISOString()
              });
              res.json({ success: true, id: person.id, name });
            }
          );
        });
      });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  }
});

// Get all labeled descriptors
app.get('/api/embeddings', (_req, res) => {
  try {
    db.all(`
      SELECT p.name, e.descriptor as descriptor
      FROM embeddings e
      JOIN people p ON p.id = e.person_id
      ORDER BY e.id DESC
    `, [], (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: 'internal_error' });
      }

      const items = rows.map(r => ({ name: r.name, descriptor: fromBuffer(r.descriptor) }));
      console.log(`📊 Retrieved ${items.length} face embeddings from database`);
      res.json({ items });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  }
});

// Optional: upload a reference image for storage (not used directly by model)
const storage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    cb(null, process.env.UPLOAD_DIR || 'uploads');
  },
  filename: function (req, file, cb) {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});
const upload = multer({ storage });

app.post('/api/upload', upload.single('image'), (req, res) => {
  res.json({ path: req.file.path });
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
