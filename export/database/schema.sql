-- CampusFind - Smart Campus Lost & Found System
-- MySQL 8+ Relational Database Schema
-- Starts completely empty (no pre-seeded item reports).

CREATE DATABASE IF NOT EXISTS campusfind
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE campusfind;

-- 1. Students & Admins Table
CREATE TABLE IF NOT EXISTS students (
  id VARCHAR(64) PRIMARY KEY,
  student_id VARCHAR(32) NOT NULL UNIQUE,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  department VARCHAR(80) NOT NULL DEFAULT 'General Studies',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Lost & Found Items Table
CREATE TABLE IF NOT EXISTS items (
  id VARCHAR(64) PRIMARY KEY,
  reporter_id VARCHAR(64) NOT NULL,
  type ENUM('lost', 'found') NOT NULL,
  title VARCHAR(120) NOT NULL,
  category ENUM('ID Card', 'Books', 'Electronics', 'Wallet', 'Bags', 'Keys', 'Other') NOT NULL,
  description TEXT NOT NULL,
  location VARCHAR(100) NOT NULL,
  event_date DATE NOT NULL,
  image_path VARCHAR(255) DEFAULT '',
  status ENUM('Lost', 'Found', 'Possible Match', 'Returned') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_items_reporter FOREIGN KEY (reporter_id)
    REFERENCES students(id) ON DELETE CASCADE,
  INDEX idx_items_category (category),
  INDEX idx_items_location (location),
  INDEX idx_items_status (status),
  INDEX idx_items_type_date (type, event_date)
);

-- 3. Two-Way Chatbox Messages Table
CREATE TABLE IF NOT EXISTS messages (
  id VARCHAR(64) PRIMARY KEY,
  item_id VARCHAR(64) NOT NULL,
  sender_id VARCHAR(64) NOT NULL,
  recipient_id VARCHAR(64) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_messages_item FOREIGN KEY (item_id)
    REFERENCES items(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id)
    REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_recipient FOREIGN KEY (recipient_id)
    REFERENCES students(id) ON DELETE CASCADE,
  INDEX idx_messages_thread (item_id, sender_id, recipient_id),
  INDEX idx_messages_recipient_read (recipient_id, is_read)
);

-- 4. Ownership Verification Claims Table
CREATE TABLE IF NOT EXISTS claims (
  id VARCHAR(64) PRIMARY KEY,
  item_id VARCHAR(64) NOT NULL,
  claimant_id VARCHAR(64) NOT NULL,
  verification_details TEXT NOT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  admin_note VARCHAR(400) DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_claims_item FOREIGN KEY (item_id)
    REFERENCES items(id) ON DELETE CASCADE,
  CONSTRAINT fk_claims_claimant FOREIGN KEY (claimant_id)
    REFERENCES students(id) ON DELETE CASCADE,
  INDEX idx_claims_item_status (item_id, status)
);

-- 5. Server-Side Sessions Table
CREATE TABLE IF NOT EXISTS sessions (
  token VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  role ENUM('student', 'admin') NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id)
    REFERENCES students(id) ON DELETE CASCADE
);
