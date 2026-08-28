CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT, plan TEXT DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE restaurants (
  id SERIAL PRIMARY KEY, user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, tagline TEXT,
  template TEXT DEFAULT 'classic', accent_color TEXT DEFAULT '#4F46E5',
  logo_url TEXT, wa_number TEXT, facebook TEXT, instagram TEXT,
  address TEXT, hours TEXT, is_published BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id)
);
CREATE TABLE menu_categories (
  id SERIAL PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL, position INTEGER DEFAULT 0
);
CREATE TABLE menu_items (
  id SERIAL PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL, description TEXT, price NUMERIC DEFAULT 0,
  is_featured BOOLEAN DEFAULT false, position INTEGER DEFAULT 0
);
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_profile" ON profiles FOR ALL USING (auth.uid()=id);
ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_read" ON restaurants FOR SELECT USING (is_published);
CREATE POLICY "owner_all" ON restaurants FOR ALL USING (auth.uid()=user_id);
CREATE OR REPLACE FUNCTION handle_new_user() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles(id,full_name) VALUES(new.id,new.raw_user_meta_data->>'full_name');
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();