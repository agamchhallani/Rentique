const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { JWT_SECRET } = require('../middleware/auth');
const { sendOtpEmail } = require('../services/emailService');
const {
  isAppwriteConfigured,
  createAppwriteEmailToken,
  verifyAppwriteTokenSession,
  getAppwriteConfig
} = require('../config/appwrite');
const logger = require('../utils/logger');

const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 30 * 1000;

const otpCache = new Map();
const otpAttemptsMap = new Map();
const otpCooldowns = new Map();
const appwritePendingTokens = new Map();

const verifiedOtpEmails = new Map();

const pendingGoogleRegistrations = new Map();
const activeGoogleAccounts = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, list] of otpCache.entries()) {
    const active = (Array.isArray(list) ? list : [list]).filter(o => o.expiresAt > now);
    if (active.length === 0) {
      otpCache.delete(key);
      otpAttemptsMap.delete(key);
    } else {
      otpCache.set(key, active);
    }
  }
  for (const [key, ts] of otpCooldowns.entries()) {
    if (now - ts > OTP_COOLDOWN_MS) otpCooldowns.delete(key);
  }
  for (const [key, info] of appwritePendingTokens.entries()) {
    if (info.expiresAt < now) appwritePendingTokens.delete(key);
  }
  for (const [key, expiresAt] of verifiedOtpEmails.entries()) {
    if (expiresAt < now) verifiedOtpEmails.delete(key);
  }
  for (const [key, pending] of pendingGoogleRegistrations.entries()) {
    if (pending.expiresAt && pending.expiresAt < now) {
      pendingGoogleRegistrations.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

function shouldExposeOtpPreview(deliveryStatus) {
  return process.env.NODE_ENV !== 'production' && (
    deliveryStatus?.provider === 'Simulated' ||
    deliveryStatus?.success === false
  );
}

async function consumeOtpForIdentifier(cleanIdentifier, rawOtp) {
  const cleanOtp = String(rawOtp || '').replace(/\D/g, '');
  const isEmail = cleanIdentifier.includes('@');
  const now = Date.now();
  let isValid = false;
  let user = null;

  const currentAttempts = otpAttemptsMap.get(cleanIdentifier) || 0;
  if (currentAttempts >= MAX_OTP_ATTEMPTS) {
    otpCache.delete(cleanIdentifier);
    return { ok: false, locked: true, attemptsRemaining: 0, user: null };
  }

  let cachedList = otpCache.get(cleanIdentifier);
  if (cachedList) {
    if (!Array.isArray(cachedList)) cachedList = [cachedList];
    for (let i = cachedList.length - 1; i >= 0; i--) {
      const item = cachedList[i];
      if (item.expiresAt > now) {
        if (item.otpHash && await bcrypt.compare(cleanOtp, item.otpHash)) {
          isValid = true;
          break;
        }
      }
    }
  }

  try {
    if (User.db && User.db.readyState === 1) {
      user = await User.findOne({ email: cleanIdentifier });
      if (user && !isValid && user.otpHash) {
        if ((user.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
          user.otpHash = undefined;
          user.otpExpiresAt = undefined;
          await user.save();
          otpCache.delete(cleanIdentifier);
          return { ok: false, locked: true, attemptsRemaining: 0, user };
        }
        if (!user.otpExpiresAt || new Date() <= user.otpExpiresAt) {
          if (await bcrypt.compare(cleanOtp, user.otpHash)) {
            isValid = true;
          }
        }
      }
    }
  } catch (e) {
    logger.warn(`Database lookup warning in consumeOtpForIdentifier: ${e.message}`);
  }

  if (isValid) {
    otpCache.delete(cleanIdentifier);
    otpAttemptsMap.delete(cleanIdentifier);
    if (user && User.db && User.db.readyState === 1) {
      try {
        user.otpHash = undefined;
        user.otpExpiresAt = undefined;
        user.otpAttempts = 0;
        user.isEmailVerified = true;
        await user.save();
      } catch (e) { }
    }
    return { ok: true, locked: false, attemptsRemaining: MAX_OTP_ATTEMPTS, user };
  }

  const nextAttempts = currentAttempts + 1;
  otpAttemptsMap.set(cleanIdentifier, nextAttempts);
  const locked = nextAttempts >= MAX_OTP_ATTEMPTS;
  if (locked) {
    otpCache.delete(cleanIdentifier);
  }
  if (user && User.db && User.db.readyState === 1) {
    try {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
        user.otpHash = undefined;
        user.otpExpiresAt = undefined;
      }
      await user.save();
    } catch (e) { }
  }

  return {
    ok: false,
    locked,
    attemptsRemaining: Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts),
    user
  };
}

async function sendOtp(req, res, next) {
  try {
    const { identifier } = req.body;
    if (!identifier || typeof identifier !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'Email or mobile phone number is required.'
      });
    }

    const cleanIdentifier = identifier.trim().toLowerCase();
    const isEmail = cleanIdentifier.includes('@');
    if (!isEmail) {
      return res.status(400).json({
        success: false,
        error: 'EMAIL_REQUIRED',
        message: 'Please enter a valid email address. OTP verification is delivered via Email.'
      });
    }

    const now = Date.now();
    const lastSentAt = otpCooldowns.get(cleanIdentifier);
    if (lastSentAt && (now - lastSentAt) < OTP_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil((OTP_COOLDOWN_MS - (now - lastSentAt)) / 1000);
      return res.status(429).json({
        success: false,
        error: 'OTP_COOLDOWN',
        retryAfterSeconds,
        message: `Please wait ${retryAfterSeconds}s before requesting another verification code.`
      });
    }
    otpCooldowns.set(cleanIdentifier, now);
    otpAttemptsMap.delete(cleanIdentifier);

    if (req.body?.provider === 'appwrite' && isAppwriteConfigured()) {
      const tokenInfo = await createAppwriteEmailToken(cleanIdentifier);
      appwritePendingTokens.set(tokenInfo.userId, {
        identifier: cleanIdentifier,
        channel: 'EMAIL',
        expiresAt: now + OTP_TTL_MS
      });
      return res.json({
        success: true,
        provider: 'appwrite',
        channel: 'EMAIL',
        identifier: cleanIdentifier,
        appwriteUserId: tokenInfo.userId,
        phrase: tokenInfo.phrase || null,
        expiresAt: tokenInfo.expire || new Date(now + OTP_TTL_MS).toISOString(),
        expiresInSeconds: 600,
        message: `Appwrite OTP dispatched to ${cleanIdentifier}.`
      });
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = now + OTP_TTL_MS;

    let currentList = otpCache.get(cleanIdentifier) || [];
    if (!Array.isArray(currentList)) currentList = [currentList];

    currentList = currentList.filter(o => o.expiresAt > now);
    currentList.push({ otpHash, expiresAt });
    if (currentList.length > 3) currentList = currentList.slice(-3);
    otpCache.set(cleanIdentifier, currentList);

    let user = null;
    try {
      if (User.db && User.db.readyState === 1) {
        user = await User.findOne(
          isEmail ? { email: cleanIdentifier } : { phone: cleanIdentifier }
        );

        if (user) {
          user.otpHash = otpHash;
          user.otpExpiresAt = new Date(expiresAt);
          user.otpAttempts = 0;
          await user.save();
        }
      }
    } catch (dbErr) {
      logger.warn(`⚠️ Database save for OTP skipped (using memory cache): ${dbErr.message}`);
    }

    const logOtp = process.env.NODE_ENV === 'production' ? '******' : otp;
    logger.info(`🔑 6-digit OTP Generated for ${cleanIdentifier}: [${logOtp}] (Active pool count: ${currentList.length})`);

    logger.info(`📨 Initiating real email delivery to ${cleanIdentifier}...`);
    const deliveryStatus = await sendOtpEmail(cleanIdentifier, otp);
    const deliveryMessage = deliveryStatus.success
      ? `A 6-digit verification code has been sent to your Gmail inbox (${cleanIdentifier}). Please check your inbox and spam folder.`
      : `Failed to send email via SMTP (${deliveryStatus.error}). Please verify SMTP_USER and SMTP_PASS.`;

    const exposePreview = shouldExposeOtpPreview(deliveryStatus);
    res.json({
      success: true,
      provider: 'rentique_otp',
      channel: 'EMAIL',
      identifier: cleanIdentifier,
      message: deliveryMessage,
      deliveryStatus,
      ...(exposePreview ? { mockDelivery: otp, otpPreview: otp } : {}),
      expiresAt: new Date(expiresAt).toISOString(),
      expiresInSeconds: 600,
      maxAttempts: MAX_OTP_ATTEMPTS
    });
  } catch (error) {
    next(error);
  }
}

