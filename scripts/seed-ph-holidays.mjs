#!/usr/bin/env node
/**
 * Seed Philippine holidays into the Firestore `events` collection.
 * Uses the app's client Firebase config (no service account needed) —
 * works because `events` is public-read/write under the current rules.
 *
 * Usage:
 *   node scripts/seed-ph-holidays.mjs [year]
 *   # defaults to the current year
 *
 * Idempotent: re-running the same year overwrites by deterministic doc ID.
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, collection, writeBatch } from 'firebase/firestore';
import https from 'node:https';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(__dirname, '..', 'firebase-applet-config.json'), 'utf8'));

const YEAR = parseInt(process.argv[2] ?? new Date().getFullYear(), 10);
const API_URL = `https://date.nager.at/api/v3/PublicHolidays/${YEAR}/PH`;

function fetchHolidays() {
  return new Promise((resolve, reject) => {
    https.get(API_URL, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode} from Nager.Date`));
        try {
          resolve(JSON.parse(data));
        } catch {
          reject(new Error('Invalid JSON from Nager.Date'));
        }
      });
    }).on('error', reject);
  });
}

function slugify(name) {
  return name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
}

async function main() {
  console.log(`Fetching ${YEAR} Philippine holidays from Nager.Date…`);
  const holidays = await fetchHolidays();
  console.log(`Received ${holidays.length} holidays.`);

  const app = initializeApp(config);
  const db = getFirestore(app, config.firestoreDatabaseId ?? '(default)');
  const events = collection(db, 'events');

  const batch = writeBatch(db);
  for (const h of holidays) {
    const id = `${h.date}-${slugify(h.localName || h.name)}`; // yyyy-MM-dd-title, stable
    batch.set(doc(events, id), {
      title: h.localName,   // Filipino name, e.g. "Bagong Taon"
      englishName: h.name,
      date: h.date,          // yyyy-MM-dd — matches the homepage spotlight query
      types: h.types ?? [],  // ["Public"], ["Observance"], ...
      fixed: h.fixed,
      global: h.global,
      launchYear: h.launchYear,
      counties: h.counties ?? null,
      source: 'nager.date',
      seededAt: new Date().toISOString(),
    });
  }

  await batch.commit();
  console.log(`✅ Wrote ${holidays.length} holiday documents to /events.`);
  console.log('Tip: delete the seeded docs later with: where(startsWith(id, "${YEAR}-")) in a cleanup script, or by date range.');
}

main().catch((e) => {
  console.error('❌ Seed failed:', e.message);
  process.exit(1);
});
