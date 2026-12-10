import crypto from 'crypto';
import express from 'express';
import {
  ITEM_CATEGORIES,
  type AuditLogRecord,
  type ComplaintRecord,
  type ContactRequest,
  type FeedbackRecord,
  type ItemCategory,
  type ItemRecord,
  type ItemStatus,
  type LanguageCode,
  type MatchRecord,
  type RecoveryRequest,
  type StoredUser,
  type UserRole,
  type VerificationRequest,
} from '../shared/types.ts';
import {
  hashPassword,
  optionalAuth,
  requireAdmin,
  requireAuth,
  signAuthToken,
  toPublicUser,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';
import { createId, mutateDb, readDb, sanitizeItemForPublic } from './db.ts';
import { saveUploadedDataUrl } from './uploads.ts';
import { isGeminiConfigured } from './agents/geminiClient.ts';
import { analyzeItemImage } from './agents/imageMatchingAgent.ts';
import {
  detectDuplicateReports,
  translateTextWithAI,
} from './agents/descriptionMatchingAgent.ts';
import { runGlobalMatching, runMatchingForItem } from './agents/matchingCoordinator.ts';
import {
  evaluateVerificationAnswers,
  generateVerificationQuestions,
} from './agents/verificationAgent.ts';
import { createNotificationInDb, runExpirySweep } from './agents/notificationAgent.ts';
import { runDetectiveChat, type ChatTurnInput } from './agents/chatAgent.ts';

const router = express.Router();

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hasPrivateContactLeak(text: string): boolean {
  const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  const phonePattern = /(\+?\d[\d\s\-()]{7,}\d)/;
  return emailPattern.test(text) || phonePattern.test(text);
}

function appendAuditLog(
  db: { auditLogs: AuditLogRecord[] },
  actor: { id: string; email: string; role: UserRole },
  action: string,
  targetType: string,
  targetId: string,
  details: string
): void {
  db.auditLogs.unshift({
    id: createId('audit'),
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  });
}

// ---------------------------------------------------------------------------
// Health & Capabilities
// ---------------------------------------------------------------------------
router.get('/health', async (_req, res) => {
  const hasAdmin = await readDb((db) => db.users.some((u) => u.role === 'admin'));
  const passcodeSet = Boolean(process.env.ADMIN_PASSCODE?.trim());
  res.json({
    ok: true,
    geminiConfigured: isGeminiConfigured(),
    adminClaimAvailable: !hasAdmin || passcodeSet,
    requiresAdminPasscode: passcodeSet,
  });
});

// ---------------------------------------------------------------------------
// Direct Workspace Session & Profile (No Sign-In Required)
// ---------------------------------------------------------------------------
router.post('/auth/workspace', async (_req, res) => {
  try {
    const workspaceUser = await mutateDb((db) => {
      const existing = db.users.find((u) => u.id === 'usr_workspace_default');
      if (existing) {
        return existing;
      }
      const user: StoredUser = {
        id: 'usr_workspace_default',
        fullName: 'Community Detective',
        email: 'detective@workspace.local',
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: 'user',
        country: 'Global',
        city: 'Any City',
        language: 'en',
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      return user;
    });

    const token = signAuthToken(workspaceUser.id, workspaceUser.role);
    res.json({ token, user: toPublicUser(workspaceUser) });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Could not initialize workspace.' });
  }
});

router.post('/auth/register', async (req, res) => {
  try {
    const { fullName, email, password, country, city, language } = req.body ?? {};
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (!country || typeof country !== 'string' || !city || typeof city !== 'string') {
      res.status(400).json({ error: 'Country and city are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const lang: LanguageCode =
      language === 'es' || language === 'fr' || language === 'hi' || language === 'de'
        ? language
        : 'en';

    const createdUser = await mutateDb((db) => {
      const exists = db.users.some((u) => u.email.toLowerCase() === normalizedEmail);
      if (exists) {
        return null;
      }
      const user: StoredUser = {
        id: createId('usr'),
        fullName: fullName.trim().slice(0, 80),
        email: normalizedEmail,
        passwordHash: hashPassword(password),
        role: 'user',
        country: country.trim().slice(0, 60),
        city: city.trim().slice(0, 60),
        language: lang,
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      return user;
    });

    if (!createdUser) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const token = signAuthToken(createdUser.id, createdUser.role);
    res.status(201).json({ token, user: toPublicUser(createdUser) });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Registration failed.' });
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await readDb((db) =>
      db.users.find((u) => u.email.toLowerCase() === normalizedEmail)
    );

    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    const token = signAuthToken(user.id, user.role);
    res.json({ token, user: toPublicUser(user) });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Login failed.' });
  }
});

router.post('/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body ?? {};
    if (!email || typeof email !== 'string' || !isValidEmail(email.trim())) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const resetCode = crypto.randomInt(100000, 999999).toString();
    const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const found = await mutateDb((db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (!user) return false;
      user.resetCode = resetCode;
      user.resetCodeExpiresAt = expires;
      return true;
    });

    if (!found) {
      res.status(404).json({ error: 'No account found with that email address.' });
      return;
    }

    // Because external SMTP is optional in local hackathon setups, return the temporary code in the response
    res.json({
      message: 'A 6-digit password reset code has been generated (valid for 15 minutes).',
      demoResetCode: resetCode,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Reset request failed.' });
  }
});

router.post('/auth/reset-password', async (req, res) => {
  try {
    const { email, resetCode, newPassword } = req.body ?? {};
    if (!email || !resetCode || !newPassword || String(newPassword).length < 6) {
      res.status(400).json({
        error: 'Email, 6-digit reset code, and new password (min 6 chars) are required.',
      });
      return;
    }
    const normalizedEmail = String(email).trim().toLowerCase();

    const updated = await mutateDb((db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (!user || !user.resetCode || user.resetCode !== String(resetCode).trim()) {
        return 'invalid';
      }
      if (user.resetCodeExpiresAt && new Date(user.resetCodeExpiresAt).getTime() < Date.now()) {
        return 'expired';
      }
      user.passwordHash = hashPassword(String(newPassword));
      delete user.resetCode;
      delete user.resetCodeExpiresAt;
      return 'ok';
    });

    if (updated === 'invalid') {
      res.status(400).json({ error: 'Invalid email or reset code.' });
      return;
    }
    if (updated === 'expired') {
      res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
      return;
    }
    res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Password reset failed.' });
  }
});

router.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  res.json({ user: req.authUser });
});

router.put('/auth/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { fullName, country, city, language } = req.body ?? {};
    const updated = await mutateDb((db) => {
      const user = db.users.find((u) => u.id === req.authUser!.id);
      if (!user) return null;
      if (typeof fullName === 'string' && fullName.trim().length >= 2) {
        user.fullName = fullName.trim().slice(0, 80);
      }
      if (typeof country === 'string' && country.trim().length >= 2) {
        user.country = country.trim().slice(0, 60);
      }
      if (typeof city === 'string' && city.trim().length >= 2) {
        user.city = city.trim().slice(0, 60);
      }
      if (language === 'en' || language === 'es' || language === 'fr' || language === 'hi' || language === 'de') {
        user.language = language;
      }
      return toPublicUser(user);
    });
    res.json({ user: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Profile update failed.' });
  }
});

router.post('/auth/claim-admin', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { passcode } = req.body ?? {};
    const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();

    const result = await mutateDb((db) => {
      const adminExists = db.users.some((u) => u.role === 'admin');
      if (configuredPasscode) {
        if (!passcode || String(passcode) !== configuredPasscode) {
          return { ok: false as const, error: 'Incorrect administrator passcode.' };
        }
      } else if (adminExists) {
        return {
          ok: false as const,
          error:
            'An administrator already exists. Ask an existing administrator to promote your role or set ADMIN_PASSCODE in Secrets.',
        };
      }

      const user = db.users.find((u) => u.id === req.authUser!.id);
      if (!user) return { ok: false as const, error: 'User not found.' };

      user.role = 'admin';
      appendAuditLog(
        db,
        { id: user.id, email: user.email, role: 'admin' },
        'CLAIM_ADMIN_ROLE',
        'user',
        user.id,
        'User claimed administrator role.'
      );
      return { ok: true as const, user: toPublicUser(user) };
    });

    if (!result.ok) {
      res.status(403).json({ error: result.error });
      return;
    }

    const token = signAuthToken(result.user.id, result.user.role);
    res.json({ token, user: result.user });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Failed to claim admin role.' });
  }
});

// ---------------------------------------------------------------------------
// Items: Lost & Found Reporting, Search, Duplicate Check, Expiry Renewal
// ---------------------------------------------------------------------------
router.post('/items/check-duplicates', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { type, itemName, category, color, description, city, country, date } = req.body ?? {};
    if (!itemName || !category || !city || !date) {
      res.json({ warnings: [] });
      return;
    }
    const items = await readDb((db) => db.items);
    const warnings = await detectDuplicateReports(
      {
        type: type === 'found' ? 'found' : 'lost',
        itemName: String(itemName),
        category: String(category),
        color: String(color || ''),
        description: String(description || ''),
        city: String(city),
        country: String(country || ''),
        date: String(date),
      },
      items
    );
    res.json({ warnings });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Duplicate check failed.' });
  }
});