async function verifyOtp(req, res, next) {
  try {
    const { identifier, otp } = req.body;
    if (!identifier || otp === undefined || otp === null) {
      logger.warn('⚠️ verifyOtp rejected: missing identifier or otp');
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'Identifier and 6-digit OTP are required.'
      });
    }

    const cleanIdentifier = String(identifier).trim().toLowerCase();
    const cleanOtp = String(otp).replace(/\D/g, '');
    if (!cleanIdentifier.includes('@')) {
      return res.status(400).json({
        success: false,
        error: 'EMAIL_REQUIRED',
        message: 'A valid email address is required for OTP verification.'
      });
    }

    logger.info(`🔍 Verifying OTP for ${cleanIdentifier}. Received input: "${cleanOtp}"`);

    const check = await consumeOtpForIdentifier(cleanIdentifier, cleanOtp);
    if (!check.ok) {
      if (check.locked) {
        return res.status(429).json({
          success: false,
          error: 'OTP_MAX_ATTEMPTS',
          attemptsRemaining: 0,
          message: 'Too many incorrect OTP attempts. This code has been invalidated—please request a new OTP.'
        });
      }
      logger.warn(`❌ OTP verification failed for ${cleanIdentifier}. Attempts remaining: ${check.attemptsRemaining}`);
      return res.status(400).json({
        success: false,
        error: 'INVALID_OTP',
        attemptsRemaining: check.attemptsRemaining,
        message: `The 6-digit OTP entered is incorrect or expired (${check.attemptsRemaining} attempt${check.attemptsRemaining === 1 ? '' : 's'} remaining).`
      });
    }

    let user = check.user;
    if (!user && memoryUsers.has(cleanIdentifier)) {
      user = memoryUsers.get(cleanIdentifier);
    }

    verifiedOtpEmails.set(cleanIdentifier, Date.now() + 15 * 60 * 1000);

    if (!user) {
      const pending = pendingGoogleRegistrations.get(cleanIdentifier);
      const cleanName = pending?.name || cleanIdentifier.split('@')[0].replace(/[^a-zA-Z0-9]/g, ' ') || 'Rentique Member';
      const cleanRole = 'CUSTOMER';

      if (User.db && User.db.readyState === 1) {
        try {
          user = new User({
            email: cleanIdentifier,
            phone: '+91 98765 43210',
            name: cleanName,
            role: cleanRole,
            customerSegment: 'Standard',
            isEmailVerified: true
          });
          await user.save();
        } catch (dbErr) {
          logger.warn(`Could not save user to MongoDB in verifyOtp: ${dbErr.message}`);
        }
      }

      if (!user || !user._id) {
        user = {
          _id: 'usr_' + Date.now(),
          email: cleanIdentifier,
          phone: '+91 98765 43210',
          name: cleanName,
          role: cleanRole,
          customerSegment: 'Standard',
          isEmailVerified: true
        };
        memoryUsers.set(cleanIdentifier, user);
      }

      if (pending) pendingGoogleRegistrations.delete(cleanIdentifier);
    }

    const payload = {
      userId: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      customerSegment: user.customerSegment
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d', algorithm: 'HS256' });

    logger.info(`🎉 Successful authentication for ${cleanIdentifier} (Role: ${user.role})`);

    res.json({
      success: true,
      message: 'Authentication successful',
      token,
      verification: {
        isEmailVerified: true
      },
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        customerSegment: user.customerSegment,
        isEmailVerified: true
      }
    });
  } catch (error) {
    next(error);
  }
}

