#!/usr/bin/env node
/**
 * Promote an existing account to admin, and give it a queue slice.
 *
 *   node scripts/make-admin.mjs you@company.com
 *   node scripts/make-admin.mjs you@company.com --queue 1-250
 *   node scripts/make-admin.mjs mate@company.com --caller --queue 126-250
 *   node scripts/make-admin.mjs you@company.com --confirm
 *
 * --confirm marks the email as verified. The project has email confirmation
 * switched on, so a brand-new account cannot sign in until either the
 * confirmation link is clicked or this flag is used.
 *
 * The account has to exist first: sign up in the app, then run this.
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

const args = process.argv.slice(2)
const email = args.find((a) => !a.startsWith('--'))
const asCaller = args.includes('--caller')
const confirm = args.includes('--confirm')

const qFlag = args.indexOf('--queue')
const queueArg = qFlag >= 0 ? args[qFlag + 1] : null

if (!email) {
  console.error('Usage: node scripts/make-admin.mjs <email> [--caller] [--queue 1-250] [--confirm]')
  process.exit(1)
}

let queueStart = null
let queueEnd = null
if (queueArg) {
  const m = queueArg.match(/^(\d+)\s*-\s*(\d+)$/)
  if (!m) {
    console.error('--queue must look like 1-250')
    process.exit(1)
  }
  queueStart = Number(m[1])
  queueEnd = Number(m[2])
}

const role = asCaller ? 'caller' : 'admin'

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})

try {
  await client.connect()

  const found = await client.query(
    'select id, email, email_confirmed_at from auth.users where lower(email) = lower($1)',
    [email],
  )

  if (found.rowCount === 0) {
    console.error(`No account for ${email}.`)
    console.error('Sign up in the app first, then run this again.')
    process.exitCode = 1
  } else {
    const user = found.rows[0]
    console.log('account       : ' + user.email)

    if (confirm && !user.email_confirmed_at) {
      await client.query(
        'update auth.users set email_confirmed_at = now() where id = $1',
        [user.id],
      )
      console.log('confirmed     : yes (was unconfirmed)')
    } else {
      console.log('confirmed     : ' + (user.email_confirmed_at ? 'already' : 'NO — pass --confirm or click the email link'))
    }

    await client.query(
      `insert into public.user_roles (user_id, email, role) values ($1, $2, $3)
       on conflict (user_id) do update set role = excluded.role, email = excluded.email`,
      [user.id, user.email, role],
    )
    console.log('role          : ' + role)

    await client.query(
      'insert into public.user_state (user_id) values ($1) on conflict (user_id) do nothing',
      [user.id],
    )

    if (queueStart != null) {
      const dupe = await client.query(
        'select 1 from public.assignments where user_id = $1 and queue_start = $2 and queue_end = $3',
        [user.id, queueStart, queueEnd],
      )
      if (dupe.rowCount === 0) {
        await client.query(
          'insert into public.assignments (user_id, queue_start, queue_end) values ($1, $2, $3)',
          [user.id, queueStart, queueEnd],
        )
        console.log('queue         : ' + queueStart + '-' + queueEnd + ' assigned')
      } else {
        console.log('queue         : ' + queueStart + '-' + queueEnd + ' already assigned')
      }
    }

    const slices = await client.query(
      'select queue_start, queue_end from public.assignments where user_id = $1 order by queue_start',
      [user.id],
    )
    console.log(
      'all slices    : ' +
        (slices.rows.map((r) => r.queue_start + '-' + r.queue_end).join(', ') || 'none'),
    )
  }
} catch (err) {
  console.error('Failed:', err.message)
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
