// Only fixed CardCard operations reach the shared project. Never forward a client URL.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const url = process.env.CARDCARD_SUPABASE_URL?.trim();
  const apikey = process.env.CARDCARD_SUPABASE_ANON_KEY?.trim();
  const email = process.env.CARDCARD_OWNER_EMAIL?.trim();
  if (!url || !apikey?.startsWith('sb_publishable_') || !email) return res.status(503).end();

  const {action, input} = req.body ?? {};
  const headers = {apikey, 'Content-Type':'application/json'};
  let path, body;
  if (action === 'login' && typeof input?.password === 'string' && input.password) {
    path = '/auth/v1/token?grant_type=password';
    body = {email, password:input.password};
  } else if (action === 'refresh' && typeof input?.refresh_token === 'string') {
    path = '/auth/v1/token?grant_type=refresh_token';
    body = {refresh_token:input.refresh_token};
  } else {
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) return res.status(401).json({message:'Login required'});
    headers.Authorization = auth;
    switch (action) {
      case 'logout': path = '/auth/v1/logout?scope=local'; body = {}; break;
      case 'user': path = '/auth/v1/user'; break;
      case 'state':
        // RLS limits the result to auth.uid(). No user-supplied table, filter or columns.
        path = '/rest/v1/cardcard_state?select=data,revision';
        break;
      case 'save':
        path = '/rest/v1/rpc/cardcard_save';
        body = {expected:input?.expected, payload:input?.payload, event_id:input?.event_id};
        break;
      default: return res.status(400).end();
    }
  }
  try {
    const result = await fetch(url + path, {
      method:body ? 'POST' : 'GET', headers, body:JSON.stringify(body),
      redirect:'error', signal:AbortSignal.timeout(15000)
    });
    res.setHeader('Content-Type','application/json');
    return res.status(result.status).end(await result.text());
  } catch {
    return res.status(502).json({message:'Network unavailable'});
  }
}