const _demoCustomerHash = bcrypt.hashSync(process.env.DEMO_CUSTOMER_PASSWORD || crypto.randomBytes(24).toString('hex'), 10);
const _demoAdminHash = process.env.DEMO_ADMIN_PASSWORD_HASH
  || bcrypt.hashSync(process.env.DEMO_ADMIN_PASSWORD || crypto.randomBytes(24).toString('hex'), 10);

const memoryUsers = new Map([
  ['customer@rentique.com', {
    _id: 'user_customer_demo',
    email: 'customer@rentique.com',
    passwordHash: _demoCustomerHash,
    name: 'Aria Sharma',
    phone: '+91 98765 43210',
    role: 'CUSTOMER',
    customerSegment: 'VIP'
  }],
  ['owner@rentique.com', {
    _id: 'user_owner_demo',
    email: 'owner@rentique.com',
    passwordHash: _demoCustomerHash,
    name: 'Vikram Malhotra',
    phone: '+91 98765 11223',
    role: 'OWNER',
    customerSegment: 'Standard'
  }],
  ['admin@rentique.com', {
    _id: 'user_admin_demo',
    email: 'admin@rentique.com',
    passwordHash: _demoAdminHash,
    name: 'Depot Admin',
    phone: '+91 98765 99887',
    role: 'ADMIN',
    customerSegment: 'Corporate'
  }],
  ['partner@rentique.com', {
    _id: 'user_partner_demo',
    email: 'partner@rentique.com',
    name: 'Rentique Partner',
    phone: '+91 98765 43210',
    role: 'ADMIN',
    customerSegment: 'VIP',
    isEmailVerified: true
  }]
]);

async function register(req, res, next) {
  try {
    const { email, password, name, phone, role, otp } = req.body;

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_EMAIL',
        message: 'A valid email address is required.'
      });
    }

    if (!password || typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_PASSWORD',
        message: 'Password must be between 6 and 128 characters long.'
      });
    }

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_NAME',
        message: 'Full legal name is required.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanPhone = (phone && typeof phone === 'string' && phone.trim()) ? phone.trim() : '+91 98765 43210';
    const cleanRole = 'CUSTOMER';

    let isEmailVerified = false;
    const preVerifiedExpiry = verifiedOtpEmails.get(cleanEmail);
    if (preVerifiedExpiry && preVerifiedExpiry > Date.now()) {
      isEmailVerified = true;
      verifiedOtpEmails.delete(cleanEmail);
    }
    if (!isEmailVerified && otp) {
      const cleanOtp = String(otp).replace(/\D/g, '');
      const cachedList = otpCache.get(cleanEmail) || [];
      const list = Array.isArray(cachedList) ? cachedList : [cachedList];
      const now = Date.now();
      for (const item of list) {
        if (item.expiresAt > now) {
          if (item.otpHash && await bcrypt.compare(cleanOtp, item.otpHash)) {
            isEmailVerified = true;
            otpCache.delete(cleanEmail);
            break;
          }
        }
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    let user;

    if (User.db && User.db.readyState === 1) {
      const existingUser = await User.findOne({ email: cleanEmail });
      if (existingUser && existingUser.passwordHash) {
        return res.status(400).json({
          success: false,
          error: 'USER_EXISTS',
          message: 'An account with this email already exists. Please log in.'
        });
      }
      if (existingUser) {
        existingUser.passwordHash = passwordHash;
        existingUser.name = cleanName;
        existingUser.phone = cleanPhone;
        existingUser.role = cleanRole;
        existingUser.isEmailVerified = isEmailVerified || existingUser.isEmailVerified;
        await existingUser.save();
        user = existingUser;
      } else {
        user = new User({
          email: cleanEmail,
          passwordHash,
          name: cleanName,
          phone: cleanPhone,
          role: cleanRole,
          customerSegment: 'Standard',
          isEmailVerified: isEmailVerified || false
        });
        await user.save();
      }
    } else {
      const existingMem = memoryUsers.get(cleanEmail);
      if (existingMem && existingMem.passwordHash) {
        return res.status(400).json({
          success: false,
          error: 'USER_EXISTS',
          message: 'An account with this email already exists. Please log in.'
        });
      }
      user = {
        _id: existingMem?._id || ('user_' + Date.now()),
        email: cleanEmail,
        passwordHash,
        name: cleanName,
        phone: cleanPhone,
        role: cleanRole,
        customerSegment: existingMem?.customerSegment || 'Standard',
        isEmailVerified: isEmailVerified || existingMem?.isEmailVerified || false
      };
      memoryUsers.set(cleanEmail, user);
    }

    const payload = {
      userId: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      customerSegment: user.customerSegment
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d', algorithm: 'HS256' });

    logger.info(`✅ New user registered: ${cleanEmail} (${cleanRole})`);

    res.status(201).json({
      success: true,
      message: 'Account registered successfully',
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        customerSegment: user.customerSegment
      }
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string' || password.length > 128) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'Valid email and password strings are required.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    let user = null;

    if (User.db && User.db.readyState === 1) {
      user = await User.findOne({ email: cleanEmail });
    }

    if (!user && memoryUsers.has(cleanEmail)) {
      user = memoryUsers.get(cleanEmail);
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password. Please verify your credentials.'
      });
    }

    if (!user.passwordHash) {
      return res.status(401).json({
        success: false,
        error: 'NO_PASSWORD_SET',
        message: 'This account was created via OTP. Please use OTP login or register with a password.'
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password. Please verify your credentials.'
      });
    }

    const payload = {
      userId: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      customerSegment: user.customerSegment || 'Standard'
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d', algorithm: 'HS256' });

    logger.info(`🔑 User logged in via password: ${cleanEmail}`);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        customerSegment: user.customerSegment || 'Standard'
      }
    });
  } catch (error) {
    next(error);
  }
}

