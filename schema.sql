PRAGMA foreign_keys = ON;


CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email VARCHAR(255) UNIQUE NOT NULL CHECK (email LIKE '%@newschool.edu'),
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  major VARCHAR(255),
  class_year INTEGER,
  bio TEXT,
  avatar_url VARCHAR(500),
  instagram_handle VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE majors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(255) UNIQUE NOT NULL,
  accent_color VARCHAR(7) NOT NULL DEFAULT '#f2f0eb',
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE artworks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  main_visual_url VARCHAR(500) NOT NULL,
  artist_id INTEGER NOT NULL,
  major_id INTEGER NOT NULL,
  class_year INTEGER NOT NULL,
  price DECIMAL(10, 2),             
  card_shape VARCHAR(40) DEFAULT 'landscape',
  seed_likes INTEGER DEFAULT 0,
  is_available BOOLEAN DEFAULT TRUE,
  view_count INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (artist_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (major_id) REFERENCES majors(id) ON DELETE RESTRICT
);


CREATE TABLE artwork_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artwork_id INTEGER NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  caption TEXT,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE
);


CREATE TABLE artwork_tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artwork_id INTEGER NOT NULL,
  tag VARCHAR(100) NOT NULL,     
  FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE
);


CREATE TABLE likes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  artwork_id INTEGER NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE,
  UNIQUE(user_id, artwork_id)
);


CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  artwork_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE
);


CREATE TABLE purchase_inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artwork_id INTEGER NOT NULL,
  buyer_id INTEGER NOT NULL,
  seller_id INTEGER NOT NULL,
  message TEXT,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed')),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (artwork_id) REFERENCES artworks(id) ON DELETE CASCADE,
  FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
);


CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token VARCHAR(255) UNIQUE NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);


CREATE INDEX idx_users_full_name    ON users(full_name);
CREATE INDEX idx_artworks_artist    ON artworks(artist_id);
CREATE INDEX idx_artworks_major     ON artworks(major_id);
CREATE INDEX idx_artworks_year      ON artworks(class_year);
CREATE INDEX idx_artworks_price     ON artworks(price);
CREATE INDEX idx_artwork_tags       ON artwork_tags(artwork_id);
CREATE INDEX idx_likes_artwork      ON likes(artwork_id);
CREATE INDEX idx_likes_user         ON likes(user_id);
CREATE INDEX idx_comments_artwork   ON comments(artwork_id);
CREATE INDEX idx_inquiries_artwork  ON purchase_inquiries(artwork_id);
CREATE INDEX idx_inquiries_buyer    ON purchase_inquiries(buyer_id);
CREATE INDEX idx_inquiries_seller   ON purchase_inquiries(seller_id);
CREATE INDEX idx_sessions_token     ON sessions(token);
CREATE INDEX idx_sessions_user      ON sessions(user_id);


INSERT INTO majors (name, accent_color, description) VALUES
('Architectural Design',                        '#c8a96e', 'Exploring spatial design and built environments'),
('Communication Design',                        '#ff6a2a', 'Visual communication and graphic design'),
('Design and Technology',                       '#5ef2ff', 'Digital design and emerging technologies'),
('Design History & Practice',                   '#d9cf8a', 'History and theory of design'),
('Fashion Design',                              '#ff56d6', 'Apparel and textile design'),
('Fine Arts',                                   '#9cff57', 'Traditional and contemporary fine arts'),
('Illustration',                                '#fff000', 'Visual storytelling and illustration'),
('Integrated Design',                           '#76d9ff', 'Cross-disciplinary design practice'),
('Interior Design',                             '#ff8b45', 'Interior spaces and environmental design'),
('Management, Leadership, and Entrepreneurship','#f7f4ec', 'Design business and innovation'),
('Photography',                                 '#f7f4ec', 'Photographic arts and visual documentation'),
('Product Design',                              '#b9ff6b', 'Industrial and product design'),
('Strategic Design & Management',               '#b678ff', 'Design strategy and leadership'),
('Associate''s Degrees in Design and Fashion',  '#ffb24a', 'Foundation design and fashion programs');

INSERT INTO users (email, password_hash, full_name, major, class_year, bio, instagram_handle) VALUES
('achen@newschool.edu', '$2b$12$demo_hash_placeholder', 'Alex Chen',
 'Photography', 2025,
 'A Parsons student exploring architecture, photography, and spatial image systems.',
 '@alexchen.photo');


INSERT INTO artworks (title, description, main_visual_url, artist_id, major_id, class_year, price) VALUES
('Urban Fragments',
 'An exploration of urban architecture through abstract photography. The work turns overlooked city infrastructure into a set of graphic signals, shadows, and spatial echoes.',
 'https://images.unsplash.com/photo-1541961017774-22349e4a1262?w=600&h=400&fit=crop',
 1, 11, 2025, 250.00),

('Digital Dreams',
 'A digital art series exploring the intersection of technology and human emotion.',
 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&h=400&fit=crop',
 1, 3, 2024, 180.00),

('Textile Memories',
 'Handwoven textiles inspired by family heritage and cultural traditions.',
 'https://images.unsplash.com/photo-1558171813-4c088753af8f?w=600&h=400&fit=crop',
 1, 5, 2025, 450.00);

INSERT INTO artwork_tags (artwork_id, tag) VALUES
(1, 'FORM'), (1, 'STRUCTURE'), (1, 'LIGHT'), (1, 'SHADOW'),
(2, 'DIGITAL'), (2, 'EMOTION'), (2, 'FUTURE'),
(3, 'HERITAGE'), (3, 'TEXTURE'), (3, 'MEMORY'), (3, 'CRAFT');
