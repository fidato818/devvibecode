import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import multer from 'multer';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  createNotification,
  db,
  ensureSellerWallet,
  getSetting,
  getUserRoles,
  logAudit,
  runInTransaction,
  setSetting,
} from './server/db.ts';
import { getPaymentAdapter, listPaymentProviders } from './server/payments.ts';
import { calculateCartPricing, getOwnedProductIds } from './server/promotions.ts';
import { seedDatabaseIfEmpty } from './server/seed.ts';
import {
  ALLOWED_MATERIAL_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  PRIVATE_STORAGE_DIR,
  SAMPLES_STORAGE_DIR,
  createId,
  formatFileSize,
  generateToken,
  hashPassword,
  hashToken,
  rateLimit,
  resolveSafePath,
  sanitizeFilename,
  sha256File,
  verifyPassword,
} from './server/security.ts';

seedDatabaseIfEmpty();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Security headers (iframe-friendly, no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  bio: string | null;
  status: string;
  roles: string[];
  sellerProfile: Record<string, unknown> | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionToken?: string;
    }
  }
}

function loadUserById(userId: string): AuthUser | null {
  const row = db
    .prepare('SELECT id, email, full_name, phone, bio, status FROM users WHERE id = ?')
    .get(userId) as
    | { id: string; email: string; full_name: string; phone: string | null; bio: string | null; status: string }
    | undefined;
  if (!row || row.status !== 'active') return null;
  const roles = getUserRoles(row.id);
  const sellerProfile = db.prepare('SELECT * FROM seller_profiles WHERE user_id = ?').get(row.id) as
    | Record<string, unknown>
    | undefined;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    bio: row.bio,
    status: row.status,
    roles,
    sellerProfile: sellerProfile || null,
  };
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  const hashed = hashToken(token);
  const session = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(hashed) as { user_id: string; expires_at: string } | undefined;
  if (session && session.expires_at > new Date().toISOString()) {
    const user = loadUserById(session.user_id);
    if (user) {
      req.user = user;
      req.sessionToken = token;
    }
  }
  next();
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

function requireRole(role: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!req.user.roles.includes(role)) {
      res.status(403).json({ error: `Permission denied. ${role} role required.` });
      return;
    }
    next();
  };
}

app.use(attachUser);

// Multer config with strict extension & size validation
const uploadStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'samples') {
      cb(null, SAMPLES_STORAGE_DIR);
    } else {
      cb(null, PRIVATE_STORAGE_DIR);
    }
  },
  filename: (_req, file, cb) => {
    cb(null, sanitizeFilename(file.originalname));
  },
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 6 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MATERIAL_EXTENSIONS.has(ext)) {
      cb(new Error(`File type ${ext || 'unknown'} is not allowed. Supported: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, ZIP, PNG, JPG.`));
      return;
    }
    cb(null, true);
  },
});

function formatProductRow(row: Record<string, unknown>, includePrivate = false) {
  const samples = db
    .prepare('SELECT id, original_name, mime_type, size_bytes, caption, created_at FROM product_samples WHERE product_id = ?')
    .all(row.id as string);
  const offers = db
    .prepare(
      `SELECT po.id, po.title, po.description, po.offer_type, po.buy_product_id, po.free_product_id,
              po.discount_percent, po.discount_fixed, fp.title as free_product_title,
              COALESCE(fp.discount_price, fp.regular_price) as free_product_price
       FROM promotional_offers po
       LEFT JOIN products fp ON fp.id = po.free_product_id
       WHERE po.status = 'active' AND po.buy_product_id = ?`
    )
    .all(row.id as string);
  const fileInfo = includePrivate
    ? db
        .prepare('SELECT id, original_name, size_bytes, sha256, created_at FROM product_files WHERE product_id = ?')
        .get(row.id as string)
    : undefined;

  return {
    id: row.id,
    sellerId: row.seller_id,
    sellerName: row.seller_name || row.full_name,
    sellerHeadline: row.seller_headline || '',
    sellerVerified: Boolean(row.seller_verified),
    title: row.title,
    shortDescription: row.short_description,
    description: row.description,
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    subjectId: row.subject_id,
    subjectName: row.subject_name || '',
    educationLevelId: row.education_level_id,
    educationLevelName: row.education_level_name || '',
    classGrade: row.class_grade || '',
    university: row.university || '',
    examination: row.examination || '',
    board: row.board || '',
    course: row.course || '',
    topic: row.topic || '',
    materialType: row.material_type,
    fileFormat: row.file_format,
    fileSize: row.file_size || '—',
    pageCount: row.page_count,
    regularPrice: Number(row.regular_price),
    discountPrice: row.discount_price !== null ? Number(row.discount_price) : null,
    effectivePrice: row.discount_price !== null ? Number(row.discount_price) : Number(row.regular_price),
    coverImage: row.cover_image,
    status: row.status,
    rejectionReason: row.rejection_reason || null,
    isFeatured: Boolean(row.is_featured),
    isTrending: Boolean(row.is_trending),
    salesCount: Number(row.sales_count || 0),
    ratingAvg: Number(row.rating_avg || 0),
    ratingCount: Number(row.rating_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    samples,
    offers,
    ...(fileInfo ? { fileInfo } : {}),
  };
}

// ============================================================
// HEALTH & PLATFORM CONFIG
// ============================================================
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'MyPrivateTutor.com API',
    currency: getSetting('currency_symbol', 'Rs'),
    paymentProviders: listPaymentProviders(),
  });
});

app.get('/api/meta', (_req, res) => {
  const categories = db.prepare('SELECT * FROM categories ORDER BY name ASC').all();
  const subjects = db.prepare('SELECT * FROM subjects ORDER BY name ASC').all();
  const educationLevels = db.prepare('SELECT * FROM education_levels ORDER BY sort_order ASC').all();
  const settings = {
    currency: getSetting('currency_symbol', 'Rs'),
    globalCommissionPercent: Number(getSetting('global_commission_percent', '10')),
    minPayoutAmount: Number(getSetting('min_payout_amount', '500')),
    maxDownloadLimit: Number(getSetting('max_download_limit', '10')),
    payoutSchedule: getSetting('payout_schedule', 'Weekly (Every Friday)'),
    platformName: getSetting('platform_name', 'MyPrivateTutor.com'),
  };
  res.json({ categories, subjects, educationLevels, settings, paymentProviders: listPaymentProviders() });
});

// ============================================================
// AUTHENTICATION
// ============================================================
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  fullName: z.string().min(2).max(100),
  phone: z.string().max(30).optional(),
  activateSeller: z.boolean().optional(),
});