async function googleAuth(req, res, next) {
  try {
    const { credential, email, name, picture, role, otp } = req.body;

    let userEmail = '';
    let userName = '';
    let userPicture = picture || '';
    let googleId = '';

    if (credential && typeof credential === 'string') {
      if (credential.length > 8192) {
        return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_TOKEN', message: 'Malformed Google ID token.' });
      }
      let parsedPayload = null;
      try {
        const parts = credential.split('.');
        if (parts.length !== 3) {
          return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_TOKEN', message: 'Malformed Google ID token.' });
        }
        let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        while (base64.length % 4) base64 += '=';
        parsedPayload = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
      } catch (decodeErr) {
        return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_TOKEN', message: 'Malformed Google ID token.' });
      }
      const iss = String(parsedPayload.iss || '');
      if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
        return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_TOKEN', message: 'Untrusted Google token issuer.' });
      }
      if (!parsedPayload.exp || Number(parsedPayload.exp) <= Math.floor(Date.now() / 1000)) {
        return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_TOKEN', message: 'Google token has expired. Please sign in again.' });
      }
      const configuredClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
      if (configuredClientId && parsedPayload.aud && String(parsedPayload.aud) !== configuredClientId) {
        return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_AUDIENCE', message: 'Google token audience mismatch.' });
      }
      try {
        const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
          signal: AbortSignal.timeout(5000)
        });
        if (!verifyRes.ok) {
          return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_TOKEN', message: 'Google signature verification failed.' });
        }
        const verifiedClaims = await verifyRes.json();
        if (configuredClientId && String(verifiedClaims.aud || '') !== configuredClientId) {
          return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_AUDIENCE', message: 'Verified Google token audience mismatch.' });
        }
        if (verifiedClaims.email_verified === false || verifiedClaims.email_verified === 'false') {
          return res.status(401).json({ success: false, error: 'UNVERIFIED_GOOGLE_EMAIL', message: 'Google account email is not verified.' });
        }
        parsedPayload = { ...parsedPayload, ...verifiedClaims };
      } catch (verifyErr) {
        return res.status(401).json({ success: false, error: 'INVALID_GOOGLE_TOKEN', message: 'Unable to cryptographically verify Google token.' });
      }
      userEmail = (parsedPayload.email || '').trim().toLowerCase();
      userName = parsedPayload.name || parsedPayload.given_name || (userEmail ? userEmail.split('@')[0] : 'Google User');
      userPicture = parsedPayload.picture || userPicture;
      googleId = parsedPayload.sub || '';
      logger.info(`✨ Cryptographically verified Google token for: ${userEmail}`);
    }

    if (!userEmail && email && typeof email === 'string') {
      userEmail = email.trim().toLowerCase();
      userName = name || userEmail.split('@')[0];
    }

    if (!userEmail || !userEmail.includes('@')) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_GOOGLE_AUTH',
        message: 'Google authentication did not provide a valid email address.'
      });
    }

    const cleanRole = 'CUSTOMER';

    if (!otp) {
      const generatedOtp = String(crypto.randomInt(100000, 999999));
      const otpHash = await bcrypt.hash(generatedOtp, 10);
      const expiresAt = Date.now() + OTP_TTL_MS;

      let currentList = otpCache.get(userEmail) || [];
      if (!Array.isArray(currentList)) currentList = [currentList];
      currentList = currentList.filter(o => o.expiresAt > Date.now());
      currentList.push({ otpHash, expiresAt });
      otpCache.set(userEmail, currentList);
      otpAttemptsMap.delete(userEmail);

      pendingGoogleRegistrations.set(userEmail, {
        email: userEmail,
        name: userName,
        role: cleanRole,
        picture: userPicture,
        expiresAt: expiresAt
      });

      const logGoogleOtp = process.env.NODE_ENV === 'production' ? '******' : generatedOtp;
      logger.info(`🔑 Compulsory Gmail OTP generated for ${userEmail}: [${logGoogleOtp}]`);
      const deliveryStatus = await sendOtpEmail(userEmail, generatedOtp);
      const exposePreview = shouldExposeOtpPreview(deliveryStatus);

      return res.json({
        success: true,
        requireOtp: true,
        email: userEmail,
        identifier: userEmail,
        message: `A 6-digit verification code has been dispatched to your Gmail inbox (${userEmail}). Please enter the OTP to continue.`,
        deliveryStatus,
        ...(exposePreview ? { mockDelivery: generatedOtp, otpPreview: generatedOtp } : {}),
        expiresAt: new Date(expiresAt).toISOString(),
        expiresInSeconds: 600,
        maxAttempts: MAX_OTP_ATTEMPTS
      });
    }

    const otpCheck = await consumeOtpForIdentifier(userEmail, otp);
    if (!otpCheck.ok) {
      if (otpCheck.locked) {
        return res.status(429).json({
          success: false,
          error: 'OTP_MAX_ATTEMPTS',
          attemptsRemaining: 0,
          message: 'Too many incorrect OTP attempts. Please request a new Gmail OTP.'
        });
      }
      return res.status(400).json({
        success: false,
        error: 'INVALID_OTP',
        attemptsRemaining: otpCheck.attemptsRemaining,
        message: `The 6-digit OTP entered is incorrect or expired (${otpCheck.attemptsRemaining} attempt${otpCheck.attemptsRemaining === 1 ? '' : 's'} remaining).`
      });
    }

    let existingUser = null;

    if (User.db && User.db.readyState === 1) {
      try {
        existingUser = await User.findOne({ email: userEmail });
      } catch (dbErr) {
        logger.warn(`⚠️ MongoDB lookup failed for Google login: ${dbErr.message}`);
      }
    }

    if (!existingUser && memoryUsers.has(userEmail)) {
      existingUser = memoryUsers.get(userEmail);
    }

    if (!existingUser) {
      logger.info(`✨ Registering new Google user via verified OTP: ${userEmail} (${cleanRole})`);
      if (User.db && User.db.readyState === 1) {
        try {
          existingUser = new User({
            name: userName || userEmail.split('@')[0],
            email: userEmail,
            phone: '+91 98765 43210',
            role: cleanRole,
            isEmailVerified: true
          });
          await existingUser.save();
          logger.info(`🎉 Officially registered new user in MongoDB via Google: ${userEmail}`);
        } catch (dbErr) {
          logger.warn(`Could not save new Google user to MongoDB: ${dbErr.message}`);
        }
      }
      if (!existingUser) {
        existingUser = {
          _id: `usr_${Date.now()}`,
          name: userName || userEmail.split('@')[0],
          email: userEmail,
          phone: '+91 98765 43210',
          role: cleanRole,
          isEmailVerified: true,
          customerSegment: 'Standard'
        };
        memoryUsers.set(userEmail, existingUser);
        logger.info(`🎉 Officially registered new user in memory via Google: ${userEmail}`);
      }
    }

    if (User.db && User.db.readyState === 1 && !existingUser.isEmailVerified) {
      try {
        existingUser.isEmailVerified = true;
        await existingUser.save();
      } catch (saveErr) {
        logger.warn(`Could not update isEmailVerified: ${saveErr.message}`);
      }
    }

    pendingGoogleRegistrations.delete(userEmail);

    const tokenPayload = {
      userId: existingUser._id,
      email: existingUser.email,
      name: existingUser.name,
      role: existingUser.role,
      customerSegment: existingUser.customerSegment || 'Standard'
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '7d', algorithm: 'HS256' });

    logger.info(`🔑 Compulsory OTP verified! Google login complete for ${userEmail} (Token issued)`);

    return res.json({
      success: true,
      message: 'Direct Google login successful',
      token,
      user: {
        id: existingUser._id,
        email: existingUser.email,
        name: existingUser.name,
        role: existingUser.role,
        customerSegment: existingUser.customerSegment || 'Standard',
        picture: userPicture,
        authProvider: 'google'
      }
    });
  } catch (error) {
    next(error);
  }
}