async function handleCreateItem(
  req: AuthenticatedRequest,
  res: express.Response,
  itemType: 'lost' | 'found'
) {
  try {
    const body = req.body ?? {};
    const {
      itemName,
      category,
      color,
      brand,
      description,
      uniqueFeatures,
      privateVerificationHint,
      imageDataUrl,
      country,
      state,
      city,
      location,
      lat,
      lng,
      date,
      additionalInfo,
    } = body;

    if (!itemName || typeof itemName !== 'string' || itemName.trim().length < 2) {
      res.status(400).json({ error: 'Item name is required.' });
      return;
    }
    if (!ITEM_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Please select a valid category.' });
      return;
    }
    if (!color || typeof color !== 'string') {
      res.status(400).json({ error: 'Item color is required.' });
      return;
    }
    if (!description || typeof description !== 'string' || description.trim().length < 8) {
      res.status(400).json({ error: 'Detailed description (at least 8 characters) is required.' });
      return;
    }
    if (!country || !city || !location || !date) {
      res.status(400).json({ error: 'Country, city, approximate location, and date are required.' });
      return;
    }

    let imageUrl = '';
    if (typeof imageDataUrl === 'string' && imageDataUrl.trim().length > 0) {
      imageUrl = await saveUploadedDataUrl(imageDataUrl);
    }

    let aiVisualProfile = null;
    let aiNotice: string | undefined;
    if (imageUrl) {
      try {
        const analysis = await analyzeItemImage(imageUrl);
        aiVisualProfile = analysis.profile;
        aiNotice = analysis.notice;
      } catch (aiErr) {
        aiNotice = (aiErr as Error).message;
      }
    }

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();

    const newItem: ItemRecord = {
      id: createId(itemType === 'lost' ? 'lost' : 'found'),
      userId: req.authUser!.id,
      reporterName: req.authUser!.fullName,
      type: itemType,
      itemName: itemName.trim().slice(0, 100),
      category: category as ItemCategory,
      color: color.trim().slice(0, 50),
      brand: typeof brand === 'string' ? brand.trim().slice(0, 60) : '',
      description: description.trim().slice(0, 1200),
      uniqueFeatures: typeof uniqueFeatures === 'string' ? uniqueFeatures.trim().slice(0, 400) : '',
      privateVerificationHint:
        typeof privateVerificationHint === 'string'
          ? privateVerificationHint.trim().slice(0, 400)
          : '',
      imageUrl,
      country: String(country).trim().slice(0, 60),
      state: typeof state === 'string' ? state.trim().slice(0, 60) : '',
      city: String(city).trim().slice(0, 60),
      location: String(location).trim().slice(0, 160),
      lat: typeof lat === 'number' && Number.isFinite(lat) ? lat : null,
      lng: typeof lng === 'number' && Number.isFinite(lng) ? lng : null,
      date: String(date).trim(),
      additionalInfo:
        typeof additionalInfo === 'string' ? additionalInfo.trim().slice(0, 600) : '',
      status: 'active',
      aiVisualProfile,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    await mutateDb((db) => {
      db.items.unshift(newItem);
    });

    // Real-Time Matching triggered automatically upon submission
    let generatedMatches: MatchRecord[] = [];
    try {
      generatedMatches = await runMatchingForItem(newItem.id);
    } catch {
      // Keep item saved even if matching encounters a transient API issue
    }

    const latestItem = await readDb((db) => db.items.find((i) => i.id === newItem.id));

    res.status(201).json({
      item: latestItem ?? newItem,
      matchesFound: generatedMatches.filter((m) => m.overallScore >= 60).length,
      aiNotice,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message || 'Could not submit report.' });
  }
}

router.post('/items/lost', requireAuth, (req, res) => handleCreateItem(req, res, 'lost'));
router.post('/items/found', requireAuth, (req, res) => handleCreateItem(req, res, 'found'));

router.get('/items', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      q,
      type,
      category,
      color,
      brand,
      country,
      state,
      city,
      dateFrom,
      dateTo,
      status,
      mine,
      sort,
    } = req.query;

    const items = await readDb((db) => {
      let list = [...db.items];

      if (mine === 'true' && req.authUser) {
        list = list.filter((i) => i.userId === req.authUser!.id);
      } else if (!req.authUser || req.authUser.role !== 'admin') {
        // Hide expired items from public search unless owner/admin
        list = list.filter((i) => i.status !== 'expired');
      }

      if (type === 'lost' || type === 'found') {
        list = list.filter((i) => i.type === type);
      }
      if (typeof category === 'string' && category && category !== 'all') {
        list = list.filter((i) => i.category === category);
      }
      if (typeof color === 'string' && color.trim()) {
        const c = color.trim().toLowerCase();
        list = list.filter((i) => i.color.toLowerCase().includes(c));
      }
      if (typeof brand === 'string' && brand.trim()) {
        const b = brand.trim().toLowerCase();
        list = list.filter((i) => i.brand.toLowerCase().includes(b));
      }
      if (typeof country === 'string' && country.trim()) {
        const co = country.trim().toLowerCase();
        list = list.filter((i) => i.country.toLowerCase().includes(co));
      }
      if (typeof state === 'string' && state.trim()) {
        const st = state.trim().toLowerCase();
        list = list.filter((i) => i.state.toLowerCase().includes(st));
      }
      if (typeof city === 'string' && city.trim()) {
        const ci = city.trim().toLowerCase();
        list = list.filter((i) => i.city.toLowerCase().includes(ci));
      }
      if (typeof status === 'string' && status && status !== 'all') {
        list = list.filter((i) => i.status === status);
      }
      if (typeof dateFrom === 'string' && dateFrom) {
        list = list.filter((i) => i.date >= dateFrom);
      }
      if (typeof dateTo === 'string' && dateTo) {
        list = list.filter((i) => i.date <= dateTo);
      }
      if (typeof q === 'string' && q.trim()) {
        const needle = q.trim().toLowerCase();
        list = list.filter((i) =>
          `${i.itemName} ${i.category} ${i.color} ${i.brand} ${i.description} ${i.uniqueFeatures} ${i.country} ${i.state} ${i.city} ${i.location}`
            .toLowerCase()
            .includes(needle)
        );
      }

      if (sort === 'oldest') {
        list.sort((a, b) => a.date.localeCompare(b.date));
      } else if (sort === 'name') {
        list.sort((a, b) => a.itemName.localeCompare(b.itemName));
      } else {
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }

      return list.map((item) =>
        sanitizeItemForPublic(item, req.authUser?.id, req.authUser?.role)
      );
    });

    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Failed to load items.' });
  }
});

