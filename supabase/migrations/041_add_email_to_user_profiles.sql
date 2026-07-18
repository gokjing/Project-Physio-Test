-- 041_add_email_to_user_profiles.sql
-- Add email column to user_profiles table and populate for existing users

-- 1. Add email column if not exists
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS email VARCHAR(255);

-- 2. Populate email for existing users from auth.users
UPDATE user_profiles up
SET email = u.email
FROM auth.users u
WHERE up.id = u.id AND (up.email IS NULL OR up.email = '');