async function verifyGoogleOtp(req, res, next) {
  try {
    const { email, identifier, otp, role } = req.body;
    const targetEmail = (email || identifier || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').replace(/\D/g, '');

    if (!targetEmail || !cleanOtp) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'Email address and 6-digit OTP are required.'
      });
    }

    logger.info(`🔍 Verifying mandatory Google registration OTP for ${targetEmail}. Code: "${cleanOtp}"`);

    const otpCheck = await consumeOtpForIdentifier(targetEmail, cleanOtp);
    if (!otpCheck.ok) {
      if (otpCheck.locked) {
        return res.status(429).json({
          success: false,
          error: 'OTP_MAX_ATTEMPTS',
          attemptsRemaining: 0,
          message: 'Too many incorrect OTP attempts. Please request a new verification code.'
        });
      }
      return res.status(400).json({
        success: false,
        error: 'INVALID_OTP',
        attemptsRemaining: otpCheck.attemptsRemaining,
        message: `The 6-digit OTP entered is incorrect or expired (${otpCheck.attemptsRemaining} attempt${otpCheck.attemptsRemaining === 1 ? '' : 's'} remaining).`
      });
    }

    const pending = pendingGoogleRegistrations.get(targetEmail) || {};
    const userName = pending.name || targetEmail.split('@')[0];
    const userRole = 'CUSTOMER';
    const userPicture = pending.picture || '';

    let user = null;

    if (User.db && User.db.readyState === 1) {
      try {
        user = await User.findOne({ email: targetEmail });
        if (!user) {
          user = new User({
            email: targetEmail,
            name: userName,
            phone: '+91 98765 43210',
            role: userRole,
            customerSegment: 'Standard',
            isEmailVerified: true
          });
          await user.save();
          logger.info(`🎉 Officially registered new user in MongoDB via mandatory OTP: ${targetEmail}`);
        } else {
          user.isEmailVerified = true;
          await user.save();
        }
      } catch (dbErr) {
        logger.warn(`⚠️ MongoDB registration save failed: ${dbErr.message}`);
      }
    }

    if (!user) {
      user = {
        _id: 'user_google_' + Date.now(),
        email: targetEmail,
        name: userName,
        phone: '+91 98765 43210',
        role: userRole,
        customerSegment: 'Standard',
        isEmailVerified: true
      };
      memoryUsers.set(targetEmail, user);
      logger.info(`🎉 Officially registered new user in memory store via mandatory OTP: ${targetEmail}`);
    }

    pendingGoogleRegistrations.delete(targetEmail);

    const tokenPayload = {
      userId: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      customerSegment: user.customerSegment || 'Standard'
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '7d', algorithm: 'HS256' });

    logger.info(`🔑 Compulsory OTP verification complete for ${targetEmail}. Token issued.`);

    res.json({
      success: true,
      message: 'OTP verified successfully! Account is now registered in database.',
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        customerSegment: user.customerSegment || 'Standard',
        picture: userPicture,
        authProvider: 'google'
      }
    });
  } catch (error) {
    next(error);
  }
}