router.get('/items/:id', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const item = await readDb((db) => db.items.find((i) => i.id === req.params.id));
  if (!item) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }
  res.json({
    item: sanitizeItemForPublic(item, req.authUser?.id, req.authUser?.role),
  });
});

router.put('/items/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body ?? {};
    let newImageUrl: string | undefined;
    if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.trim()) {
      newImageUrl = await saveUploadedDataUrl(body.imageDataUrl);
    }

    const updatedItem = await mutateDb((db) => {
      const item = db.items.find((i) => i.id === req.params.id);
      if (!item) return { status: 404 as const };
      if (item.userId !== req.authUser!.id && req.authUser!.role !== 'admin') {
        return { status: 403 as const };
      }

      if (typeof body.itemName === 'string' && body.itemName.trim().length >= 2) {
        item.itemName = body.itemName.trim().slice(0, 100);
      }
      if (ITEM_CATEGORIES.includes(body.category)) {
        item.category = body.category;
      }
      if (typeof body.color === 'string' && body.color.trim()) {
        item.color = body.color.trim().slice(0, 50);
      }
      if (typeof body.brand === 'string') {
        item.brand = body.brand.trim().slice(0, 60);
      }
      if (typeof body.description === 'string' && body.description.trim().length >= 8) {
        item.description = body.description.trim().slice(0, 1200);
      }
      if (typeof body.uniqueFeatures === 'string') {
        item.uniqueFeatures = body.uniqueFeatures.trim().slice(0, 400);
      }
      if (typeof body.privateVerificationHint === 'string') {
        item.privateVerificationHint = body.privateVerificationHint.trim().slice(0, 400);
      }
      if (typeof body.country === 'string' && body.country.trim()) {
        item.country = body.country.trim().slice(0, 60);
      }
      if (typeof body.state === 'string') {
        item.state = body.state.trim().slice(0, 60);
      }
      if (typeof body.city === 'string' && body.city.trim()) {
        item.city = body.city.trim().slice(0, 60);
      }
      if (typeof body.location === 'string' && body.location.trim()) {
        item.location = body.location.trim().slice(0, 160);
      }
      if (typeof body.date === 'string' && body.date.trim()) {
        item.date = body.date.trim();
      }
      if (typeof body.additionalInfo === 'string') {
        item.additionalInfo = body.additionalInfo.trim().slice(0, 600);
      }
      if (newImageUrl) {
        item.imageUrl = newImageUrl;
      }
      item.updatedAt = new Date().toISOString();
      return { status: 200 as const, item };
    });

    if (updatedItem.status === 404) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    if (updatedItem.status === 403) {
      res.status(403).json({ error: 'You can only edit your own reports.' });
      return;
    }

    // Re-evaluate real-time matches when details change
    runMatchingForItem(updatedItem.item.id).catch(() => undefined);

    res.json({ item: updatedItem.item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message || 'Update failed.' });
  }
});

router.put('/items/:id/renew', requireAuth, async (req: AuthenticatedRequest, res) => {
  const result = await mutateDb((db) => {
    const item = db.items.find((i) => i.id === req.params.id);
    if (!item) return { status: 404 as const };
    if (item.userId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      return { status: 403 as const };
    }
    item.expiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
    if (item.status === 'expired') {
      item.status = 'active';
    }
    item.updatedAt = new Date().toISOString();
    return { status: 200 as const, item };
  });
  if (result.status === 404) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }
  if (result.status === 403) {
    res.status(403).json({ error: 'Unauthorized.' });
    return;
  }
  res.json({ item: result.item });
});