app.post('/api/auth/register', rateLimit(20, 60_000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const userId = createId('usr');
  const passwordHash = hashPassword(parsed.data.password);

  runInTransaction(() => {
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, phone, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?)`
    ).run(userId, email, passwordHash, parsed.data.fullName.trim(), parsed.data.phone || null, now);
    db.prepare('INSERT INTO user_roles (user_id, role, created_at) VALUES (?, ?, ?)').run(userId, 'buyer', now);
    if (parsed.data.activateSeller) {
      db.prepare('INSERT INTO user_roles (user_id, role, created_at) VALUES (?, ?, ?)').run(userId, 'seller', now);
      db.prepare(
        `INSERT INTO seller_profiles (user_id, display_name, headline, bio, contact_email, status, verified, created_at)
         VALUES (?, ?, 'Verified Educator', 'Digital study material creator on MyPrivateTutor.com', ?, 'active', 0, ?)`
      ).run(userId, parsed.data.fullName.trim(), email, now);
      ensureSellerWallet(userId);
    }
    createNotification(
      userId,
      'Welcome to MyPrivateTutor.com',
      'Your account is ready. Explore verified study packs or activate your seller workspace anytime.',
      'welcome',
      '/marketplace'
    );
  });

  const token = generateToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
    createId('ses'),
    userId,
    hashToken(token),
    expiresAt,
    now
  );

  logAudit(userId, 'user_registered', 'user', userId, `Registered ${email}`);
  res.status(201).json({ token, user: loadUserById(userId) });
});

app.post('/api/auth/login', rateLimit(30, 60_000), (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const normalized = email.trim().toLowerCase();
  const row = db
    .prepare('SELECT id, password_hash, status FROM users WHERE email = ?')
    .get(normalized) as { id: string; password_hash: string; status: string } | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (row.status !== 'active') {
    res.status(403).json({ error: 'This account is suspended or deactivated. Contact support.' });
    return;
  }

  const now = new Date().toISOString();
  const token = generateToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
    createId('ses'),
    row.id,
    hashToken(token),
    expiresAt,
    now
  );

  logAudit(row.id, 'user_login', 'user', row.id, `Signed in ${normalized}`);
  res.json({ token, user: loadUserById(row.id) });
});

app.post('/api/auth/logout', (req, res) => {
  if (req.sessionToken) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(req.sessionToken));
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/profile', requireAuth, (req, res) => {
  const { fullName, phone, bio } = req.body || {};
  db.prepare('UPDATE users SET full_name = ?, phone = ?, bio = ? WHERE id = ?').run(
    typeof fullName === 'string' && fullName.trim().length >= 2 ? fullName.trim() : req.user!.fullName,
    typeof phone === 'string' ? phone.trim() : req.user!.phone,
    typeof bio === 'string' ? bio.trim() : req.user!.bio,
    req.user!.id
  );
  res.json({ user: loadUserById(req.user!.id) });
});

// ============================================================
// PUBLIC CATALOG, PRODUCTS, SELLERS, OFFERS
// ============================================================
const PRODUCT_SELECT = `
  SELECT p.*,
         u.full_name,
         sp.display_name as seller_name,
         sp.headline as seller_headline,
         sp.verified as seller_verified,
         c.name as category_name,
         s.name as subject_name,
         el.name as education_level_name
  FROM products p
  JOIN users u ON u.id = p.seller_id
  LEFT JOIN seller_profiles sp ON sp.user_id = p.seller_id
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN subjects s ON s.id = p.subject_id
  LEFT JOIN education_levels el ON el.id = p.education_level_id
`;

app.get('/api/products', (req, res) => {
  const {
    q,
    category,
    subject,
    level,
    format,
    minPrice,
    maxPrice,
    sort = 'popular',
    featured,
    trending,
    page = '1',
    limit = '12',
  } = req.query as Record<string, string | undefined>;

  const where: string[] = ["p.status = 'published'"];
  const params: Array<string | number> = [];

  if (q && q.trim()) {
    const like = `%${q.trim().toLowerCase()}%`;
    where.push('(LOWER(p.title) LIKE ? OR LOWER(p.short_description) LIKE ? OR LOWER(p.topic) LIKE ? OR LOWER(p.examination) LIKE ? OR LOWER(s.name) LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (category) {
    where.push('(p.category_id = ? OR c.slug = ?)');
    params.push(category, category);
  }
  if (subject) {
    where.push('(p.subject_id = ? OR s.slug = ?)');
    params.push(subject, subject);
  }
  if (level) {
    where.push('(p.education_level_id = ? OR el.slug = ?)');
    params.push(level, level);
  }
  if (format) {
    where.push('UPPER(p.file_format) = UPPER(?)');
    params.push(format);
  }
  if (minPrice !== undefined && minPrice !== '' && Number.isFinite(Number(minPrice))) {
    where.push('COALESCE(p.discount_price, p.regular_price) >= ?');
    params.push(Number(minPrice));
  }
  if (maxPrice !== undefined && maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
    where.push('COALESCE(p.discount_price, p.regular_price) <= ?');
    params.push(Number(maxPrice));
  }
  if (featured === '1' || featured === 'true') where.push('p.is_featured = 1');
  if (trending === '1' || trending === 'true') where.push('p.is_trending = 1');

  let orderBy = 'p.sales_count DESC, p.rating_avg DESC';
  if (sort === 'latest') orderBy = 'p.created_at DESC';
  else if (sort === 'price_asc') orderBy = 'COALESCE(p.discount_price, p.regular_price) ASC';
  else if (sort === 'price_desc') orderBy = 'COALESCE(p.discount_price, p.regular_price) DESC';
  else if (sort === 'rating') orderBy = 'p.rating_avg DESC, p.rating_count DESC';

  const pageNum = Math.max(1, parseInt(page || '1', 10) || 1);
  const limitNum = Math.min(48, Math.max(1, parseInt(limit || '12', 10) || 12));
  const offset = (pageNum - 1) * limitNum;

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const countRow = db
    .prepare(
      `SELECT COUNT(*) as total FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN subjects s ON s.id = p.subject_id
       LEFT JOIN education_levels el ON el.id = p.education_level_id
       ${whereSql}`
    )
    .get(...params) as { total: number };

  const rows = db
    .prepare(`${PRODUCT_SELECT} ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...params, limitNum, offset) as Array<Record<string, unknown>>;

  res.json({
    items: rows.map((r) => formatProductRow(r)),
    total: countRow.total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.max(1, Math.ceil(countRow.total / limitNum)),
  });
});

