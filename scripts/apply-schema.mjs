#!/usr/bin/env node
/**
 * Apply supabase/schema.sql to the database in DATABASE_URL.
 *
 *   node scripts/apply-schema.mjs
 *
 * The same file can be pasted into the Supabase SQL editor by hand; this is
 * just the quicker route. It is safe to run more than once.
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import pg from 'pg'

function loadEnv() {
  const file = path.resolve(process.cwd(), '.env')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
  }
}

loadEnv()

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('DATABASE_URL missing. Put it in .env (see .env.example).')
  process.exit(1)
}

const sqlPath = path.resolve(process.cwd(), 'supabase/schema.sql')
const sql = fs.readFileSync(sqlPath, 'utf8')

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 20000,
})

try {
  await client.connect()
  console.log('connected')
  await client.query(sql)
  console.log('schema applied')

  const t = await client.query(
    "select table_name from information_schema.tables" +
    " where table_schema = 'public' order by table_name",
  )
  console.log('tables : ' + t.rows.map((r) => r.table_name).join(', '))

  const p = await client.query(
    'select tablename, count(*)::int as policies from pg_policies' +
    " where schemaname = 'public' group by tablename order by tablename",
  )
  for (const row of p.rows) {
    console.log('  RLS ' + row.tablename + ': ' + row.policies + ' policies')
  }
} catch (err) {
  console.error('FAILED:', err.message)
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