router.delete('/items/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const result = await mutateDb((db) => {
    const idx = db.items.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return 404;
    const item = db.items[idx];
    if (item.userId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      return 403;
    }
    db.items.splice(idx, 1);
    db.matches = db.matches.filter(
      (m) => m.lostItemId !== item.id && m.foundItemId !== item.id
    );
    if (req.authUser!.role === 'admin') {
      appendAuditLog(
        db,
        req.authUser!,
        'DELETE_ITEM',
        'item',
        item.id,
        `Removed ${item.type} listing "${item.itemName}".`
      );
    }
    return 200;
  });

  if (result === 404) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }
  if (result === 403) {
    res.status(403).json({ error: 'You can only delete your own reports.' });
    return;
  }
  res.json({ deleted: true });
});

// ---------------------------------------------------------------------------
// AI Translation & Matching
// ---------------------------------------------------------------------------
router.post('/ai/translate', async (req, res) => {
  try {
    const { itemName, description, uniqueFeatures, targetLanguage } = req.body ?? {};
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Secrets for AI translation.',
      });
      return;
    }
    const lang: LanguageCode =
      targetLanguage === 'es' ||
      targetLanguage === 'fr' ||
      targetLanguage === 'hi' ||
      targetLanguage === 'de'
        ? targetLanguage
        : 'en';
    const translated = await translateTextWithAI(
      String(itemName || ''),
      String(description || ''),
      String(uniqueFeatures || ''),
      lang
    );
    res.json(translated);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Translation failed.' });
  }
});

router.post('/ai/chat', async (req, res) => {
  try {
    const { messages, language } = req.body ?? {};
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Secrets for AI chat.',
      });
      return;
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Please enter a message to start chatting.' });
      return;
    }

    const sanitizedMessages: ChatTurnInput[] = [];
    for (const entry of messages.slice(-12)) {
      if (!entry || typeof entry !== 'object') continue;
      const role = entry.role === 'assistant' ? 'assistant' : entry.role === 'user' ? 'user' : null;
      const text = typeof entry.text === 'string' ? entry.text.trim() : '';
      if (!role || !text) continue;
      sanitizedMessages.push({
        role,
        text: text.slice(0, 1200),
      });
    }

    if (
      sanitizedMessages.length === 0 ||
      sanitizedMessages[sanitizedMessages.length - 1].role !== 'user'
    ) {
      res.status(400).json({ error: 'A user message is required.' });
      return;
    }

    const lang: LanguageCode =
      language === 'es' ||
      language === 'fr' ||
      language === 'hi' ||
      language === 'de'
        ? language
        : 'en';

    const publicItems = await readDb((db) =>
      db.items.map((item) => sanitizeItemForPublic(item))
    );

    const result = await runDetectiveChat(sanitizedMessages, publicItems, lang);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Chat assistant failed.' });
  }
});

router.post('/matches/run', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { itemId } = req.body ?? {};
    if (itemId) {
      const matches = await runMatchingForItem(String(itemId));
      res.json({ matchesCount: matches.length, matches });
      return;
    }
    if (req.authUser!.role !== 'admin') {
      const userItemIds = await readDb((db) =>
        db.items.filter((i) => i.userId === req.authUser!.id).map((i) => i.id)
      );
      let count = 0;
      for (const id of userItemIds) {
        const resMatches = await runMatchingForItem(id);
        count += resMatches.length;
      }
      res.json({ matchesCount: count });
      return;
    }
    const all = await runGlobalMatching();
    res.json({ matchesCount: all.length });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Matching run failed.' });
  }
});

router.get('/matches', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const { mine } = req.query;
  const enriched = await readDb((db) => {
    const itemsMap = new Map(db.items.map((i) => [i.id, i]));
    return db.matches
      .map((m) => {
        const lostItem = itemsMap.get(m.lostItemId);
        const foundItem = itemsMap.get(m.foundItemId);
        return {
          ...m,
          lostItem: lostItem
            ? sanitizeItemForPublic(lostItem, req.authUser?.id, req.authUser?.role)
            : undefined,
          foundItem: foundItem
            ? sanitizeItemForPublic(foundItem, req.authUser?.id, req.authUser?.role)
            : undefined,
        };
      })
      .filter((m) => {
        if (!m.lostItem || !m.foundItem) return false;
        if (mine === 'true' && req.authUser) {
          return (
            m.lostItem.userId === req.authUser.id ||
            m.foundItem.userId === req.authUser.id
          );
        }
        return true;
      });
  });

  res.json({ matches: enriched });
});

router.get('/matches/:id', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const enriched = await readDb((db) => {
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) return null;
    const lostItem = db.items.find((i) => i.id === match.lostItemId);
    const foundItem = db.items.find((i) => i.id === match.foundItemId);
    return {
      ...match,
      lostItem: lostItem
        ? sanitizeItemForPublic(lostItem, req.authUser?.id, req.authUser?.role)
        : undefined,
      foundItem: foundItem
        ? sanitizeItemForPublic(foundItem, req.authUser?.id, req.authUser?.role)
        : undefined,
    };
  });

  if (!enriched) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }
  res.json({ match: enriched });
});

router.put('/matches/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { status } = req.body ?? {};
  const allowed = ['pending', 'verification_requested', 'under_review', 'approved', 'dismissed'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Invalid match status.' });
    return;
  }
  if ((status === 'approved' || status === 'under_review') && req.authUser!.role !== 'admin') {
    res.status(403).json({ error: 'Only administrators can approve matches.' });
    return;
  }

  const updated = await mutateDb((db) => {
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) return null;
    const lost = db.items.find((i) => i.id === match.lostItemId);
    const found = db.items.find((i) => i.id === match.foundItemId);
    const isParty =
      lost?.userId === req.authUser!.id || found?.userId === req.authUser!.id;
    if (!isParty && req.authUser!.role !== 'admin') return 'forbidden' as const;

    match.status = status;
    match.updatedAt = new Date().toISOString();
    if (req.authUser!.role === 'admin') {
      appendAuditLog(
        db,
        req.authUser!,
        'UPDATE_MATCH_STATUS',
        'match',
        match.id,
        `Updated match status to ${status}.`
      );
    }
    return match;
  });

  if (!updated) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }
  if (updated === 'forbidden') {
    res.status(403).json({ error: 'Not authorized for this match.' });
    return;
  }
  res.json({ match: updated });
});