app.get('/api/products/:id', (req, res) => {
  const row = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Study material not found.' });
    return;
  }
  const isOwnerOrAdmin =
    req.user && (req.user.id === row.seller_id || req.user.roles.includes('admin'));
  if (row.status !== 'published' && !isOwnerOrAdmin) {
    res.status(404).json({ error: 'Study material is not publicly available.' });
    return;
  }

  const reviews = db
    .prepare(
      `SELECT r.id, r.rating, r.title, r.comment, r.created_at, u.full_name as user_name
       FROM product_reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.product_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(req.params.id);

  const related = db
    .prepare(
      `${PRODUCT_SELECT}
       WHERE p.status = 'published' AND p.id != ? AND (p.subject_id = ? OR p.category_id = ?)
       ORDER BY p.sales_count DESC LIMIT 3`
    )
    .all(req.params.id, row.subject_id as string, row.category_id as string) as Array<Record<string, unknown>>;

  const ownedIds = getOwnedProductIds(req.user?.id || null);

  res.json({
    product: formatProductRow(row, Boolean(isOwnerOrAdmin)),
    reviews,
    related: related.map((r) => formatProductRow(r)),
    alreadyOwned: ownedIds.has(req.params.id),
  });
});

app.get('/api/products/:id/samples/:sampleId', (req, res) => {
  const sample = db
    .prepare('SELECT * FROM product_samples WHERE id = ? AND product_id = ?')
    .get(req.params.sampleId, req.params.id) as
    | { id: string; storage_name: string; original_name: string; mime_type: string | null }
    | undefined;
  if (!sample) {
    res.status(404).json({ error: 'Sample file not found.' });
    return;
  }
  const safePath = resolveSafePath(SAMPLES_STORAGE_DIR, sample.storage_name);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Sample file unavailable on disk.' });
    return;
  }
  const isText = sample.storage_name.endsWith('.txt') || (sample.mime_type || '').startsWith('text/');
  if (req.query.preview === '1' && isText) {
    const content = fs.readFileSync(safePath, 'utf-8');
    res.json({ originalName: sample.original_name, content });
    return;
  }
  res.download(safePath, sample.original_name);
});

app.post('/api/products/:id/reviews', requireAuth, (req, res) => {
  const { rating, title, comment } = req.body || {};
  const ratingNum = Number(rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    res.status(400).json({ error: 'Rating must be between 1 and 5.' });
    return;
  }
  if (!comment || typeof comment !== 'string' || comment.trim().length < 5) {
    res.status(400).json({ error: 'Please write a short review comment (min 5 characters).' });
    return;
  }
  const product = db.prepare('SELECT id FROM products WHERE id = ? AND status = ?').get(req.params.id, 'published');
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO product_reviews (id, product_id, user_id, rating, title, comment, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(product_id, user_id) DO UPDATE SET rating = excluded.rating, title = excluded.title, comment = excluded.comment, created_at = excluded.created_at`
  ).run(createId('rev'), req.params.id, req.user!.id, ratingNum, typeof title === 'string' ? title.trim() : null, comment.trim(), now);

  const stats = db
    .prepare('SELECT AVG(rating) as avg_rating, COUNT(*) as count FROM product_reviews WHERE product_id = ?')
    .get(req.params.id) as { avg_rating: number; count: number };
  db.prepare('UPDATE products SET rating_avg = ?, rating_count = ? WHERE id = ?').run(
    Math.round((stats.avg_rating || 0) * 10) / 10,
    stats.count,
    req.params.id
  );
  res.status(201).json({ ok: true, ratingAvg: Math.round((stats.avg_rating || 0) * 10) / 10, ratingCount: stats.count });
});

app.get('/api/sellers', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT sp.*, u.full_name,
              (SELECT COUNT(*) FROM products p WHERE p.seller_id = sp.user_id AND p.status = 'published') as product_count,
              (SELECT COALESCE(SUM(p.sales_count), 0) FROM products p WHERE p.seller_id = sp.user_id) as total_sales
       FROM seller_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE sp.status = 'active'
       ORDER BY total_sales DESC`
    )
    .all();
  res.json({ sellers: rows });
});

app.get('/api/offers', (_req, res) => {
  const offers = db
    .prepare(
      `SELECT po.*,
              bp.title as buy_product_title,
              COALESCE(bp.discount_price, bp.regular_price) as buy_product_price,
              bp.cover_image as buy_product_cover,
              fp.title as free_product_title,
              COALESCE(fp.discount_price, fp.regular_price) as free_product_price
       FROM promotional_offers po
       LEFT JOIN products bp ON bp.id = po.buy_product_id
       LEFT JOIN products fp ON fp.id = po.free_product_id
       WHERE po.status = 'active'
       ORDER BY po.created_at DESC`
    )
    .all();
  const coupons = db
    .prepare(
      `SELECT code, type, value, min_order_amount, ends_at
       FROM coupons WHERE is_active = 1`
    )
    .all();
  res.json({ offers, coupons });
});

app.post('/api/contact', rateLimit(10, 60_000), (req, res) => {
  const { name, email, subject, message } = req.body || {};
  if (!name || !email || !message) {
    res.status(400).json({ error: 'Name, email, and message are required.' });
    return;
  }
  db.prepare(
    'INSERT INTO contact_messages (id, name, email, subject, message, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(createId('msg'), String(name).slice(0, 100), String(email).slice(0, 120), String(subject || 'General Inquiry').slice(0, 150), String(message).slice(0, 2000), new Date().toISOString());
  res.status(201).json({ ok: true, message: 'Thank you. Our support team has received your inquiry.' });
});

app.post('/api/reports', requireAuth, (req, res) => {
  const { productId, reason, details } = req.body || {};
  if (!productId || !reason) {
    res.status(400).json({ error: 'Product ID and reason are required.' });
    return;
  }
  db.prepare(
    'INSERT INTO reports (id, product_id, reporter_id, reason, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(createId('rpt'), productId, req.user!.id, String(reason).slice(0, 200), String(details || '').slice(0, 1000), 'open', new Date().toISOString());
  res.status(201).json({ ok: true });
});

// ============================================================
// CART CALCULATION, CHECKOUT & SECURE DOWNLOADS
// ============================================================
app.post('/api/cart/calculate', (req, res) => {
  const { productIds, couponCode } = req.body || {};
  if (!Array.isArray(productIds)) {
    res.status(400).json({ error: 'productIds must be an array.' });
    return;
  }
  const result = calculateCartPricing(productIds, couponCode || null, req.user?.id || null);
  res.json(result);
});

app.post('/api/orders/checkout', requireAuth, (req, res) => {
  const { productIds, couponCode, paymentProvider = 'mock', simulatedOutcome = 'success' } = req.body || {};
  if (!Array.isArray(productIds) || productIds.length === 0) {
    res.status(400).json({ error: 'Your cart is empty.' });
    return;
  }

  const calc = calculateCartPricing(productIds, couponCode || null, req.user!.id);
  if (calc.items.length === 0) {
    res.status(400).json({ error: 'No valid published study materials found in cart.' });
    return;
  }

  const payable = calc.items.filter((i) => !i.alreadyOwned);
  if (payable.length === 0) {
    res.status(400).json({ error: 'You already own every item in your cart. Visit My Purchases to download them.' });
    return;
  }

  const adapter = getPaymentAdapter(paymentProvider);
  const now = new Date().toISOString();
  const orderId = createId('ord');
  const orderNumber = `MPT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // Server-side payment verification (never trusts client status)
  const paymentResult = adapter.verifyPayment({
    orderId,
    amount: calc.totalAmount,
    currency: 'INR',
    simulatedOutcome: simulatedOutcome === 'failed' ? 'failed' : 'success',
  });

  if (paymentResult.status !== 'verified') {
    res.status(402).json({
      error: paymentResult.message,
      paymentStatus: 'failed',
      provider: paymentResult.provider,
    });
    return;
  }

  runInTransaction(() => {
    db.prepare(
      `INSERT INTO orders (
        id, buyer_id, order_number, subtotal, discount_total, bogo_discount_total,
        coupon_code, total_amount, currency, status, payment_provider, payment_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', 'completed', ?, 'paid', ?)`
    ).run(
      orderId,
      req.user!.id,
      orderNumber,
      calc.subtotal,
      calc.couponDiscountTotal,
      calc.bogoDiscountTotal,
      calc.couponCode,
      calc.totalAmount,
      paymentResult.provider,
      now
    );

    db.prepare(
      `INSERT INTO payments (id, order_id, provider, provider_ref, amount, currency, status, verified_at, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, 'INR', 'verified', ?, ?, ?)`
    ).run(
      createId('pay'),
      orderId,
      paymentResult.provider,
      paymentResult.providerRef,
      calc.totalAmount,
      now,
      JSON.stringify({ simulated: paymentResult.simulated, message: paymentResult.message }),
      now
    );

    if (calc.couponCode) {
      db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE UPPER(code) = UPPER(?)').run(calc.couponCode);
    }

    const allOrderLines = [...calc.items, ...calc.freeGiftItems];
    const uniqueLines = new Map<string, typeof allOrderLines[number]>();
    for (const line of allOrderLines) {
      if (!uniqueLines.has(line.productId)) uniqueLines.set(line.productId, line);
    }

    for (const item of uniqueLines.values()) {
      const orderItemId = createId('oi');
      db.prepare(
        `INSERT INTO order_items (
          id, order_id, product_id, seller_id, title, unit_price, discount_amount, final_price,
          is_free_bogo, offer_id, commission_rate, commission_amount, seller_earning
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orderItemId,
        orderId,
        item.productId,
        item.sellerId,
        item.title,
        item.unitPrice,
        item.discountAmount,
        item.finalPrice,
        item.isFreeBogo ? 1 : 0,
        item.offerId,
        item.commissionRate,
        item.commissionAmount,
        item.sellerEarning
      );

      db.prepare('UPDATE products SET sales_count = sales_count + 1 WHERE id = ?').run(item.productId);

      // Commission & Seller wallet ledger (only when net final price > 0)
      if (item.finalPrice > 0) {
        ensureSellerWallet(item.sellerId);
        db.prepare(
          `INSERT INTO commissions (id, order_id, order_item_id, seller_id, gross_amount, rate_percent, commission_amount, seller_net_amount, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          createId('com'),
          orderId,
          orderItemId,
          item.sellerId,
          item.finalPrice,
          item.commissionRate,
          item.commissionAmount,
          item.sellerEarning,
          now
        );

        db.prepare(
          `UPDATE seller_wallets
           SET total_earnings = ROUND(total_earnings + ?, 2),
               available_balance = ROUND(available_balance + ?, 2),
               updated_at = ?
           WHERE seller_id = ?`
        ).run(item.sellerEarning, item.sellerEarning, now, item.sellerId);

        db.prepare(
          `INSERT INTO wallet_transactions (id, seller_id, type, amount, reference_id, description, created_at)
           VALUES (?, ?, 'sale_earning', ?, ?, ?, ?)`
        ).run(
          createId('wtx'),
          item.sellerId,
          item.sellerEarning,
          orderId,
          `Sale of "${item.title}" (${orderNumber}) — ${item.commissionRate}% platform fee deducted`,
          now
        );

        createNotification(
          item.sellerId,
          'New sale completed',
          `"${item.title}" sold in ${orderNumber}. ${calc.currency} ${item.sellerEarning.toFixed(2)} credited to your wallet.`,
          'sale',
          '/seller'
        );
      }
    }

    createNotification(
      req.user!.id,
      'Payment confirmed & downloads unlocked',
      `Order ${orderNumber} (${calc.currency} ${calc.totalAmount.toFixed(2)}) is verified. Visit My Purchases to download your study files.`,
      'payment',
      '/buyer'
    );
  });

  logAudit(req.user!.id, 'order_paid', 'order', orderId, `${orderNumber} total ${calc.totalAmount} (${paymentResult.provider})`);

  res.status(201).json({
    order: {
      id: orderId,
      orderNumber,
      totalAmount: calc.totalAmount,
      currency: calc.currency,
      paymentRef: paymentResult.providerRef,
      paymentMessage: paymentResult.message,
      simulated: paymentResult.simulated,
      items: [...calc.items, ...calc.freeGiftItems],
    },
  });
});

