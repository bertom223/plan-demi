// Relais Strava pour l'app « Plan demi-marathon ».
// Il garde la clé secrète Strava et le jeton de connexion à l'abri (jamais dans le téléphone ni sur GitHub),
// et répond seulement à l'app qui connaît la CLÉ DE L'APP.
//
// Réglages à faire dans Cloudflare (voir INSTALLATION.md) :
//   Variables : STRAVA_CLIENT_ID, ALLOWED_ORIGIN (ex. https://ton-nom.github.io)
//   Secrets   : STRAVA_CLIENT_SECRET, APP_KEY
//   KV        : un espace de noms relié sous le nom DEMI_KV

const STRAVA = 'https://www.strava.com';

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
      'Access-Control-Allow-Headers': 'X-App-Key, Content-Type',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
    const page = (title, text, status = 200) =>
      new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>` +
        `<body style="font:17px system-ui;padding:32px;max-width:520px;margin:auto;color:#2b1118;background:#fff6f7"><h1 style="color:#e2264f">${title}</h1><p>${text}</p></body>`,
        { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

    try {
      if (!env.STRAVA_CLIENT_ID || !env.STRAVA_CLIENT_SECRET || !env.APP_KEY || !env.ALLOWED_ORIGIN || !env.DEMI_KV)
        return page('Relais incomplet', 'Il manque un réglage (variables, secrets ou KV). Revois les étapes du guide.', 500);

      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

      const keyOk = k => typeof k === 'string' && k.length >= 12 && safeEqual(k, env.APP_KEY);

      // 1. Démarrer la connexion Strava (ouvert dans le navigateur à partir de l'app)
      if (url.pathname === '/connect') {
        if (!keyOk(url.searchParams.get('key'))) return page('Accès refusé', 'La clé de l’app ne correspond pas.', 401);
        const back = url.searchParams.get('back') || env.ALLOWED_ORIGIN + '/';
        if (!back.startsWith(env.ALLOWED_ORIGIN + '/')) return page('Adresse refusée', 'Le retour doit se faire vers ton app.', 400);
        const state = crypto.randomUUID();
        await env.DEMI_KV.put('state:' + state, back, { expirationTtl: 900 });
        const auth = new URL(STRAVA + '/oauth/authorize');
        auth.search = new URLSearchParams({
          client_id: env.STRAVA_CLIENT_ID, response_type: 'code', approval_prompt: 'auto',
          scope: 'read,activity:read_all', redirect_uri: url.origin + '/callback', state,
        }).toString();
        return Response.redirect(auth.toString(), 302);
      }

      // 2. Retour de Strava après l'autorisation
      if (url.pathname === '/callback') {
        const state = url.searchParams.get('state') || '';
        const back = state && await env.DEMI_KV.get('state:' + state);
        if (!back) return page('Lien expiré', 'Recommence à partir de l’app : Réglages › Connecter mon compte Strava.', 400);
        await env.DEMI_KV.delete('state:' + state);
        if (url.searchParams.get('error')) return page('Connexion annulée', 'Strava n’a pas été connecté. Tu peux réessayer à partir de l’app.', 400);
        const scope = url.searchParams.get('scope') || '';
        if (!scope.includes('activity:read')) return page('Autorisation incomplète', 'Coche l’accès aux activités quand Strava te le demande, puis réessaie.', 400);
        const tok = await stravaToken(env, { grant_type: 'authorization_code', code: url.searchParams.get('code') || '' });
        await env.DEMI_KV.put('tokens', JSON.stringify({
          access_token: tok.access_token, refresh_token: tok.refresh_token, expires_at: tok.expires_at,
          athlete: tok.athlete ? (tok.athlete.firstname || '') : '',
        }));
        const dest = new URL(back); dest.searchParams.set('strava', 'ok');
        return Response.redirect(dest.toString(), 302);
      }

      // Tout le reste est réservé à l'app (en-tête X-App-Key)
      if (!keyOk(req.headers.get('X-App-Key'))) return json({ error: 'cle' }, 401);

      if (url.pathname === '/status') {
        const t = JSON.parse(await env.DEMI_KV.get('tokens') || 'null');
        return json({ connected: !!t, athlete: t ? t.athlete : null });
      }

      if (url.pathname === '/activities') {
        const access = await accessToken(env);
        if (!access) return json({ error: 'non_connecte' }, 409);
        const after = Math.max(0, parseInt(url.searchParams.get('after') || '0', 10) || 0);
        const out = [];
        for (let page = 1; page <= 3; page++) {
          const r = await fetch(`${STRAVA}/api/v3/athlete/activities?after=${after}&per_page=100&page=${page}`,
            { headers: { Authorization: 'Bearer ' + access } });
          if (r.status === 429) return json({ error: 'limite' }, 429);
          if (!r.ok) return json({ error: 'strava', status: r.status }, 502);
          const list = await r.json();
          for (const a of list) out.push({
            id: String(a.id), name: a.name, sport_type: a.sport_type || a.type,
            start_local: String(a.start_date_local || '').replace('Z', ''),
            summary: { distance: a.distance || 0, moving_time: a.moving_time || 0 },
          });
          if (list.length < 100) break;
        }
        return json({ activities: out });
      }

      if (url.pathname === '/backup') {
        if (req.method === 'PUT') {
          const body = await req.text();
          if (body.length > 5_000_000) return json({ error: 'trop_gros' }, 413);
          JSON.parse(body); // refuse ce qui n'est pas du JSON
          await env.DEMI_KV.put('backup', body);
          return json({ ok: true });
        }
        const b = await env.DEMI_KV.get('backup');
        return new Response(b || 'null', { headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
      }

      return json({ error: 'introuvable' }, 404);
    } catch (e) {
      return json({ error: 'relais', detail: String(e && e.message || e).slice(0, 200) }, 500);
    }
  },
};

async function stravaToken(env, params) {
  const r = await fetch(STRAVA + '/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, ...params }).toString(),
  });
  if (!r.ok) throw new Error('Strava a refusé le jeton (' + r.status + ')');
  return r.json();
}

// Renvoie un jeton d'accès valide, en le renouvelant au besoin.
async function accessToken(env) {
  const t = JSON.parse(await env.DEMI_KV.get('tokens') || 'null');
  if (!t) return null;
  if (t.expires_at - 120 > Date.now() / 1000) return t.access_token;
  const n = await stravaToken(env, { grant_type: 'refresh_token', refresh_token: t.refresh_token });
  await env.DEMI_KV.put('tokens', JSON.stringify({ ...t, access_token: n.access_token, refresh_token: n.refresh_token, expires_at: n.expires_at }));
  return n.access_token;
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