// ---------------------------------------------------------------------------
// Ownership Verification Agent
// ---------------------------------------------------------------------------
router.post('/verification/request', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { matchId } = req.body ?? {};
    const context = await readDb((db) => {
      const match = db.matches.find((m) => m.id === matchId);
      if (!match) return null;
      const lostItem = db.items.find((i) => i.id === match.lostItemId);
      const foundItem = db.items.find((i) => i.id === match.foundItemId);
      if (!lostItem || !foundItem) return null;
      return { match, lostItem, foundItem };
    });

    if (!context) {
      res.status(404).json({ error: 'Match or associated items not found.' });
      return;
    }

    const questions = await generateVerificationQuestions(
      context.lostItem,
      context.foundItem
    );

    const record = await mutateDb((db) => {
      const existing = db.verificationRequests.find(
        (v) => v.matchId === context.match.id && v.requesterId === req.authUser!.id
      );
      if (existing) return existing;

      const now = new Date().toISOString();
      const reqRecord: VerificationRequest = {
        id: createId('ver'),
        matchId: context.match.id,
        lostItemId: context.lostItem.id,
        foundItemId: context.foundItem.id,
        requesterId: req.authUser!.id,
        requesterName: req.authUser!.fullName,
        ownerUserId: context.foundItem.userId,
        questions,
        answers: [],
        aiConsistencyAssessment: '',
        inconsistencyFlags: [],
        status: 'pending_answers',
        createdAt: now,
        updatedAt: now,
      };
      db.verificationRequests.unshift(reqRecord);

      const m = db.matches.find((item) => item.id === context.match.id);
      if (m) {
        m.status = 'verification_requested';
        m.updatedAt = now;
      }
      const lostRef = db.items.find((i) => i.id === context.lostItem.id);
      const foundRef = db.items.find((i) => i.id === context.foundItem.id);
      if (lostRef) lostRef.status = 'verification_pending';
      if (foundRef) foundRef.status = 'verification_pending';

      createNotificationInDb(db, {
        userId: context.foundItem.userId,
        type: 'verification_request',
        title: 'Ownership Verification Initiated',
        message: `A claimant started ownership verification for "${context.foundItem.itemName}".`,
        relatedItemId: context.foundItem.id,
        relatedMatchId: context.match.id,
      });

      return reqRecord;
    });

    res.status(201).json({ verificationRequest: record });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Verification request failed.' });
  }
});

router.post('/verification/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { verificationId, answers } = req.body ?? {};
    if (!verificationId || !Array.isArray(answers) || answers.length === 0) {
      res.status(400).json({ error: 'Verification ID and answers are required.' });
      return;
    }

    const existing = await readDb((db) => {
      const vr = db.verificationRequests.find((v) => v.id === verificationId);
      if (!vr) return null;
      const lostItem = db.items.find((i) => i.id === vr.lostItemId);
      const foundItem = db.items.find((i) => i.id === vr.foundItemId);
      return { vr, lostItem, foundItem };
    });

    if (!existing || !existing.lostItem || !existing.foundItem) {
      res.status(404).json({ error: 'Verification request not found.' });
      return;
    }
    if (
      existing.vr.requesterId !== req.authUser!.id &&
      req.authUser!.role !== 'admin'
    ) {
      res.status(403).json({ error: 'Only the claimant can submit verification answers.' });
      return;
    }

    const cleanAnswers = answers.map((a) => String(a ?? '').trim().slice(0, 600));
    const evaluation = await evaluateVerificationAnswers(
      existing.lostItem,
      existing.foundItem,
      existing.vr.questions,
      cleanAnswers
    );

    const updated = await mutateDb((db) => {
      const vr = db.verificationRequests.find((v) => v.id === verificationId)!;
      const now = new Date().toISOString();
      vr.answers = cleanAnswers;
      vr.aiConsistencyAssessment = evaluation.assessment;
      vr.inconsistencyFlags = evaluation.inconsistencyFlags;
      vr.status = 'under_admin_review';
      vr.updatedAt = now;

      const m = db.matches.find((item) => item.id === vr.matchId);
      if (m) {
        m.status = 'under_review';
        m.updatedAt = now;
      }
      const lostRef = db.items.find((i) => i.id === vr.lostItemId);
      const foundRef = db.items.find((i) => i.id === vr.foundItemId);
      if (lostRef) lostRef.status = 'under_admin_review';
      if (foundRef) foundRef.status = 'under_admin_review';

      createNotificationInDb(db, {
        userId: vr.requesterId,
        type: 'verification_decision',
        title: 'Verification Under Review',
        message: `Your verification answers for "${existing.foundItem!.itemName}" were submitted for authorized human review.`,
        relatedItemId: vr.foundItemId,
        relatedMatchId: vr.matchId,
      });
      return vr;
    });

    res.json({ verificationRequest: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Verification submission failed.' });
  }
});

router.get('/verification', requireAuth, async (req: AuthenticatedRequest, res) => {
  const list = await readDb((db) => {
    if (req.authUser!.role === 'admin') {
      return db.verificationRequests;
    }
    return db.verificationRequests.filter(
      (v) =>
        v.requesterId === req.authUser!.id || v.ownerUserId === req.authUser!.id
    );
  });
  res.json({ verificationRequests: list });
});

router.get('/verification/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const vr = await readDb((db) =>
    db.verificationRequests.find((v) => v.id === req.params.id)
  );
  if (!vr) {
    res.status(404).json({ error: 'Verification request not found.' });
    return;
  }
  if (
    req.authUser!.role !== 'admin' &&
    vr.requesterId !== req.authUser!.id &&
    vr.ownerUserId !== req.authUser!.id
  ) {
    res.status(403).json({ error: 'Private verification details are restricted.' });
    return;
  }
  res.json({ verificationRequest: vr });
});