// ============================================================
// BUYER DASHBOARD, PURCHASES, WISHLIST & SECURE DOWNLOADS
// ============================================================
app.get('/api/buyer/dashboard', requireAuth, (req, res) => {
  const maxDownloads = Number(getSetting('max_download_limit', '10'));
  const purchases = db
    .prepare(
      `SELECT oi.id as order_item_id, oi.order_id, oi.product_id, oi.title, oi.final_price, oi.is_free_bogo,
              o.order_number, o.created_at as purchased_at,
              p.file_format, p.file_size, p.page_count, p.cover_image,
              COALESCE(sp.display_name, u.full_name) as seller_name,
              (SELECT COUNT(*) FROM download_logs dl WHERE dl.user_id = o.buyer_id AND dl.product_id = oi.product_id) as download_count
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       JOIN users u ON u.id = oi.seller_id
       LEFT JOIN seller_profiles sp ON sp.user_id = oi.seller_id
       WHERE o.buyer_id = ? AND o.payment_status = 'paid'
       ORDER BY o.created_at DESC`
    )
    .all(req.user!.id);

  const orders = db
    .prepare('SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC')
    .all(req.user!.id);

  const wishlistRows = db
    .prepare(
      `${PRODUCT_SELECT}
       JOIN wishlists w ON w.product_id = p.id
       WHERE w.user_id = ?
       ORDER BY w.created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const downloadHistory = db
    .prepare(
      `SELECT dl.id, dl.downloaded_at, p.title, p.file_format, o.order_number
       FROM download_logs dl
       JOIN products p ON p.id = dl.product_id
       JOIN orders o ON o.id = dl.order_id
       WHERE dl.user_id = ?
       ORDER BY dl.downloaded_at DESC
       LIMIT 30`
    )
    .all(req.user!.id);

  const reviews = db
    .prepare(
      `SELECT r.*, p.title as product_title
       FROM product_reviews r
       JOIN products p ON p.id = r.product_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(req.user!.id);

  res.json({
    purchases: purchases.map((p) => ({ ...(p as Record<string, unknown>), maxDownloads })),
    orders,
    wishlist: wishlistRows.map((r) => formatProductRow(r)),
    downloadHistory,
    reviews,
  });
});

app.post('/api/wishlist/toggle', requireAuth, (req, res) => {
  const { productId } = req.body || {};
  if (!productId) {
    res.status(400).json({ error: 'productId is required.' });
    return;
  }
  const existing = db
    .prepare('SELECT 1 FROM wishlists WHERE user_id = ? AND product_id = ?')
    .get(req.user!.id, productId);
  if (existing) {
    db.prepare('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?').run(req.user!.id, productId);
    res.json({ saved: false });
  } else {
    db.prepare('INSERT INTO wishlists (user_id, product_id, created_at) VALUES (?, ?, ?)').run(
      req.user!.id,
      productId,
      new Date().toISOString()
    );
    res.json({ saved: true });
  }
});

// Protected digital download endpoint — verifies verified payment ownership + download limit + SHA-256 integrity
app.get('/api/downloads/:productId', requireAuth, (req, res) => {
  const productId = req.params.productId;
  const ownership = db
    .prepare(
      `SELECT o.id as order_id
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.buyer_id = ? AND oi.product_id = ? AND o.payment_status = 'paid'
       ORDER BY o.created_at DESC LIMIT 1`
    )
    .get(req.user!.id, productId) as { order_id: string } | undefined;

  if (!ownership && !req.user!.roles.includes('admin')) {
    res.status(403).json({ error: 'Access denied. Purchase this material before downloading.' });
    return;
  }

  const maxDownloads = Number(getSetting('max_download_limit', '10'));
  if (ownership) {
    const used = db
      .prepare('SELECT COUNT(*) as count FROM download_logs WHERE user_id = ? AND product_id = ?')
      .get(req.user!.id, productId) as { count: number };
    if (used.count >= maxDownloads) {
      res.status(429).json({ error: `Download limit (${maxDownloads}) reached for this item.` });
      return;
    }
  }

  const fileRow = db
    .prepare('SELECT * FROM product_files WHERE product_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(productId) as
    | { storage_name: string; original_name: string; sha256: string }
    | undefined;

  if (!fileRow) {
    res.status(404).json({ error: 'Downloadable file not found.' });
    return;
  }

  const safePath = resolveSafePath(PRIVATE_STORAGE_DIR, fileRow.storage_name);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'File unavailable on server storage.' });
    return;
  }

  // Verify file integrity checksum
  const currentHash = sha256File(safePath);
  if (fileRow.sha256 && currentHash !== fileRow.sha256) {
    res.status(500).json({ error: 'File integrity verification failed. Please contact support.' });
    return;
  }

  if (ownership) {
    db.prepare(
      'INSERT INTO download_logs (id, user_id, product_id, order_id, downloaded_at) VALUES (?, ?, ?, ?, ?)'
    ).run(createId('dl'), req.user!.id, productId, ownership.order_id, new Date().toISOString());
  }

  res.download(safePath, fileRow.original_name);
});