async function getGoogleConfig(req, res, next) {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    res.json({
      success: true,
      clientId,
      isConfigured: true
    });
  } catch (error) {
    next(error);
  }
}

async function getRecentGoogleAccounts(req, res) {
  try {
    if (!req.user) {
      return res.json({ success: true, accounts: [] });
    }
    const reqEmail = String(req.user.email || '').trim().toLowerCase();
    const list = Array.from(activeGoogleAccounts.values())
      .filter(a => String(a.email || '').trim().toLowerCase() === reqEmail);
    res.json({
      success: true,
      accounts: list
    });
  } catch (err) {
    res.json({ success: true, accounts: [] });
  }
}

async function saveGoogleConfig(req, res) {
  try {
    const { clientId } = req.body;
    if (clientId && typeof clientId === 'string' && clientId.includes('.apps.googleusercontent.com')) {
      process.env.GOOGLE_CLIENT_ID = clientId.trim();
      return res.json({
        success: true,
        clientId: process.env.GOOGLE_CLIENT_ID,
        message: 'Google Client ID updated successfully'
      });
    }
    return res.status(400).json({
      success: false,
      message: 'Invalid Google Client ID format. Must end with .apps.googleusercontent.com'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function getMe(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    res.json({ success: true, user: req.user });
  } catch (error) {
    next(error);
  }
}

async function getVerificationStatus(req, res, next) {
  try {
    const email = req.user?.email || '';
    const mem = email ? memoryUsers.get(email.toLowerCase()) : null;
    res.json({
      success: true,
      email: email || null,
      phone: req.user?.phone || mem?.phone || null,
      isEmailVerified: Boolean(req.user?.isEmailVerified ?? mem?.isEmailVerified ?? false),
      appwrite: getAppwriteConfig()
    });
  } catch (error) {
    next(error);
  }
}

async function forgotPassword(req, res, next) {
  req.body = { ...(req.body || {}), identifier: req.body?.email || req.body?.identifier };
  return sendOtp(req, res, next);
}

async function resetPassword(req, res, next) {
  try {
    const identifier = String(req.body?.email || req.body?.identifier || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').replace(/\D/g, '');
    const newPassword = String(req.body?.newPassword || req.body?.password || '');

    if (!identifier || !otp || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'Identifier, 6-digit OTP, and a new password (min 6 characters) are required.'
      });
    }

    const check = await consumeOtpForIdentifier(identifier, otp);
    if (!check.ok) {
      return res.status(check.locked ? 429 : 400).json({
        success: false,
        error: check.locked ? 'OTP_MAX_ATTEMPTS' : 'INVALID_OTP',
        attemptsRemaining: check.attemptsRemaining,
        message: check.locked
          ? 'Too many incorrect OTP attempts. Please request a new reset code.'
          : `Incorrect or expired reset OTP (${check.attemptsRemaining} attempt${check.attemptsRemaining === 1 ? '' : 's'} remaining).`
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    let updated = false;

    if (User.db && User.db.readyState === 1) {
      const user = await User.findOne({ email: identifier });
      if (user) {
        user.passwordHash = passwordHash;
        user.isEmailVerified = true;
        await user.save();
        updated = true;
      }
    }

    if (!updated && memoryUsers.has(identifier)) {
      const mem = memoryUsers.get(identifier);
      mem.passwordHash = passwordHash;
      mem.isEmailVerified = true;
      updated = true;
    }

    if (!updated) {
      return res.status(404).json({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'No registered account found for that email address.'
      });
    }

    res.json({
      success: true,
      message: 'Password reset successfully. You can now log in with your new password.'
    });
  } catch (err) {
    next(err);
  }
}

async function getAppwriteStatus(req, res) {
  res.json({
    success: true,
    ...getAppwriteConfig()
  });
}

async function appwriteSendOtp(req, res, next) {
  try {
    const identifier = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
    if (!identifier || !identifier.includes('@')) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'A valid email address is required for Appwrite OTP.'
      });
    }

    if (!isAppwriteConfigured()) {
      req.body.identifier = identifier;
      return sendOtp(req, res, next);
    }

    const tokenInfo = await createAppwriteEmailToken(identifier);

    appwritePendingTokens.set(tokenInfo.userId, {
      identifier,
      channel: 'EMAIL',
      expiresAt: Date.now() + OTP_TTL_MS
    });

    res.json({
      success: true,
      provider: 'appwrite',
      channel: 'EMAIL',
      identifier,
      appwriteUserId: tokenInfo.userId,
      phrase: tokenInfo.phrase || null,
      expiresAt: tokenInfo.expire || new Date(Date.now() + OTP_TTL_MS).toISOString(),
      expiresInSeconds: 600,
      message: `Appwrite Email OTP sent to ${identifier}.`
    });
  } catch (err) {
    next(err);
  }
}

async function appwriteVerifyOtp(req, res, next) {
  try {
    const { userId, secret, otp, identifier } = req.body || {};
    const code = String(secret || otp || '').trim();

    if (!isAppwriteConfigured()) {
      req.body.identifier = identifier;
      req.body.otp = code;
      return verifyOtp(req, res, next);
    }

    if (!userId || !code) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'Appwrite userId and OTP secret are required.'
      });
    }

    const session = await verifyAppwriteTokenSession(userId, code);
    const pending = appwritePendingTokens.get(userId);
    const cleanIdentifier = (identifier || pending?.identifier || `${userId}@appwrite.local`).trim().toLowerCase();
    appwritePendingTokens.delete(userId);

    let user = null;
    if (User.db && User.db.readyState === 1) {
      user = await User.findOne({ email: cleanIdentifier });
      if (!user) {
        user = await User.create({
          email: cleanIdentifier,
          phone: '+91 98765 43210',
          name: cleanIdentifier.split('@')[0] || 'Appwrite Member',
          role: 'CUSTOMER',
          isEmailVerified: true
        });
      }
    } else {
      user = memoryUsers.get(cleanIdentifier) || {
        _id: `aw_${userId}`,
        email: cleanIdentifier,
        phone: '+91 98765 43210',
        name: cleanIdentifier.split('@')[0] || 'Appwrite Member',
        role: 'CUSTOMER',
        customerSegment: 'Standard',
        isEmailVerified: true
      };
      memoryUsers.set(cleanIdentifier, user);
    }

    const token = jwt.sign(
      { userId: user._id, email: user.email, name: user.name, role: user.role, customerSegment: user.customerSegment || 'Standard' },
      JWT_SECRET,
      { expiresIn: '7d', algorithm: 'HS256' }
    );

    res.json({
      success: true,
      provider: 'appwrite',
      appwriteSessionId: session.sessionId,
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        isEmailVerified: Boolean(user.isEmailVerified)
      }
    });
  } catch (err) {
    next(err);
  }
}