router.put(
  '/verification/:id/decision',
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    const { decision, adminNotes } = req.body ?? {};
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be approved or rejected.' });
      return;
    }

    const updated = await mutateDb((db) => {
      const vr = db.verificationRequests.find((v) => v.id === req.params.id);
      if (!vr) return null;

      const now = new Date().toISOString();
      vr.status = decision;
      vr.adminNotes = typeof adminNotes === 'string' ? adminNotes.trim().slice(0, 500) : '';
      vr.reviewedBy = req.authUser!.email;
      vr.updatedAt = now;

      const m = db.matches.find((item) => item.id === vr.matchId);
      const lostRef = db.items.find((i) => i.id === vr.lostItemId);
      const foundRef = db.items.find((i) => i.id === vr.foundItemId);

      if (decision === 'approved') {
        if (m) m.status = 'approved';
        if (lostRef) lostRef.status = 'approved_for_handover';
        if (foundRef) foundRef.status = 'approved_for_handover';
      } else {
        if (m) m.status = 'dismissed';
        if (lostRef && lostRef.status === 'under_admin_review') lostRef.status = 'active';
        if (foundRef && foundRef.status === 'under_admin_review') foundRef.status = 'active';
      }

      createNotificationInDb(db, {
        userId: vr.requesterId,
        type: 'verification_decision',
        title:
          decision === 'approved'
            ? 'Ownership Verification Approved'
            : 'Ownership Verification Declined',
        message:
          decision === 'approved'
            ? `An administrator approved your ownership verification for "${foundRef?.itemName ?? 'item'}". You may now submit a safe handover recovery request.`
            : `Your verification request was declined. ${vr.adminNotes || 'Insufficient identifying alignment.'}`,
        relatedItemId: vr.lostItemId,
        relatedMatchId: vr.matchId,
      });

      appendAuditLog(
        db,
        req.authUser!,
        'VERIFICATION_DECISION',
        'verification',
        vr.id,
        `${decision.toUpperCase()} verification for match ${vr.matchId}. ${vr.adminNotes || ''}`
      );

      return vr;
    });

    if (!updated) {
      res.status(404).json({ error: 'Verification request not found.' });
      return;
    }
    res.json({ verificationRequest: updated });
  }
);

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
router.get('/notifications', requireAuth, async (req: AuthenticatedRequest, res) => {
  const list = await readDb((db) =>
    db.notifications.filter((n) => n.userId === req.authUser!.id)
  );
  const unreadCount = list.filter((n) => !n.read).length;
  res.json({ notifications: list, unreadCount });
});

router.put('/notifications/read-all', requireAuth, async (req: AuthenticatedRequest, res) => {
  await mutateDb((db) => {
    for (const n of db.notifications) {
      if (n.userId === req.authUser!.id) {
        n.read = true;
      }
    }
  });
  res.json({ ok: true });
});

router.put('/notifications/:id/read', requireAuth, async (req: AuthenticatedRequest, res) => {
  const found = await mutateDb((db) => {
    const n = db.notifications.find(
      (item) => item.id === req.params.id && item.userId === req.authUser!.id
    );
    if (!n) return false;
    n.read = true;
    return true;
  });
  if (!found) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Recovery Management
// ---------------------------------------------------------------------------
router.post('/recovery/request', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { itemId, matchId } = req.body ?? {};
  if (!itemId) {
    res.status(400).json({ error: 'Item ID is required.' });
    return;
  }

  const result = await mutateDb((db) => {
    const item = db.items.find((i) => i.id === itemId);
    if (!item) return { error: 'Item not found.', status: 404 as const };

    if (item.status === 'recovered' || item.status === 'closed') {
      return {
        error: 'This item has already been recovered or closed.',
        status: 409 as const,
      };
    }

    const duplicate = db.recoveryRequests.find(
      (r) =>
        r.itemId === itemId &&
        r.status !== 'rejected' &&
        (r.requesterId === req.authUser!.id || r.status === 'approved_for_handover')
    );
    if (duplicate) {
      return {
        error: 'An active recovery request already exists for this item.',
        status: 409 as const,
      };
    }

    const now = new Date().toISOString();
    const record: RecoveryRequest = {
      id: createId('rec'),
      itemId: item.id,
      matchId: typeof matchId === 'string' ? matchId : undefined,
      requesterId: req.authUser!.id,
      requesterName: req.authUser!.fullName,
      handoverGuidance:
        'Meet at an official lost-and-found counter, transit security desk, or brightly lit public civic desk during daytime hours. Bring government photo ID; never share private home addresses.',
      status: 'under_admin_review',
      createdAt: now,
      updatedAt: now,
    };

    db.recoveryRequests.unshift(record);
    if (item.status !== 'approved_for_handover') {
      item.status = 'under_admin_review';
      item.updatedAt = now;
    }

    createNotificationInDb(db, {
      userId: item.userId,
      type: 'status_change',
      title: 'Recovery Request Logged',
      message: `A recovery handover request was submitted for "${item.itemName}" and awaits admin review.`,
      relatedItemId: item.id,
    });

    return { record, status: 201 as const };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ recoveryRequest: result.record });
});

router.get('/recovery', requireAuth, async (req: AuthenticatedRequest, res) => {
  const list = await readDb((db) => {
    if (req.authUser!.role === 'admin') return db.recoveryRequests;
    const myItemIds = new Set(
      db.items.filter((i) => i.userId === req.authUser!.id).map((i) => i.id)
    );
    return db.recoveryRequests.filter(
      (r) => r.requesterId === req.authUser!.id || myItemIds.has(r.itemId)
    );
  });
  res.json({ recoveryRequests: list });
});

router.put('/recovery/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { status, adminNotes } = req.body ?? {};
  const validStatuses = ['approved_for_handover', 'recovered', 'rejected'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid recovery status.' });
    return;
  }

  const result = await mutateDb((db) => {
    const rec = db.recoveryRequests.find((r) => r.id === req.params.id);
    if (!rec) return { error: 'Recovery request not found.', code: 404 as const };

    const item = db.items.find((i) => i.id === rec.itemId);
    const isAdmin = req.authUser!.role === 'admin';
    const isParticipant =
      rec.requesterId === req.authUser!.id || item?.userId === req.authUser!.id;

    if (!isAdmin) {
      if (!(status === 'recovered' && isParticipant && rec.status === 'approved_for_handover')) {
        return {
          error: 'Only administrators can approve or reject recovery requests.',
          code: 403 as const,
        };
      }
    }

    const now = new Date().toISOString();
    rec.status = status;
    if (typeof adminNotes === 'string') {
      rec.adminNotes = adminNotes.trim().slice(0, 400);
    }
    if (status === 'recovered') {
      if (isAdmin) rec.confirmedByAdminAt = now;
      else rec.confirmedByUserAt = now;
    }
    rec.updatedAt = now;

    if (item) {
      item.status =
        status === 'approved_for_handover'
          ? 'approved_for_handover'
          : status === 'recovered'
          ? 'recovered'
          : 'active';
      item.updatedAt = now;
    }

    if (rec.matchId) {
      const match = db.matches.find((m) => m.id === rec.matchId);
      if (match) {
        const peerId =
          match.lostItemId === rec.itemId ? match.foundItemId : match.lostItemId;
        const peerItem = db.items.find((i) => i.id === peerId);
        if (peerItem && (status === 'approved_for_handover' || status === 'recovered')) {
          peerItem.status = status === 'recovered' ? 'recovered' : 'approved_for_handover';
          peerItem.updatedAt = now;
        }
      }
    }

    createNotificationInDb(db, {
      userId: rec.requesterId,
      type: 'status_change',
      title: `Recovery Status: ${status.replace(/_/g, ' ')}`,
      message:
        status === 'approved_for_handover'
          ? `Handover approved for "${item?.itemName ?? 'item'}". Follow safe public counter handover guidance.`
          : status === 'recovered'
          ? `"${item?.itemName ?? 'Item'}" has been marked recovered.`
          : `Recovery request was declined. ${rec.adminNotes || ''}`,
      relatedItemId: rec.itemId,
    });

    if (isAdmin) {
      appendAuditLog(
        db,
        req.authUser!,
        'RECOVERY_STATUS_UPDATE',
        'recovery',
        rec.id,
        `Updated recovery ${rec.id} to ${status}.`
      );
    }

    return { rec, code: 200 as const };
  });

  if ('error' in result) {
    res.status(result.code).json({ error: result.error });
    return;
  }
  res.json({ recoveryRequest: result.rec });
});

