// Keep session management and token rotation in supabase-js, with a same-origin transport.
export async function cloudTransport(resource, init) {
  const request = new Request(resource, init);
  const {pathname, searchParams} = new URL(request.url);
  const action = pathname === '/auth/v1/token'
    ? ({password:'login',refresh_token:'refresh'})[searchParams.get('grant_type')]
    : ({
        '/auth/v1/user':'user',
        '/auth/v1/logout':'logout',
        '/rest/v1/cardcard_state':'state',
        '/rest/v1/rpc/cardcard_save':'save'
      })[pathname];
  if (!action) throw Error('Unsupported CardCard operation');
  const headers = {'Content-Type':'application/json'};
  const auth = request.headers.get('authorization');
  if (auth && action !== 'login' && action !== 'refresh') headers.Authorization = auth;
  const raw = await request.text();
  return fetch('/api/cardcard', {
    method:'POST', headers, signal:request.signal, cache:'no-store',
    body:JSON.stringify({action,input:raw ? JSON.parse(raw) : undefined})
  });
}