// ============================================================
// SELLER ACTIVATION, UPLOAD, ANALYTICS & PAYOUTS
// ============================================================
app.post('/api/seller/activate', requireAuth, (req, res) => {
  const { displayName, headline, bio, expertise, subjects, educationLevel, contactEmail } = req.body || {};
  const now = new Date().toISOString();

  runInTransaction(() => {
    db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role, created_at) VALUES (?, ?, ?)').run(
      req.user!.id,
      'seller',
      now
    );
    db.prepare(
      `INSERT INTO seller_profiles (user_id, display_name, headline, bio, expertise, subjects, education_level, contact_email, status, verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         display_name = excluded.display_name,
         headline = excluded.headline,
         bio = excluded.bio,
         expertise = excluded.expertise,
         subjects = excluded.subjects,
         education_level = excluded.education_level,
         contact_email = excluded.contact_email`
    ).run(
      req.user!.id,
      (displayName || req.user!.fullName).trim(),
      (headline || 'Independent Educator').trim(),
      (bio || '').trim(),
      (expertise || '').trim(),
      (subjects || '').trim(),
      (educationLevel || '').trim(),
      (contactEmail || req.user!.email).trim(),
      now
    );
    ensureSellerWallet(req.user!.id);
  });

  createNotification(req.user!.id, 'Seller account activated', 'You can now upload study materials for moderation review.', 'seller', '/seller');
  logAudit(req.user!.id, 'seller_activated', 'seller', req.user!.id, 'User activated seller workspace');
  res.json({ user: loadUserById(req.user!.id) });
});