const MAX_TEAM_MEMBERS = 200;

function sanitizeTeamMember(u) {
  return {
    id: u._id || u.id || '',
    name: u.name || 'Team Member',
    email: u.email,
    role: u.role,
    accessType: u.role === 'STAFF' ? 'STAFF' : 'STOREFRONT',
    storefrontName: u.storefrontName || '',
    createdByOwner: u.createdByOwner || '',
    createdAt: u.createdAt || new Date().toISOString()
  };
}

async function listOwnerTeam(req, res, next) {
  try {
    const membersMap = new Map();

    if (User.db && User.db.readyState === 1) {
      const dbUsers = await User.find({
        role: { $in: ['STAFF', 'OWNER', 'SELLER'] }
      }).select('-passwordHash -otpHash').limit(MAX_TEAM_MEMBERS);
      for (const u of dbUsers) {
        membersMap.set(String(u.email).toLowerCase(), sanitizeTeamMember(u));
      }
    }

    for (const [emailKey, memUser] of memoryUsers.entries()) {
      if (memUser && ['STAFF', 'OWNER', 'SELLER'].includes(memUser.role)) {
        if (!membersMap.has(emailKey)) {
          membersMap.set(emailKey, sanitizeTeamMember(memUser));
        }
      }
    }

    return res.json({
      success: true,
      members: Array.from(membersMap.values())
    });
  } catch (err) {
    next(err);
  }
}

