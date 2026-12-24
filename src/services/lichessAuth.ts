const CLIENT_ID = 'lichess-coach-pwa';
const SCOPES = 'board:play challenge:write preference:read';
const TOKEN_KEY = 'lc_oauth_token';
const VERIFIER_KEY = 'lc_oauth_verifier';

function base64UrlEncode(bytes: Uint8Array): string {
  let str = '';
  for (const b of bytes) {
    str += String.fromCharCode(b);
  }
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

function getRedirectUri(): string {
  return `${window.location.origin}/`;
}

export function getStoredAccessToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function clearStoredAccessToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export async function startLichessLogin(): Promise<void> {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = base64UrlEncode(randomBytes);
  sessionStorage.setItem(VERIFIER_KEY, verifier);

  const challenge = await createCodeChallenge(verifier);
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: getRedirectUri(),
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });

  window.location.href = `https://lichess.org/oauth?${params.toString()}`;
}

export async function handleOAuthCallbackIfPresent(): Promise<{
  token: string;
  username: string;
} | null> {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  if (!code) return null;

  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);

  // Clean URL immediately
  url.searchParams.delete('code');
  url.searchParams.delete('state');
  window.history.replaceState({}, document.title, url.pathname + url.search);

  if (!verifier) {
    throw new Error('Sessione OAuth scaduta, riprova il login.');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: getRedirectUri(),
    client_id: CLIENT_ID,
  });

  const tokenRes = await fetch('https://lichess.org/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    throw new Error(`Autenticazione Lichess fallita (${tokenRes.status}).`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token: string };
  localStorage.setItem(TOKEN_KEY, tokenJson.access_token);

  const accountRes = await fetch('https://lichess.org/api/account', {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });

  if (!accountRes.ok) {
    throw new Error('Impossibile leggere il profilo Lichess.');
  }

  const account = (await accountRes.json()) as { username: string };
  return { token: tokenJson.access_token, username: account.username };
}

export async function fetchAuthenticatedUsername(token: string): Promise<string | null> {
  const res = await fetch('https://lichess.org/api/account', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { username?: string };
  return data.username ?? null;
}