// ---------------------------------------------------------------------------
// Safe Contact Request System
// ---------------------------------------------------------------------------
router.post('/contact-requests', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { matchId, itemId, initialMessage } = req.body ?? {};
  if (!itemId || !initialMessage || String(initialMessage).trim().length < 5) {
    res.status(400).json({ error: 'Item ID and a message (at least 5 characters) are required.' });
    return;
  }
  const msg = String(initialMessage).trim().slice(0, 500);
  if (hasPrivateContactLeak(msg)) {
    res.status(400).json({
      error:
        'For your safety, do not include email addresses or phone numbers in initial contact requests.',
    });
    return;
  }

  const result = await mutateDb((db) => {
    const item = db.items.find((i) => i.id === itemId);
    if (!item) return { error: 'Item not found.', code: 404 as const };
    if (item.userId.startsWith('catalog_sample_')) {
      return {
        error:
          'This is a public catalog demonstration listing. Submit or match against user-reported items to exchange live contact requests.',
        code: 400 as const,
      };
    }
    if (item.userId === req.authUser!.id) {
      return { error: 'Cannot send a contact request to yourself.', code: 400 as const };
    }

    const now = new Date().toISOString();
    const record: ContactRequest = {
      id: createId('contact'),
      matchId: typeof matchId === 'string' ? matchId : '',
      itemId: item.id,
      senderId: req.authUser!.id,
      senderName: req.authUser!.fullName,
      recipientId: item.userId,
      recipientName: item.reporterName,
      initialMessage: msg,
      status: 'pending',
      moderatedFlag: false,
      createdAt: now,
      updatedAt: now,
    };
    db.contactRequests.unshift(record);

    createNotificationInDb(db, {
      userId: item.userId,
      type: 'contact_request',
      title: 'New Safe Contact Request',
      message: `${req.authUser!.fullName} sent a moderated contact request regarding "${item.itemName}".`,
      relatedItemId: item.id,
      relatedMatchId: record.matchId || undefined,
    });

    return { record, code: 201 as const };
  });

  if ('error' in result) {
    res.status(result.code).json({ error: result.error });
    return;
  }
  res.status(201).json({ contactRequest: result.record });
});

router.get('/contact-requests', requireAuth, async (req: AuthenticatedRequest, res) => {
  const list = await readDb((db) =>
    db.contactRequests.filter(
      (c) =>
        c.senderId === req.authUser!.id ||
        c.recipientId === req.authUser!.id ||
        req.authUser!.role === 'admin'
    )
  );
  res.json({ contactRequests: list });
});

router.put(
  '/contact-requests/:id/respond',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const { status, replyMessage } = req.body ?? {};
    if (status !== 'accepted' && status !== 'rejected') {
      res.status(400).json({ error: 'Response must be accepted or rejected.' });
      return;
    }
    const cleanReply = typeof replyMessage === 'string' ? replyMessage.trim().slice(0, 500) : '';
    if (cleanReply && hasPrivateContactLeak(cleanReply)) {
      res.status(400).json({
        error: 'Do not include raw email addresses or phone numbers; coordinate via official pickup desks.',
      });
      return;
    }

    const updated = await mutateDb((db) => {
      const cr = db.contactRequests.find((c) => c.id === req.params.id);
      if (!cr) return null;
      if (cr.recipientId !== req.authUser!.id && req.authUser!.role !== 'admin') {
        return 'forbidden' as const;
      }
      cr.status = status;
      if (cleanReply) cr.replyMessage = cleanReply;
      cr.updatedAt = new Date().toISOString();

      createNotificationInDb(db, {
        userId: cr.senderId,
        type: 'contact_request',
        title: `Contact Request ${status === 'accepted' ? 'Accepted' : 'Declined'}`,
        message: `${cr.recipientName} ${status} your safe contact request.${cleanReply ? ` Note: "${cleanReply}"` : ''}`,
        relatedItemId: cr.itemId,
      });
      return cr;
    });

    if (!updated) {
      res.status(404).json({ error: 'Contact request not found.' });
      return;
    }
    if (updated === 'forbidden') {
      res.status(403).json({ error: 'Only the recipient can respond.' });
      return;
    }
    res.json({ contactRequest: updated });
  }
);

// ---------------------------------------------------------------------------
// Complaints / Report Abuse & User Feedback
// ---------------------------------------------------------------------------
router.post('/complaints', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { targetItemId, reason, details } = req.body ?? {};
  if (!targetItemId || !reason || String(reason).trim().length < 3) {
    res.status(400).json({ error: 'Target item and reason are required.' });
    return;
  }

  const record = await mutateDb((db) => {
    const item = db.items.find((i) => i.id === targetItemId);
    const now = new Date().toISOString();
    const complaint: ComplaintRecord = {
      id: createId('cmp'),
      reporterId: req.authUser!.id,
      reporterName: req.authUser!.fullName,
      targetItemId: String(targetItemId),
      targetItemName: item?.itemName,
      reason: String(reason).trim().slice(0, 120),
      details: typeof details === 'string' ? details.trim().slice(0, 600) : '',
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };
    db.complaints.unshift(complaint);
    return complaint;
  });

  res.status(201).json({ complaint: record });
});

router.get('/complaints', requireAuth, async (req: AuthenticatedRequest, res) => {
  const list = await readDb((db) =>
    req.authUser!.role === 'admin'
      ? db.complaints
      : db.complaints.filter((c) => c.reporterId === req.authUser!.id)
  );
  res.json({ complaints: list });
});