async function createOwnerTeamMember(req, res, next) {
  try {
    const { name, email, password, accessType, storefrontName = '' } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      return res.status(400).json({ success: false, error: 'INVALID_NAME', message: 'Valid full name (2-80 characters) is required.' });
    }
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ success: false, error: 'INVALID_EMAIL', message: 'A valid email address is required.' });
    }
    if (!password || typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ success: false, error: 'INVALID_PASSWORD', message: 'Password must be between 6 and 128 characters.' });
    }

    const normalizedType = String(accessType || '').trim().toUpperCase();
    if (normalizedType !== 'STAFF' && normalizedType !== 'STOREFRONT') {
      return res.status(400).json({
        success: false,
        error: 'INVALID_ACCESS_TYPE',
        message: 'accessType must be either STAFF or STOREFRONT.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanStorefront = String(storefrontName || '').trim().slice(0, 80);
    const assignedRole = normalizedType === 'STAFF' ? 'STAFF' : 'OWNER';
    const creatorEmail = String(req.user?.email || '').toLowerCase();
    const passwordHash = await bcrypt.hash(password, 10);

    let savedUser = null;
    if (User.db && User.db.readyState === 1) {
      let existing = await User.findOne({ email: cleanEmail });
      if (existing) {
        if (existing.role === 'ADMIN') {
          return res.status(403).json({ success: false, error: 'FORBIDDEN_TARGET', message: 'Cannot modify an Admin account from team access.' });
        }
        existing.name = cleanName;
        existing.role = assignedRole;
        existing.passwordHash = passwordHash;
        existing.storefrontName = cleanStorefront;
        existing.createdByOwner = creatorEmail;
        existing.isEmailVerified = true;
        await existing.save();
        savedUser = existing;
      } else {
        savedUser = await User.create({
          name: cleanName,
          email: cleanEmail,
          phone: '+91 98765 00000',
          role: assignedRole,
          passwordHash,
          storefrontName: cleanStorefront,
          createdByOwner: creatorEmail,
          isEmailVerified: true,
          customerSegment: 'Corporate'
        });
      }
    }

    const existingMem = memoryUsers.get(cleanEmail);
    if (existingMem && existingMem.role === 'ADMIN') {
      return res.status(403).json({ success: false, error: 'FORBIDDEN_TARGET', message: 'Cannot modify an Admin account from team access.' });
    }
    if (!existingMem && memoryUsers.size >= MAX_TEAM_MEMBERS) {
      return res.status(429).json({ success: false, error: 'TEAM_LIMIT_REACHED', message: 'Maximum team access limit reached.' });
    }

    const memRecord = {
      _id: savedUser?._id || existingMem?._id || `team_${crypto.randomBytes(4).toString('hex')}`,
      email: cleanEmail,
      name: cleanName,
      phone: existingMem?.phone || '+91 98765 00000',
      passwordHash,
      role: assignedRole,
      storefrontName: cleanStorefront,
      createdByOwner: creatorEmail,
      customerSegment: 'Corporate',
      isEmailVerified: true,
      createdAt: existingMem?.createdAt || new Date().toISOString()
    };
    memoryUsers.set(cleanEmail, memRecord);

    logger.info(`👑 Owner (${creatorEmail}) granted ${assignedRole} access to ${cleanEmail}`);
    return res.status(201).json({
      success: true,
      message: `${normalizedType === 'STAFF' ? 'Staff' : 'Storefront Partner'} access granted to ${cleanEmail}.`,
      member: sanitizeTeamMember(memRecord)
    });
  } catch (err) {
    next(err);
  }
}

async function revokeOwnerTeamMember(req, res, next) {
  try {
    const cleanEmail = String(req.params.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ success: false, error: 'INVALID_EMAIL', message: 'Valid target email required.' });
    }
    if (cleanEmail === String(req.user?.email || '').trim().toLowerCase()) {
      return res.status(400).json({ success: false, error: 'SELF_REVOKE_BLOCKED', message: 'You cannot revoke your own active owner session.' });
    }

    let found = false;
    if (User.db && User.db.readyState === 1) {
      const dbUser = await User.findOne({ email: cleanEmail });
      if (dbUser) {
        if (dbUser.role === 'ADMIN') {
          return res.status(403).json({ success: false, error: 'FORBIDDEN_TARGET', message: 'Cannot revoke an Admin account.' });
        }
        dbUser.role = 'CUSTOMER';
        dbUser.storefrontName = '';
        await dbUser.save();
        found = true;
      }
    }

    const memUser = memoryUsers.get(cleanEmail);
    if (memUser) {
      if (memUser.role === 'ADMIN') {
        return res.status(403).json({ success: false, error: 'FORBIDDEN_TARGET', message: 'Cannot revoke an Admin account.' });
      }
      memUser.role = 'CUSTOMER';
      memUser.storefrontName = '';
      memoryUsers.set(cleanEmail, memUser);
      found = true;
    }

    if (!found) {
      return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Team member not found.' });
    }

    logger.info(`🔒 Owner (${req.user?.email}) revoked Staff/Storefront access for ${cleanEmail}`);
    return res.json({ success: true, message: `Access revoked for ${cleanEmail}.` });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  sendOtp,
  verifyOtp,
  verifyGoogleOtp,
  getMe,
  register,
  login,
  googleAuth,
  getGoogleConfig,
  getRecentGoogleAccounts,
  saveGoogleConfig,
  getVerificationStatus,
  forgotPassword,
  resetPassword,
  getAppwriteStatus,
  appwriteSendOtp,
  appwriteVerifyOtp,
  listOwnerTeam,
  createOwnerTeamMember,
  revokeOwnerTeamMember
};