app.get('/api/seller/dashboard', requireRole('seller'), (req, res) => {
  const sellerId = req.user!.id;
  ensureSellerWallet(sellerId);

  const products = db
    .prepare(`${PRODUCT_SELECT} WHERE p.seller_id = ? ORDER BY p.created_at DESC`)
    .all(sellerId) as Array<Record<string, unknown>>;

  const wallet = db.prepare('SELECT * FROM seller_wallets WHERE seller_id = ?').get(sellerId) as Record<string, unknown>;
  const transactions = db
    .prepare('SELECT * FROM wallet_transactions WHERE seller_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(sellerId);
  const payouts = db
    .prepare('SELECT * FROM payout_requests WHERE seller_id = ? ORDER BY requested_at DESC')
    .all(sellerId);
  const offers = db
    .prepare(
      `SELECT po.*, bp.title as buy_product_title, fp.title as free_product_title
       FROM promotional_offers po
       LEFT JOIN products bp ON bp.id = po.buy_product_id
       LEFT JOIN products fp ON fp.id = po.free_product_id
       WHERE po.seller_id = ?
       ORDER BY po.created_at DESC`
    )
    .all(sellerId);

  const statsRow = db
    .prepare(
      `SELECT COUNT(*) as total_products,
              SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as published_products,
              SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END) as pending_products,
              SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_products,
              COALESCE(SUM(sales_count), 0) as total_sales
       FROM products WHERE seller_id = ?`
    )
    .get(sellerId) as Record<string, number>;

  const finRow = db
    .prepare(
      `SELECT COALESCE(SUM(gross_amount), 0) as gross_revenue,
              COALESCE(SUM(commission_amount), 0) as total_commission,
              COALESCE(SUM(seller_net_amount), 0) as net_earnings
       FROM commissions WHERE seller_id = ?`
    )
    .get(sellerId) as Record<string, number>;

  const dlRow = db
    .prepare(
      `SELECT COUNT(*) as total_downloads
       FROM download_logs dl
       JOIN products p ON p.id = dl.product_id
       WHERE p.seller_id = ?`
    )
    .get(sellerId) as { total_downloads: number };

  res.json({
    products: products.map((p) => formatProductRow(p, true)),
    wallet,
    transactions,
    payouts,
    offers,
    analytics: {
      totalProducts: statsRow.total_products || 0,
      publishedProducts: statsRow.published_products || 0,
      pendingProducts: statsRow.pending_products || 0,
      rejectedProducts: statsRow.rejected_products || 0,
      totalSales: statsRow.total_sales || 0,
      grossRevenue: finRow.gross_revenue || 0,
      totalCommission: finRow.total_commission || 0,
      netEarnings: finRow.net_earnings || 0,
      totalDownloads: dlRow.total_downloads || 0,
    },
  });
});

app.post(
  '/api/seller/products',
  requireRole('seller'),
  uploadMiddleware.fields([
    { name: 'mainFile', maxCount: 1 },
    { name: 'samples', maxCount: 4 },
  ]),
  (req, res) => {
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const shortDescription = String(body.shortDescription || '').trim();
    const description = String(body.description || shortDescription).trim();
    const regularPrice = Number(body.regularPrice);
    const discountPrice = body.discountPrice !== '' && body.discountPrice !== undefined ? Number(body.discountPrice) : null;

    if (!title || title.length < 4) {
      res.status(400).json({ error: 'Material title must be at least 4 characters.' });
      return;
    }
    if (!Number.isFinite(regularPrice) || regularPrice <= 0) {
      res.status(400).json({ error: 'Regular price must be greater than zero.' });
      return;
    }
    if (discountPrice !== null && (!Number.isFinite(discountPrice) || discountPrice < 0 || discountPrice >= regularPrice)) {
      res.status(400).json({ error: 'Discount price must be lower than the regular price.' });
      return;
    }

    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const mainFile = files.mainFile?.[0];
    const sampleFiles = files.samples || [];
    const status = body.submitAsDraft === 'true' ? 'draft' : 'pending_review';
    const now = new Date().toISOString();
    const productId = createId('prod');

    const fileFormat = String(body.fileFormat || (mainFile ? path.extname(mainFile.originalname).slice(1).toUpperCase() : 'PDF')).toUpperCase();
    const coverImage =
      typeof body.coverImage === 'string' && body.coverImage.startsWith('/src/assets/images/')
        ? body.coverImage
        : '/src/assets/images/product_jee_math_1797070471009.jpg';

    runInTransaction(() => {
      db.prepare(
        `INSERT INTO products (
          id, seller_id, title, short_description, description, category_id, subject_id, education_level_id,
          class_grade, university, examination, board, course, topic, material_type, file_format, file_size,
          page_count, regular_price, discount_price, cover_image, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        productId,
        req.user!.id,
        title,
        shortDescription || title,
        description || shortDescription || title,
        body.categoryId || null,
        body.subjectId || null,
        body.educationLevelId || null,
        body.classGrade || null,
        body.university || null,
        body.examination || null,
        body.board || null,
        body.course || null,
        body.topic || null,
        body.materialType || 'Notes',
        fileFormat,
        mainFile ? formatFileSize(mainFile.size) : '1.4 MB',
        body.pageCount ? Number(body.pageCount) : null,
        regularPrice,
        discountPrice,
        coverImage,
        status,
        now,
        now
      );

      if (mainFile) {
        db.prepare(
          `INSERT INTO product_files (id, product_id, storage_name, original_name, mime_type, size_bytes, sha256, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          createId('fil'),
          productId,
          mainFile.filename,
          mainFile.originalname,
          mainFile.mimetype,
          mainFile.size,
          sha256File(mainFile.path),
          now
        );
      } else {
        // Generate placeholder study doc if seller didn't attach a binary during quick test
        const fallbackName = `${productId}_doc.txt`;
        const fullPath = path.resolve(PRIVATE_STORAGE_DIR, fallbackName);
        fs.writeFileSync(fullPath, `${title}\n\n${description}\n`, 'utf-8');
        db.prepare(
          `INSERT INTO product_files (id, product_id, storage_name, original_name, mime_type, size_bytes, sha256, created_at)
           VALUES (?, ?, ?, ?, 'text/plain', ?, ?, ?)`
        ).run(createId('fil'), productId, fallbackName, `${title.replace(/[^a-zA-Z0-9]+/g, '_')}.txt`, fs.statSync(fullPath).size, sha256File(fullPath), now);
      }

      for (const sFile of sampleFiles) {
        db.prepare(
          `INSERT INTO product_samples (id, product_id, storage_name, original_name, mime_type, size_bytes, caption, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Seller uploaded sample', ?)`
        ).run(createId('smp'), productId, sFile.filename, sFile.originalname, sFile.mimetype, sFile.size, now);
      }

      if (status === 'pending_review') {
        const admins = db.prepare("SELECT user_id FROM user_roles WHERE role = 'admin'").all() as Array<{ user_id: string }>;
        for (const a of admins) {
          createNotification(a.user_id, 'New material submitted', `"${title}" awaits moderation approval.`, 'moderation', '/admin');
        }
      }
    });

    logAudit(req.user!.id, 'product_created', 'product', productId, `Status: ${status}`);
    res.status(201).json({ id: productId, status });
  }
);

app.patch('/api/seller/products/:id/publish', requireRole('seller'), (req, res) => {
  const row = db
    .prepare('SELECT id, status, title FROM products WHERE id = ? AND seller_id = ?')
    .get(req.params.id, req.user!.id) as { id: string; status: string; title: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (row.status === 'approved') {
    db.prepare("UPDATE products SET status = 'published', updated_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
    res.json({ ok: true, status: 'published' });
  } else if (row.status === 'draft' || row.status === 'rejected') {
    db.prepare("UPDATE products SET status = 'pending_review', rejection_reason = NULL, updated_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
    res.json({ ok: true, status: 'pending_review' });
  } else {
    res.status(400).json({ error: 'Only approved items can be published directly. Draft or rejected items must be submitted for review.' });
  }
});

app.post('/api/seller/payouts', requireRole('seller'), (req, res) => {
  const amount = Number(req.body?.amount);
  const method = String(req.body?.method || 'UPI / Bank Transfer').trim();
  const accountDetails = String(req.body?.accountDetails || '').trim();
  const minPayout = Number(getSetting('min_payout_amount', '500'));

  if (!Number.isFinite(amount) || amount < minPayout) {
    res.status(400).json({ error: `Minimum payout amount is ${getSetting('currency_symbol', 'Rs')} ${minPayout}.` });
    return;
  }
  if (!accountDetails || accountDetails.length < 5) {
    res.status(400).json({ error: 'Please provide valid UPI ID or bank account details.' });
    return;
  }

  const now = new Date().toISOString();
  const payoutId = createId('pyo');
  try {
    runInTransaction(() => {
      const wallet = db
        .prepare('SELECT available_balance FROM seller_wallets WHERE seller_id = ?')
        .get(req.user!.id) as { available_balance: number } | undefined;
      if (!wallet || wallet.available_balance < amount) {
        throw new Error('Insufficient available balance for this payout request.');
      }

      db.prepare(
        `UPDATE seller_wallets
         SET available_balance = ROUND(available_balance - ?, 2),
             pending_payout = ROUND(pending_payout + ?, 2),
             updated_at = ?
         WHERE seller_id = ?`
      ).run(amount, amount, now, req.user!.id);

      db.prepare(
        `INSERT INTO payout_requests (id, seller_id, amount, method, account_details, status, requested_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?)`
      ).run(payoutId, req.user!.id, amount, method, accountDetails, now);

      db.prepare(
        `INSERT INTO wallet_transactions (id, seller_id, type, amount, reference_id, description, created_at)
         VALUES (?, ?, 'payout_requested', ?, ?, ?, ?)`
      ).run(createId('wtx'), req.user!.id, -amount, payoutId, `Payout requested via ${method}`, now);

      const admins = db.prepare("SELECT user_id FROM user_roles WHERE role = 'admin'").all() as Array<{ user_id: string }>;
      for (const a of admins) {
        createNotification(a.user_id, 'Payout request received', `${req.user!.fullName} requested ${getSetting('currency_symbol', 'Rs')} ${amount}.`, 'finance', '/admin');
      }
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to request payout.' });
    return;
  }

  logAudit(req.user!.id, 'payout_requested', 'payout', payoutId, `Amount ${amount}`);
  res.status(201).json({ ok: true, id: payoutId });
});

app.post('/api/seller/offers', requireRole('seller'), (req, res) => {
  const { title, description, offerType, buyProductId, freeProductId, discountPercent } = req.body || {};
  if (!title || !buyProductId) {
    res.status(400).json({ error: 'Title and primary product are required.' });
    return;
  }
  const ownsPrimary = db
    .prepare('SELECT id FROM products WHERE id = ? AND seller_id = ?')
    .get(buyProductId, req.user!.id);
  if (!ownsPrimary) {
    res.status(403).json({ error: 'You can only create offers on your own products.' });
    return;
  }
  const id = createId('off');
  db.prepare(
    `INSERT INTO promotional_offers (
      id, title, description, offer_type, buy_product_id, free_product_id, discount_percent, seller_id, status, starts_at, ends_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?)`
  ).run(
    id,
    String(title).trim(),
    String(description || '').trim(),
    offerType === 'bogo' ? 'bogo' : 'percentage',
    buyProductId,
    freeProductId || null,
    discountPercent ? Number(discountPercent) : null,
    req.user!.id,
    new Date().toISOString(),
    new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
    new Date().toISOString()
  );
  res.status(201).json({ ok: true, id, status: 'pending_approval' });
});

// ============================================================
// ADMIN CONTROL PANEL
// ============================================================
app.get('/api/admin/dashboard', requireRole('admin'), (_req, res) => {
  const totals = {
    users: (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c,
    buyers: (db.prepare("SELECT COUNT(*) as c FROM user_roles WHERE role = 'buyer'").get() as { c: number }).c,
    sellers: (db.prepare("SELECT COUNT(*) as c FROM user_roles WHERE role = 'seller'").get() as { c: number }).c,
    products: (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c,
    pendingApprovals: (db.prepare("SELECT COUNT(*) as c FROM products WHERE status = 'pending_review'").get() as { c: number }).c,
    publishedProducts: (db.prepare("SELECT COUNT(*) as c FROM products WHERE status = 'published'").get() as { c: number }).c,
    rejectedProducts: (db.prepare("SELECT COUNT(*) as c FROM products WHERE status = 'rejected'").get() as { c: number }).c,
    orders: (db.prepare("SELECT COUNT(*) as c FROM orders WHERE payment_status = 'paid'").get() as { c: number }).c,
    grossSales: (db.prepare("SELECT COALESCE(SUM(total_amount), 0) as s FROM orders WHERE payment_status = 'paid'").get() as { s: number }).s,
    platformRevenue: (db.prepare('SELECT COALESCE(SUM(commission_amount), 0) as s FROM commissions').get() as { s: number }).s,
    sellerEarnings: (db.prepare('SELECT COALESCE(SUM(seller_net_amount), 0) as s FROM commissions').get() as { s: number }).s,
    pendingPayoutsAmount: (db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payout_requests WHERE status = 'pending'").get() as { s: number }).s,
  };

  const products = (db.prepare(`${PRODUCT_SELECT} ORDER BY CASE WHEN p.status = 'pending_review' THEN 0 ELSE 1 END, p.created_at DESC`).all() as Array<Record<string, unknown>>).map((p) =>
    formatProductRow(p, true)
  );
  const users = db
    .prepare('SELECT id, email, full_name, phone, status, created_at FROM users ORDER BY created_at DESC')
    .all()
    .map((u) => {
      const user = u as Record<string, unknown>;
      return { ...user, roles: getUserRoles(user.id as string) };
    });
  const orders = db
    .prepare(
      `SELECT o.*, u.full_name as buyer_name, u.email as buyer_email
       FROM orders o JOIN users u ON u.id = o.buyer_id
       ORDER BY o.created_at DESC LIMIT 50`
    )
    .all();
  const payouts = db
    .prepare(
      `SELECT pr.*, u.full_name as seller_name, u.email as seller_email
       FROM payout_requests pr JOIN users u ON u.id = pr.seller_id
       ORDER BY CASE WHEN pr.status = 'pending' THEN 0 ELSE 1 END, pr.requested_at DESC`
    )
    .all();
  const offers = db
    .prepare(
      `SELECT po.*, bp.title as buy_product_title, fp.title as free_product_title
       FROM promotional_offers po
       LEFT JOIN products bp ON bp.id = po.buy_product_id
       LEFT JOIN products fp ON fp.id = po.free_product_id
       ORDER BY po.created_at DESC`
    )
    .all();
  const coupons = db.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all();
  const categories = db.prepare('SELECT * FROM categories ORDER BY name ASC').all();
  const subjects = db.prepare('SELECT * FROM subjects ORDER BY name ASC').all();
  const auditLogs = db
    .prepare(
      `SELECT al.*, u.full_name as actor_name
       FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.created_at DESC LIMIT 60`
    )
    .all();

  res.json({
    totals,
    products,
    users,
    orders,
    payouts,
    offers,
    coupons,
    categories,
    subjects,
    auditLogs,
    settings: {
      globalCommissionPercent: Number(getSetting('global_commission_percent', '10')),
      minPayoutAmount: Number(getSetting('min_payout_amount', '500')),
      maxDownloadLimit: Number(getSetting('max_download_limit', '10')),
      payoutSchedule: getSetting('payout_schedule', 'Weekly (Every Friday)'),
      currencySymbol: getSetting('currency_symbol', 'Rs'),
    },
  });
});

app.post('/api/admin/products/:id/moderate', requireRole('admin'), (req, res) => {
  const { action, reason, isFeatured, isTrending } = req.body || {};
  const product = db
    .prepare('SELECT id, seller_id, title FROM products WHERE id = ?')
    .get(req.params.id) as { id: string; seller_id: string; title: string } | undefined;
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const now = new Date().toISOString();
  if (action === 'approve' || action === 'publish') {
    db.prepare("UPDATE products SET status = 'published', rejection_reason = NULL, updated_at = ? WHERE id = ?").run(now, product.id);
    createNotification(product.seller_id, 'Product approved & published', `"${product.title}" is now live in the public marketplace.`, 'moderation', '/seller');
  } else if (action === 'reject') {
    db.prepare("UPDATE products SET status = 'rejected', rejection_reason = ?, updated_at = ? WHERE id = ?").run(
      String(reason || 'Does not meet quality guidelines.').trim(),
      now,
      product.id
    );
    createNotification(product.seller_id, 'Product rejected', `"${product.title}" requires updates: ${reason || 'Quality review failed.'}`, 'moderation', '/seller');
  } else if (action === 'suspend') {
    db.prepare("UPDATE products SET status = 'suspended', rejection_reason = ?, updated_at = ? WHERE id = ?").run(
      String(reason || 'Suspended by moderation team.').trim(),
      now,
      product.id
    );
    createNotification(product.seller_id, 'Product suspended', `"${product.title}" was suspended: ${reason || 'Policy review.'}`, 'moderation', '/seller');
  } else if (action === 'toggle_flags') {
    db.prepare('UPDATE products SET is_featured = ?, is_trending = ?, updated_at = ? WHERE id = ?').run(
      isFeatured ? 1 : 0,
      isTrending ? 1 : 0,
      now,
      product.id
    );
  } else {
    res.status(400).json({ error: 'Invalid moderation action.' });
    return;
  }

  db.prepare('INSERT INTO moderation_logs (id, product_id, admin_id, action, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    createId('mod'),
    product.id,
    req.user!.id,
    action,
    reason || null,
    now
  );
  logAudit(req.user!.id, `product_${action}`, 'product', product.id, reason || product.title);
  res.json({ ok: true });
});

app.patch('/api/admin/users/:id/status', requireRole('admin'), (req, res) => {
  const { status } = req.body || {};
  if (!['active', 'suspended'].includes(status)) {
    res.status(400).json({ error: 'Status must be active or suspended.' });
    return;
  }
  if (req.params.id === req.user!.id) {
    res.status(400).json({ error: 'Cannot suspend your own admin account.' });
    return;
  }
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, req.params.id);
  logAudit(req.user!.id, `user_${status}`, 'user', req.params.id, `Account set to ${status}`);
  res.json({ ok: true });
});

app.post('/api/admin/payouts/:id/process', requireRole('admin'), (req, res) => {
  const { action, adminNote } = req.body || {};
  if (!['approve', 'reject'].includes(action)) {
    res.status(400).json({ error: 'Action must be approve or reject.' });
    return;
  }
  const now = new Date().toISOString();
  try {
    runInTransaction(() => {
      const payout = db.prepare('SELECT * FROM payout_requests WHERE id = ?').get(req.params.id) as
        | { id: string; seller_id: string; amount: number; status: string }
        | undefined;
      if (!payout || payout.status !== 'pending') {
        throw new Error('Payout request not found or already processed.');
      }

      if (action === 'approve') {
        db.prepare("UPDATE payout_requests SET status = 'paid', admin_note = ?, processed_at = ? WHERE id = ?").run(
          adminNote || 'Processed via manual transfer adapter',
          now,
          payout.id
        );
        db.prepare(
          `UPDATE seller_wallets
           SET pending_payout = MAX(0, ROUND(pending_payout - ?, 2)),
               total_withdrawn = ROUND(total_withdrawn + ?, 2),
               updated_at = ?
           WHERE seller_id = ?`
        ).run(payout.amount, payout.amount, now, payout.seller_id);
        db.prepare(
          `INSERT INTO wallet_transactions (id, seller_id, type, amount, reference_id, description, created_at)
           VALUES (?, ?, 'payout_completed', ?, ?, 'Payout approved and processed', ?)`
        ).run(createId('wtx'), payout.seller_id, -payout.amount, payout.id, now);
        createNotification(payout.seller_id, 'Payout processed', `Your payout of ${getSetting('currency_symbol', 'Rs')} ${payout.amount} has been approved.`, 'finance', '/seller');
      } else {
        db.prepare("UPDATE payout_requests SET status = 'rejected', admin_note = ?, processed_at = ? WHERE id = ?").run(
          adminNote || 'Account details require verification',
          now,
          payout.id
        );
        db.prepare(
          `UPDATE seller_wallets
           SET pending_payout = MAX(0, ROUND(pending_payout - ?, 2)),
               available_balance = ROUND(available_balance + ?, 2),
               updated_at = ?
           WHERE seller_id = ?`
        ).run(payout.amount, payout.amount, now, payout.seller_id);
        createNotification(payout.seller_id, 'Payout rejected & refunded', `Payout request for ${getSetting('currency_symbol', 'Rs')} ${payout.amount} was returned to your available balance.`, 'finance', '/seller');
      }
      logAudit(req.user!.id, `payout_${action}`, 'payout', payout.id, adminNote || '');
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to process payout.' });
    return;
  }
  res.json({ ok: true });
});

app.put('/api/admin/settings', requireRole('admin'), (req, res) => {
  const { globalCommissionPercent, minPayoutAmount, maxDownloadLimit, payoutSchedule } = req.body || {};
  if (globalCommissionPercent !== undefined) {
    const val = Math.min(50, Math.max(0, Number(globalCommissionPercent)));
    setSetting('global_commission_percent', String(val));
  }
  if (minPayoutAmount !== undefined) setSetting('min_payout_amount', String(Math.max(0, Number(minPayoutAmount))));
  if (maxDownloadLimit !== undefined) setSetting('max_download_limit', String(Math.max(1, Number(maxDownloadLimit))));
  if (payoutSchedule) setSetting('payout_schedule', String(payoutSchedule));
  logAudit(req.user!.id, 'settings_updated', 'platform_settings', null, `Commission ${getSetting('global_commission_percent', '10')}%`);
  res.json({ ok: true });
});

app.post('/api/admin/categories', requireRole('admin'), (req, res) => {
  const { name, description } = req.body || {};
  if (!name || String(name).trim().length < 2) {
    res.status(400).json({ error: 'Category name required.' });
    return;
  }
  const cleanName = String(name).trim();
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  db.prepare('INSERT INTO categories (id, name, slug, description, created_at) VALUES (?, ?, ?, ?, ?)').run(
    createId('cat'),
    cleanName,
    slug,
    String(description || '').trim(),
    new Date().toISOString()
  );
  res.status(201).json({ ok: true });
});

app.post('/api/admin/coupons', requireRole('admin'), (req, res) => {
  const { code, type, value, minOrderAmount } = req.body || {};
  if (!code || !value) {
    res.status(400).json({ error: 'Coupon code and value are required.' });
    return;
  }
  const cleanCode = String(code).trim().toUpperCase();
  db.prepare(
    `INSERT INTO coupons (id, code, type, value, min_order_amount, max_uses, used_count, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, 500, 0, 1, ?)`
  ).run(createId('cpn'), cleanCode, type === 'fixed' ? 'fixed' : 'percent', Number(value), Number(minOrderAmount || 0), new Date().toISOString());
  res.status(201).json({ ok: true });
});

app.patch('/api/admin/offers/:id', requireRole('admin'), (req, res) => {
  const { status } = req.body || {};
  if (!['active', 'inactive', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  db.prepare('UPDATE promotional_offers SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

// ============================================================
// NOTIFICATIONS & WEB PUSH SUBSCRIPTIONS
// ============================================================
app.get('/api/notifications', requireAuth, (req, res) => {
  const items = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(req.user!.id);
  const unreadCount = (db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user!.id) as { c: number }).c;
  res.json({ items, unreadCount });
});

app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

app.delete('/api/notifications/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM notifications WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

app.post('/api/push/subscribe', requireAuth, (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!endpoint) {
    res.status(400).json({ error: 'Endpoint required.' });
    return;
  }
  db.prepare(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, keys_json, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET keys_json = excluded.keys_json`
  ).run(createId('psh'), req.user!.id, String(endpoint), JSON.stringify(keys || {}), new Date().toISOString());
  res.json({ ok: true, note: 'Stored locally for Web Push delivery once VAPID keys are configured.' });
});

// Error handler for Multer & API
app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(400).json({ error: err.message || 'Request failed.' });
});

// ============================================================
// VITE MIDDLEWARE (DEV) OR STATIC DIST (PROD)
// ============================================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT || 3000);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MyPrivateTutor.com server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
