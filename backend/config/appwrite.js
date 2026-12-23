const crypto = require('crypto');
const logger = require('../utils/logger');

function getAppwriteSettings() {
  return {
    endpoint: (process.env.APPWRITE_ENDPOINT || '').trim().replace(/\/+$/, ''),
    projectId: (process.env.APPWRITE_PROJECT_ID || '').trim(),
    apiKey: (process.env.APPWRITE_API_KEY || '').trim()
  };
}

function isSafeAppwriteEndpoint(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    return parsed.protocol === 'http:' && process.env.NODE_ENV !== 'production' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  } catch (_) {
    return false;
  }
}

function isAppwriteConfigured() {
  const { endpoint, projectId } = getAppwriteSettings();
  return Boolean(
    endpoint &&
    projectId &&
    !projectId.includes('your_appwrite') &&
    !endpoint.includes('your_appwrite') &&
    isSafeAppwriteEndpoint(endpoint)
  );
}

function appwriteHeaders(includeApiKey = false) {
  const { projectId, apiKey } = getAppwriteSettings();
  const headers = {
    'Content-Type': 'application/json',
    'X-Appwrite-Project': projectId
  };
  if (includeApiKey && apiKey) {
    headers['X-Appwrite-Key'] = apiKey;
  }
  return headers;
}

async function createAppwriteEmailToken(email, userId = null) {
  if (!isAppwriteConfigured()) {
    throw new Error('APPWRITE_NOT_CONFIGURED');
  }
  const { endpoint } = getAppwriteSettings();
  const targetUserId = userId || `usr_${crypto.randomBytes(8).toString('hex')}`;

  const res = await fetch(`${endpoint}/account/tokens/email`, {
    method: 'POST',
    headers: appwriteHeaders(false),
    body: JSON.stringify({
      userId: targetUserId,
      email: String(email).trim().toLowerCase()
    }),
    signal: AbortSignal.timeout(8000)
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `Appwrite createEmailToken failed (${res.status})`);
  }

  logger.info(`🔐 [Appwrite OTP] Email token created for ${email} (userId: ${data.userId})`);
  return {
    userId: data.userId,
    expire: data.expire,
    phrase: data.phrase || null
  };
}

async function verifyAppwriteTokenSession(userId, secret) {
  if (!isAppwriteConfigured()) {
    throw new Error('APPWRITE_NOT_CONFIGURED');
  }
  const { endpoint } = getAppwriteSettings();

  const res = await fetch(`${endpoint}/account/sessions/token`, {
    method: 'POST',
    headers: appwriteHeaders(false),
    body: JSON.stringify({
      userId: String(userId).trim(),
      secret: String(secret).trim()
    }),
    signal: AbortSignal.timeout(8000)
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `Appwrite OTP verification failed (${res.status})`);
  }

  return {
    sessionId: data.$id,
    userId: data.userId,
    expire: data.expire,
    provider: data.provider || 'email'
  };
}

module.exports = {
  isAppwriteConfigured,
  createAppwriteEmailToken,
  verifyAppwriteTokenSession,
  getAppwriteConfig: () => {
    const { endpoint, projectId } = getAppwriteSettings();
    return {
      configured: isAppwriteConfigured(),
      endpoint: endpoint || null,
      projectId: projectId || null
    };
  }
};
