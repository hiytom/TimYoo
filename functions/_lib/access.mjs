import { createRemoteJWKSet, jwtVerify } from 'jose';

const keySets = new Map();

function remoteKeys(issuer) {
  if (!keySets.has(issuer)) {
    keySets.set(issuer, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer), { timeoutDuration: 5000 }));
  }
  return keySets.get(issuer);
}

export async function dashboardAuthorized(request, env, getKeys = remoteKeys) {
  const issuer = env.ACCESS_TEAM_URL?.trim().replace(/\/$/, '');
  const audience = env.ACCESS_AUD?.trim();
  const email = env.DASHBOARD_ALLOWED_EMAIL?.trim().toLowerCase();
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!issuer || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) || !audience || !email || !token) return false;
  try {
    const { payload } = await jwtVerify(token, getKeys(issuer), {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'sub', 'email'],
    });
    return typeof payload.email === 'string' && payload.email.toLowerCase() === email;
  } catch {
    return false;
  }
}
