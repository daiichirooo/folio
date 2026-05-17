import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const rootDir = fileURLToPath(new URL(".", import.meta.url));
const dbPath = process.env.FOLIO_DB || join(rootDir, "folio.sqlite");
const port = Number(process.env.PORT || 4175);
const maxBodyBytes = Number(process.env.FOLIO_MAX_BODY_BYTES || 120_000_000);
const db = new DatabaseSync(dbPath);

const majorSeed = [
  ["Architectural Design", "#c8a96e", "Exploring spatial design and built environments"],
  ["Communication Design", "#ff6a2a", "Visual communication and graphic design"],
  ["Design and Technology", "#5ef2ff", "Digital design and emerging technologies"],
  ["Design History & Practice", "#d9cf8a", "History and theory of design"],
  ["Fashion Design", "#ff56d6", "Apparel and textile design"],
  ["Fine Arts", "#9cff57", "Traditional and contemporary fine arts"],
  ["Illustration", "#fff000", "Visual storytelling and illustration"],
  ["Integrated Design", "#76d9ff", "Cross-disciplinary design practice"],
  ["Interior Design", "#ff8b45", "Interior spaces and environmental design"],
  ["Management, Leadership, and Entrepreneurship", "#f7f4ec", "Design business and innovation"],
  ["Photography", "#f7f4ec", "Photographic arts and visual documentation"],
  ["Product Design", "#b9ff6b", "Industrial and product design"],
  ["Strategic Design & Management", "#b678ff", "Design strategy and leadership"],
  ["Associate's Degrees in Design and Fashion", "#ffb24a", "Foundation design and fashion programs"],
];

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mov": "video/quicktime",
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
};