router.put('/complaints/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { status, adminResolution } = req.body ?? {};
  if (!['reviewed', 'resolved', 'dismissed'].includes(status)) {
    res.status(400).json({ error: 'Invalid complaint status.' });
    return;
  }

  const updated = await mutateDb((db) => {
    const cmp = db.complaints.find((c) => c.id === req.params.id);
    if (!cmp) return null;
    cmp.status = status;
    cmp.adminResolution =
      typeof adminResolution === 'string' ? adminResolution.trim().slice(0, 400) : '';
    cmp.updatedAt = new Date().toISOString();
    appendAuditLog(
      db,
      req.authUser!,
      'RESOLVE_COMPLAINT',
      'complaint',
      cmp.id,
      `Marked complaint ${cmp.id} as ${status}.`
    );
    return cmp;
  });

  if (!updated) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }
  res.json({ complaint: updated });
});

router.get('/feedback', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const list = await readDb((db) =>
    req.authUser?.role === 'admin'
      ? db.feedback
      : db.feedback.filter((f) => f.status === 'published')
  );
  res.json({ feedback: list });
});

router.post('/feedback', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { rating, comment } = req.body ?? {};
  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    res.status(400).json({ error: 'Rating must be between 1 and 5.' });
    return;
  }
  if (!comment || typeof comment !== 'string' || comment.trim().length < 4) {
    res.status(400).json({ error: 'Please write a short feedback comment.' });
    return;
  }

  const record = await mutateDb((db) => {
    const fb: FeedbackRecord = {
      id: createId('fb'),
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      rating: numericRating,
      comment: comment.trim().slice(0, 500),
      status: 'published',
      createdAt: new Date().toISOString(),
    };
    db.feedback.unshift(fb);
    return fb;
  });

  res.status(201).json({ feedback: record });
});

router.put('/feedback/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { status } = req.body ?? {};
  if (!['published', 'flagged', 'hidden'].includes(status)) {
    res.status(400).json({ error: 'Invalid feedback status.' });
    return;
  }
  const updated = await mutateDb((db) => {
    const fb = db.feedback.find((f) => f.id === req.params.id);
    if (!fb) return null;
    fb.status = status;
    appendAuditLog(
      db,
      req.authUser!,
      'MODERATE_FEEDBACK',
      'feedback',
      fb.id,
      `Set feedback ${fb.id} status to ${status}.`
    );
    return fb;
  });
  if (!updated) {
    res.status(404).json({ error: 'Feedback not found.' });
    return;
  }
  res.json({ feedback: updated });
});

// ---------------------------------------------------------------------------
// Admin Dashboard, Analytics, User & Listing Management, Audit Logs
// ---------------------------------------------------------------------------
router.get('/admin/dashboard', requireAdmin, async (_req, res) => {
  await runExpirySweep().catch(() => undefined);

  const analytics = await readDb((db) => {
    const lostItems = db.items.filter((i) => i.type === 'lost');
    const foundItems = db.items.filter((i) => i.type === 'found');
    const recoveredItems = db.items.filter((i) => i.status === 'recovered');
    const pendingVerifications = db.verificationRequests.filter(
      (v) => v.status === 'under_admin_review' || v.status === 'pending_answers'
    );
    const openComplaints = db.complaints.filter((c) => c.status === 'open');
    const pendingRecovery = db.recoveryRequests.filter(
      (r) => r.status === 'under_admin_review' || r.status === 'requested'
    );

    // Monthly statistics (grouped by YYYY-MM)
    const monthlyMap = new Map<string, { month: string; lost: number; found: number; recovered: number }>();
    for (const item of db.items) {
      const month = (item.date || item.createdAt).slice(0, 7);
      const entry = monthlyMap.get(month) ?? { month, lost: 0, found: 0, recovered: 0 };
      if (item.type === 'lost') entry.lost++;
      else entry.found++;
      if (item.status === 'recovered') entry.recovered++;
      monthlyMap.set(month, entry);
    }

    const totalReports = db.items.length;
    const recoverySuccessRate =
      totalReports > 0 ? Math.round((recoveredItems.length / totalReports) * 100) : 0;

    return {
      totals: {
        users: db.users.length,
        lostReports: lostItems.length,
        foundReports: foundItems.length,
        possibleMatches: db.matches.filter((m) => m.overallScore >= 60).length,
        recoveredItems: recoveredItems.length,
        pendingVerifications: pendingVerifications.length,
        pendingRecoveries: pendingRecovery.length,
        openComplaints: openComplaints.length,
        recoverySuccessRate,
      },
      monthlyStats: Array.from(monthlyMap.values()).sort((a, b) =>
        a.month.localeCompare(b.month)
      ),
      recentAuditLogs: db.auditLogs.slice(0, 25),
    };
  });

  res.json(analytics);
});

router.get('/admin/reports', requireAdmin, async (_req, res) => {
  const items = await readDb((db) => db.items);
  res.json({ items });
});

router.get('/admin/users', requireAdmin, async (_req, res) => {
  const users = await readDb((db) => db.users.map(toPublicUser));
  res.json({ users });
});

router.put('/admin/users/:id/role', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { role, active } = req.body ?? {};
  const updated = await mutateDb((db) => {
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return null;
    if (role === 'user' || role === 'admin') {
      user.role = role;
    }
    if (typeof active === 'boolean') {
      user.active = active;
    }
    appendAuditLog(
      db,
      req.authUser!,
      'UPDATE_USER_ACCESS',
      'user',
      user.id,
      `Updated user ${user.email}: role=${user.role}, active=${user.active}`
    );
    return toPublicUser(user);
  });

  if (!updated) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: updated });
});

router.put('/admin/items/:id/status', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { status } = req.body ?? {};
  const allowed: ItemStatus[] = [
    'active',
    'possible_match_found',
    'verification_pending',
    'under_admin_review',
    'approved_for_handover',
    'recovered',
    'closed',
    'expired',
  ];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Invalid item status.' });
    return;
  }

  const updated = await mutateDb((db) => {
    const item = db.items.find((i) => i.id === req.params.id);
    if (!item) return null;
    const prev = item.status;
    item.status = status;
    item.updatedAt = new Date().toISOString();

    createNotificationInDb(db, {
      userId: item.userId,
      type: 'status_change',
      title: 'Listing Status Updated',
      message: `Your ${item.type} report "${item.itemName}" status changed from ${prev} to ${status}.`,
      relatedItemId: item.id,
    });

    appendAuditLog(
      db,
      req.authUser!,
      'UPDATE_ITEM_STATUS',
      'item',
      item.id,
      `Changed item "${item.itemName}" status from ${prev} to ${status}.`
    );
    return item;
  });

  if (!updated) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }
  res.json({ item: updated });
});

router.get('/admin/audit-logs', requireAdmin, async (_req, res) => {
  const logs = await readDb((db) => db.auditLogs);
  res.json({ auditLogs: logs });
});

export default router;
