export const audienceSchema = 'CREATE TABLE IF NOT EXISTS audience_daily (day TEXT NOT NULL, country TEXT NOT NULL, action TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY(day,country,action)) WITHOUT ROWID'
export async function recordAction(db:D1Database, request:Request, action:'town'|'firework'|'lantern'|'capsule'|'garden'|'egg') {
  const code = request.cf?.country
  const country = typeof code === 'string' && /^[A-Z]{2}$/.test(code) && code !== 'XX' ? code : 'ZZ'
  const day = new Date(Date.now()+21600000).toISOString().slice(0,10)
  try {
    await db.prepare('INSERT INTO audience_daily(day,country,action,total) VALUES(?,?,?,1) ON CONFLICT(day,country,action) DO UPDATE SET total=total+1').bind(day,country,action).run()
  } catch { console.warn('Country counter unavailable') }
}