function initDb() {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL CHECK (email LIKE '%@newschool.edu'),
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      major TEXT,
      class_year INTEGER,
      bio TEXT,
      avatar_url TEXT,
      instagram_handle TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS majors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      accent_color TEXT NOT NULL DEFAULT '#f2f0eb',
      description TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS artworks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      main_visual_url TEXT NOT NULL,
      artist_id INTEGER NOT NULL,
      major_id INTEGER NOT NULL,
      class_year INTEGER NOT NULL,
      price REAL,
      card_shape TEXT DEFAULT 'landscape',
      seed_likes INTEGER DEFAULT 0,
      is_available BOOLEAN DEFAULT TRUE,
      view_count INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (artist_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (major_id) REFERENCES majors(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS artwork_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      artwork_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      caption TEXT,
      display_order INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS artwork_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      artwork_id INTEGER NOT NULL,
      tag TEXT NOT NULL,
      FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      artwork_id INTEGER NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE,
      UNIQUE(user_id, artwork_id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      artwork_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS purchase_inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      artwork_id INTEGER NOT NULL,
      buyer_id INTEGER NOT NULL,
      seller_id INTEGER NOT NULL,
      message TEXT,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE,
      FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token TEXT UNIQUE NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_users_full_name ON users(full_name);
    CREATE INDEX IF NOT EXISTS idx_artworks_artist ON artworks(artist_id);
    CREATE INDEX IF NOT EXISTS idx_artworks_major ON artworks(major_id);
    CREATE INDEX IF NOT EXISTS idx_artwork_tags ON artwork_tags(artwork_id);
    CREATE INDEX IF NOT EXISTS idx_likes_artwork ON likes(artwork_id);
    CREATE INDEX IF NOT EXISTS idx_likes_user ON likes(user_id);
    CREATE INDEX IF NOT EXISTS idx_comments_artwork ON comments(artwork_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);
  `);

  ensureColumn("artworks", "card_shape", "TEXT DEFAULT 'landscape'");
  ensureColumn("artworks", "seed_likes", "INTEGER DEFAULT 0");

  const insertMajor = db.prepare(`
    INSERT OR IGNORE INTO majors (name, accent_color, description)
    VALUES (?, ?, ?)
  `);
  for (const major of majorSeed) insertMajor.run(...major);
}

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
  if (!columns.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const digest = createHash("sha256").update(`${salt}:${password}`).digest("hex");
  return `sha256:${salt}:${digest}`;
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  const [scheme, salt, digest] = stored.split(":");
  if (scheme !== "sha256" || !salt || !digest) return false;
  return hashPassword(password, salt) === stored;
}

function json(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...corsHeaders });
  res.end(JSON.stringify(payload));
}

function error(res, status, message) {
  json(res, status, { error: message });
}

function parseBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let received = 0;
    let tooLarge = false;
    req.on("data", (chunk) => {
      received += chunk.length;
      if (received > maxBodyBytes) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) {
        reject(new Error(`Payload too large. Upload smaller images or fewer images at once. Limit is ${Math.round(maxBodyBytes / 1_000_000)}MB.`));
        return;
      }
      const body = Buffer.concat(chunks).toString("utf8");
      if (!body) return resolveBody({});
      try {
        resolveBody(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    fullName: row.full_name,
    email: row.email,
    classYear: row.class_year ? String(row.class_year) : "",
    major: row.major || "",
    instagram: row.instagram_handle || "",
  };
}

function tokenFromRequest(req) {
  return req.headers.authorization?.replace(/^Bearer\s+/i, "") || "";
}

function userByToken(req) {
  const token = tokenFromRequest(req);
  if (!token) return null;
  return db.prepare(`
    SELECT u.*
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND datetime(s.expires_at) > datetime('now')
  `).get(token) || null;
}

function createSession(userId) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();
  db.prepare("INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)").run(userId, token, expiresAt);
  return token;
}

function getMajorId(name) {
  const cleanName = name || "Integrated Design";
  let row = db.prepare("SELECT id FROM majors WHERE name = ?").get(cleanName);
  if (row) return row.id;
  db.prepare("INSERT INTO majors (name, accent_color, description) VALUES (?, ?, ?)").run(cleanName, "#f2f0eb", "");
  row = db.prepare("SELECT id FROM majors WHERE name = ?").get(cleanName);
  return row.id;
}

function upsertSeedUser(user) {
  const email = user.email || `${slugify(user.fullName || "student")}@newschool.edu`;
  let row = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (row) return row.id;
  const result = db.prepare(`
    INSERT INTO users (email, password_hash, full_name, major, class_year, instagram_handle)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    email,
    hashPassword(user.password || randomBytes(12).toString("hex")),
    user.fullName || user.artistName || "Parsons Student",
    user.major || "",
    user.classYear ? Number(user.classYear) : null,
    user.instagram || "",
  );
  return Number(result.lastInsertRowid);
}

function slugify(value) {
  return String(value || "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "") || "student";
}

function bootstrap(data) {
  const count = db.prepare("SELECT COUNT(*) AS count FROM artworks").get().count;
  if (count > 0) return;

  const userIdMap = new Map();
  for (const user of data.users || []) {
    userIdMap.set(String(user.id), upsertSeedUser(user));
  }

  for (const artwork of data.artworks || []) {
    let artistId = userIdMap.get(String(artwork.userId));
    if (!artistId) {
      artistId = upsertSeedUser({
        fullName: artwork.artistName,
        email: artwork.email,
        major: artwork.major,
        classYear: artwork.classYear,
        instagram: artwork.instagram,
      });
      userIdMap.set(String(artwork.userId), artistId);
    }
    insertArtwork(artistId, artwork, Number(artwork.likes || 0));
  }
}

function insertArtwork(artistId, artwork, seedLikes = 0) {
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(artistId);
  const majorName = artwork.major || user?.major || "Integrated Design";
  const majorId = getMajorId(majorName);
  const price = artwork.price === null || artwork.price === undefined || artwork.price === "" ? null : Number(artwork.price);
  const result = db.prepare(`
    INSERT INTO artworks
      (title, description, main_visual_url, artist_id, major_id, class_year, price, card_shape, seed_likes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    artwork.title,
    artwork.description || "",
    artwork.mainVisual,
    artistId,
    majorId,
    Number(artwork.classYear || user?.class_year || new Date().getFullYear()),
    Number.isFinite(price) ? price : null,
    artwork.cardShape || "landscape",
    seedLikes,
  );
  const artworkId = Number(result.lastInsertRowid);

  const insertImage = db.prepare(`
    INSERT INTO artwork_images (artwork_id, image_url, caption, display_order)
    VALUES (?, ?, ?, ?)
  `);
  (artwork.subVisuals || []).forEach((item, index) => {
    if (item?.image) insertImage.run(artworkId, item.image, item.description || `Process image ${index + 1}`, index);
  });

  const insertTag = db.prepare("INSERT INTO artwork_tags (artwork_id, tag) VALUES (?, ?)");
  const tags = artwork.someTexts?.length ? artwork.someTexts : ["FIELD NOTES", "MATERIAL MEMORY", "OPEN PROCESS"];
  for (const tag of tags) insertTag.run(artworkId, tag);

  return artworkId;
}

function replaceArtworkChildren(artworkId, artwork) {
  db.prepare("DELETE FROM artwork_images WHERE artwork_id = ?").run(artworkId);
  db.prepare("DELETE FROM artwork_tags WHERE artwork_id = ?").run(artworkId);

  const insertImage = db.prepare(`
    INSERT INTO artwork_images (artwork_id, image_url, caption, display_order)
    VALUES (?, ?, ?, ?)
  `);
  (artwork.subVisuals || []).forEach((item, index) => {
    if (item?.image) insertImage.run(artworkId, item.image, item.description || `Process image ${index + 1}`, index);
  });

  const insertTag = db.prepare("INSERT INTO artwork_tags (artwork_id, tag) VALUES (?, ?)");
  const tags = artwork.someTexts?.length ? artwork.someTexts : ["FIELD NOTES", "MATERIAL MEMORY", "OPEN PROCESS"];
  for (const tag of tags) insertTag.run(artworkId, tag);
}

function updateArtwork(artistId, artworkId, artwork) {
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(artistId);
  const majorName = artwork.major || user?.major || "Integrated Design";
  const majorId = getMajorId(majorName);
  const price = artwork.price === null || artwork.price === undefined || artwork.price === "" ? null : Number(artwork.price);
  db.exec("BEGIN");
  try {
    db.prepare(`
      UPDATE artworks
      SET title = ?,
          description = ?,
          main_visual_url = ?,
          major_id = ?,
          class_year = ?,
          price = ?,
          card_shape = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND artist_id = ?
    `).run(
      artwork.title,
      artwork.description || "",
      artwork.mainVisual,
      majorId,
      Number(artwork.classYear || user?.class_year || new Date().getFullYear()),
      Number.isFinite(price) ? price : null,
      artwork.cardShape || "landscape",
      artworkId,
      artistId,
    );
    replaceArtworkChildren(artworkId, artwork);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function getState(currentUser = null) {
  const users = db.prepare("SELECT * FROM users ORDER BY id").all().map(publicUser);
  const rows = db.prepare(`
    SELECT
      a.*,
      u.full_name,
      u.email,
      u.instagram_handle,
      m.name AS major_name
    FROM artworks a
    JOIN users u ON u.id = a.artist_id
    JOIN majors m ON m.id = a.major_id
    ORDER BY a.created_at DESC, a.id DESC
  `).all();

  const imagesStmt = db.prepare(`
    SELECT image_url AS image, caption AS description
    FROM artwork_images
    WHERE artwork_id = ?
    ORDER BY display_order, id
  `);
  const tagsStmt = db.prepare("SELECT tag FROM artwork_tags WHERE artwork_id = ? ORDER BY id");
  const likesStmt = db.prepare("SELECT COUNT(*) AS count FROM likes WHERE artwork_id = ?");
  const commentsStmt = db.prepare(`
    SELECT u.full_name AS author, c.content AS text
    FROM comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.artwork_id = ?
    ORDER BY c.created_at, c.id
  `);

  const artworks = rows.map((row) => ({
    id: String(row.id),
    userId: String(row.artist_id),
    artistName: row.full_name,
    title: row.title,
    price: row.price === null || row.price === undefined ? null : Number(row.price),
    mainVisual: row.main_visual_url,
    cardShape: row.card_shape || "landscape",
    description: row.description || "",
    subVisuals: imagesStmt.all(row.id),
    someTexts: tagsStmt.all(row.id).map((tag) => tag.tag),
    classYear: String(row.class_year || ""),
    major: row.major_name,
    email: row.email,
    instagram: row.instagram_handle || "",
    likes: Number(row.seed_likes || 0) + Number(likesStmt.get(row.id).count || 0),
    comments: commentsStmt.all(row.id),
  }));

  const likedArtworks = currentUser
    ? db.prepare("SELECT artwork_id FROM likes WHERE user_id = ?").all(currentUser.id).map((row) => String(row.artwork_id))
    : [];

  return {
    users,
    artworks,
    currentUser: publicUser(currentUser),
    likedArtworks,
  };
}

async function handleApi(req, res, url) {
  try {
    const currentUser = userByToken(req);

    if (req.method === "GET" && url.pathname === "/api/state") {
      return json(res, 200, getState(currentUser));
    }

    if (req.method === "POST" && url.pathname === "/api/bootstrap") {
      bootstrap(await parseBody(req));
      return json(res, 200, getState(currentUser));
    }

    if (req.method === "POST" && url.pathname === "/api/signup") {
      const body = await parseBody(req);
      const fullName = String(body.fullName || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const major = String(body.major || "").trim();
      const classYear = body.classYear ? Number(body.classYear) : null;
      if (!fullName) return error(res, 400, "Full name is required.");
      if (!major) return error(res, 400, "Major is required.");
      if (!Number.isInteger(classYear)) return error(res, 400, "Class year is required.");
      if (!email.endsWith("@newschool.edu")) return error(res, 400, "Only @newschool.edu emails are allowed.");
      if (password.length < 1) return error(res, 400, "Password is required.");
      if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) return error(res, 409, "Email already registered.");

      const result = db.prepare(`
        INSERT INTO users (email, password_hash, full_name, major, class_year, instagram_handle)
        VALUES (?, ?, ?, ?, ?, '')
      `).run(email, hashPassword(password), fullName, major, classYear);
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(result.lastInsertRowid));
      const token = createSession(user.id);
      return json(res, 200, { token, ...getState(user) });
    }

    if (req.method === "POST" && url.pathname === "/api/login") {
      const body = await parseBody(req);
      const emailOrId = String(body.emailOrId || "").trim().toLowerCase();
      const password = String(body.password || "");
      const user = db.prepare(`
        SELECT * FROM users
        WHERE lower(email) = ? OR lower(full_name) = ?
        ORDER BY id
        LIMIT 1
      `).get(emailOrId, emailOrId);
      if (!user || !verifyPassword(password, user.password_hash)) return error(res, 401, "Incorrect credentials.");
      const token = createSession(user.id);
      return json(res, 200, { token, ...getState(user) });
    }

    if (req.method === "POST" && url.pathname === "/api/logout") {
      const token = tokenFromRequest(req);
      if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
      return json(res, 200, getState(null));
    }

    if (req.method === "PUT" && url.pathname === "/api/profile") {
      if (!currentUser) return error(res, 401, "Login required.");
      const body = await parseBody(req);
      db.prepare(`
        UPDATE users
        SET class_year = ?, major = ?, instagram_handle = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(
        body.classYear ? Number(body.classYear) : null,
        body.major || "",
        body.instagram || "",
        currentUser.id,
      );
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(currentUser.id);
      return json(res, 200, getState(user));
    }

    if (req.method === "POST" && url.pathname === "/api/artworks") {
      if (!currentUser) return error(res, 401, "Login required.");
      const body = await parseBody(req);
      const artwork = body.artwork || {};
      if (!artwork.title || !artwork.mainVisual || !artwork.description) return error(res, 400, "Missing artwork fields.");
      insertArtwork(currentUser.id, artwork, 0);
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(currentUser.id);
      return json(res, 200, getState(user));
    }

    const artworkMatch = url.pathname.match(/^\/api\/artworks\/(\d+)$/);
    if ((req.method === "PUT" || req.method === "DELETE") && artworkMatch) {
      if (!currentUser) return error(res, 401, "Login required.");
      const artworkId = Number(artworkMatch[1]);
      const existing = db.prepare("SELECT id, artist_id FROM artworks WHERE id = ?").get(artworkId);
      if (!existing) return error(res, 404, "Artwork not found.");
      if (Number(existing.artist_id) !== Number(currentUser.id)) return error(res, 403, "You can only edit your own work.");

      if (req.method === "DELETE") {
        db.prepare("DELETE FROM artworks WHERE id = ?").run(artworkId);
        const user = db.prepare("SELECT * FROM users WHERE id = ?").get(currentUser.id);
        return json(res, 200, getState(user));
      }

      const body = await parseBody(req);
      const artwork = body.artwork || {};
      if (!artwork.title || !artwork.mainVisual || !artwork.description) return error(res, 400, "Missing artwork fields.");
      updateArtwork(currentUser.id, artworkId, artwork);
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(currentUser.id);
      return json(res, 200, getState(user));
    }

    const likeMatch = url.pathname.match(/^\/api\/artworks\/(\d+)\/like$/);
    if (req.method === "POST" && likeMatch) {
      if (!currentUser) return error(res, 401, "Login required.");
      const artworkId = Number(likeMatch[1]);
      const existing = db.prepare("SELECT id FROM likes WHERE user_id = ? AND artwork_id = ?").get(currentUser.id, artworkId);
      if (existing) db.prepare("DELETE FROM likes WHERE id = ?").run(existing.id);
      else db.prepare("INSERT INTO likes (user_id, artwork_id) VALUES (?, ?)").run(currentUser.id, artworkId);
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(currentUser.id);
      return json(res, 200, getState(user));
    }

    const commentMatch = url.pathname.match(/^\/api\/artworks\/(\d+)\/comments$/);
    if (req.method === "POST" && commentMatch) {
      if (!currentUser) return error(res, 401, "Login required.");
      const body = await parseBody(req);
      const text = String(body.text || "").trim();
      if (!text) return error(res, 400, "Comment text is required.");
      db.prepare("INSERT INTO comments (user_id, artwork_id, content) VALUES (?, ?, ?)").run(currentUser.id, Number(commentMatch[1]), text);
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(currentUser.id);
      return json(res, 200, getState(user));
    }

    return error(res, 404, "API route not found.");
  } catch (err) {
    if (/Payload too large/i.test(err.message || "")) {
      return error(res, 413, err.message);
    }
    return error(res, 500, err.message || "Server error.");
  }
}

function serveStatic(req, res, url) {
  const requestPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = normalize(join(rootDir, requestPath));
  if (!filePath.startsWith(resolve(rootDir))) return error(res, 403, "Forbidden.");
  if (!existsSync(filePath)) return error(res, 404, "Not found.");
  res.writeHead(200, { "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream", ...corsHeaders });
  res.end(readFileSync(filePath));
}

initDb();

createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (url.pathname.startsWith("/api/")) return handleApi(req, res, url);
  return serveStatic(req, res, url);
}).listen(port, "127.0.0.1", () => {
  console.log(`FOLIO running at http://127.0.0.1:${port}/`);
  console.log(`SQLite database: ${dbPath}`);
});
