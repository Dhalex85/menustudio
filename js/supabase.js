/* ============================================================
   MenuStudio — js/supabase.js  v2
   Cliente Supabase + todas las operaciones de datos
   ============================================================ */

const SUPABASE_URL = 'https://TU-PROYECTO.supabase.co';
const SUPABASE_KEY = 'eyJ...TU-ANON-KEY...';

/* ── Inicializar cliente ─────────────────────────────────── */
let supabase = null;
try {
  if (typeof window !== 'undefined' && window.supabase?.createClient) {
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      }
    });
  }
} catch (e) {
  console.warn('[MenuStudio] Supabase no pudo inicializarse:', e.message);
}

/* ── Verificar configuración ─────────────────────────────── */
function isSupabaseConfigured() {
  return supabase &&
    !SUPABASE_URL.includes('TU-PROYECTO') &&
    !SUPABASE_KEY.includes('TU-ANON-KEY');
}

/* ══════════════════════════════════════════════════════════
   AUTH
   ══════════════════════════════════════════════════════════ */

async function authSignUp(email, password, fullName) {
  if (!isSupabaseConfigured()) return demoOk({ user: { id: 'demo', email } });
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } }
  });
  return { data, error };
}

async function authSignIn(email, password) {
  if (!isSupabaseConfigured()) return demoOk({ user: { id: 'demo', email } });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { data, error };
}

async function authSignInGoogle() {
  if (!isSupabaseConfigured()) return demoOk({});
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + '/dashboard.html' }
  });
  return { data, error };
}

async function authSignOut() {
  if (!isSupabaseConfigured()) return;
  await supabase.auth.signOut();
}

async function authResetPassword(email) {
  if (!isSupabaseConfigured()) return demoOk({});
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + '/auth.html?mode=reset'
  });
  return { data, error };
}

async function authUpdatePassword(newPassword) {
  if (!isSupabaseConfigured()) return demoOk({});
  const { data, error } = await supabase.auth.updateUser({ password: newPassword });
  return { data, error };
}

async function getUser() {
  if (!isSupabaseConfigured()) return null;
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

/* ══════════════════════════════════════════════════════════
   PERFIL
   ══════════════════════════════════════════════════════════ */

async function getProfile(userId) {
  if (!isSupabaseConfigured()) return demoPlan();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) return null;
  return data;
}

async function getUserPlan() {
  const user = await getUser();
  if (!user) return 'free';
  const profile = await getProfile(user.id);
  return profile?.plan || 'free';
}

/* ══════════════════════════════════════════════════════════
   RESTAURANTE
   ══════════════════════════════════════════════════════════ */

async function loadRestaurantBySlug(slug) {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase
    .from('restaurants')
    .select(`
      *,
      menu_categories (
        id, name, position,
        menu_items ( id, name, description, price, is_featured, position )
      )
    `)
    .eq('slug', slug)
    .eq('is_published', true)
    .single();

  if (error || !data) return null;

  // Ordenar categorías e ítems por position
  data.menu_categories.sort((a, b) => a.position - b.position);
  data.menu_categories.forEach(cat => {
    cat.menu_items.sort((a, b) => a.position - b.position);
  });
  return data;
}

async function loadMyRestaurant() {
  const user = await getUser();
  if (!user) return null;
  if (!isSupabaseConfigured()) return null;

  const { data, error } = await supabase
    .from('restaurants')
    .select(`
      *,
      menu_categories (
        id, name, position,
        menu_items ( id, name, description, price, is_featured, position )
      )
    `)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !data) return null;
  data.menu_categories = (data.menu_categories || []).sort((a, b) => a.position - b.position);
  data.menu_categories.forEach(cat => {
    cat.menu_items = (cat.menu_items || []).sort((a, b) => a.position - b.position);
  });
  return data;
}

/* ── Guardar menú completo (upsert atómico) ──────────────── */
async function saveFullMenu(menuData) {
  const user = await getUser();
  if (!user) return { error: 'No has iniciado sesión' };
  if (!isSupabaseConfigured()) return { success: true, demo: true };

  /* 1. Upsert del restaurante */
  const { data: restaurant, error: restError } = await supabase
    .from('restaurants')
    .upsert({
      user_id:      user.id,
      name:         menuData.name,
      slug:         menuData.slug,
      tagline:      menuData.tagline    || '',
      accent_color: menuData.accent     || '#C9A84C',
      theme:        menuData.theme      || 'dark',
      wa_number:    menuData.wa         || '',
      facebook:     menuData.fb         || '',
      instagram:    menuData.ig         || '',
      address:      menuData.addr       || '',
      hours:        menuData.hours      || '',
      logo_url:     menuData.logo_url   || null,
      is_published: menuData.published  !== undefined ? menuData.published : true,
      updated_at:   new Date().toISOString()
    }, { onConflict: 'user_id' })
    .select()
    .single();

  if (restError) return { error: restError.message };

  const restaurantId = restaurant.id;

  /* 2. Eliminar categorías viejas (cascade borrará items) */
  await supabase.from('menu_categories').delete().eq('restaurant_id', restaurantId);

  /* 3. Insertar categorías e ítems */
  const cats = menuData.categories || [];
  for (let i = 0; i < cats.length; i++) {
    const cat = cats[i];
    if (!cat.name?.trim()) continue;

    const { data: newCat, error: catErr } = await supabase
      .from('menu_categories')
      .insert({ restaurant_id: restaurantId, name: cat.name.trim(), position: i })
      .select()
      .single();

    if (catErr || !newCat) continue;

    const items = (cat.items || []).filter(it => it.name?.trim());
    if (items.length) {
      await supabase.from('menu_items').insert(
        items.map((item, j) => ({
          category_id:  newCat.id,
          name:         item.name.trim(),
          description:  item.desc?.trim() || '',
          price:        parseFloat(item.price) || 0,
          is_featured:  item.popular || false,
          position:     j
        }))
      );
    }
  }

  return { success: true, restaurantId };
}

/* ── Toggle publicación ──────────────────────────────────── */
async function setPublished(restaurantId, published) {
  if (!isSupabaseConfigured()) return { success: true };
  const { error } = await supabase
    .from('restaurants')
    .update({ is_published: published, updated_at: new Date().toISOString() })
    .eq('id', restaurantId);
  return error ? { error: error.message } : { success: true };
}

/* ══════════════════════════════════════════════════════════
   LOGO UPLOAD (Supabase Storage)
   ══════════════════════════════════════════════════════════ */

/**
 * Sube un logo a Supabase Storage.
 * Bucket: 'logos' (debe existir con política pública de lectura).
 * Devuelve la URL pública del archivo.
 */
async function uploadLogo(file, userId) {
  if (!isSupabaseConfigured()) {
    // En modo demo, devuelve un ObjectURL local temporal
    return { url: URL.createObjectURL(file), demo: true };
  }

  const ext  = file.name.split('.').pop().toLowerCase();
  const path = `${userId}/logo.${ext}`;

  // Eliminar archivo anterior si existe
  await supabase.storage.from('logos').remove([path]);

  const { error } = await supabase.storage
    .from('logos')
    .upload(path, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: file.type
    });

  if (error) return { error: error.message };

  const { data } = supabase.storage.from('logos').getPublicUrl(path);
  return { url: data.publicUrl + '?t=' + Date.now() };
}

/* ══════════════════════════════════════════════════════════
   ANALYTICS
   ══════════════════════════════════════════════════════════ */

async function trackPageview(restaurantId) {
  if (!isSupabaseConfigured() || !restaurantId) return;
  // Fire-and-forget, no awaited para no bloquear
  supabase.from('analytics_events').insert({
    restaurant_id: restaurantId,
    event_type:    'pageview'
  }).then(() => {});
}

async function getVisitsThisMonth(restaurantId) {
  if (!isSupabaseConfigured()) return 0;
  const start = new Date();
  start.setDate(1); start.setHours(0, 0, 0, 0);

  const { count } = await supabase
    .from('analytics_events')
    .select('*', { count: 'exact', head: true })
    .eq('restaurant_id', restaurantId)
    .eq('event_type', 'pageview')
    .gte('created_at', start.toISOString());

  return count || 0;
}

/**
 * Devuelve visitas agrupadas por día para los últimos N días.
 * Útil para sparkline.
 */
async function getVisitsByDay(restaurantId, days = 14) {
  if (!isSupabaseConfigured()) return Array.from({ length: days }, () => Math.floor(Math.random() * 15));

  const start = new Date(Date.now() - days * 86400000).toISOString();
  const { data } = await supabase
    .from('analytics_events')
    .select('created_at')
    .eq('restaurant_id', restaurantId)
    .eq('event_type', 'pageview')
    .gte('created_at', start)
    .order('created_at');

  // Agrupar por día
  const buckets = Array(days).fill(0);
  const now = Date.now();
  (data || []).forEach(row => {
    const diff = Math.floor((now - new Date(row.created_at).getTime()) / 86400000);
    const idx = days - 1 - Math.min(diff, days - 1);
    buckets[idx]++;
  });
  return buckets;
}

/* ══════════════════════════════════════════════════════════
   ADMIN
   ══════════════════════════════════════════════════════════ */

async function getAdminStats() {
  if (!isSupabaseConfigured()) {
    return { clients: 0, menus: 0, visits: 0, mrr: 0 };
  }

  const [
    { count: clients },
    { count: menus },
    { count: visits }
  ] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('restaurants').select('*', { count: 'exact', head: true }).eq('is_published', true),
    supabase.from('analytics_events').select('*', { count: 'exact', head: true }).eq('event_type', 'pageview')
  ]);

  // MRR: suma de planes
  const { data: plans } = await supabase.from('profiles').select('plan');
  const mrr = (plans || []).reduce((acc, p) => {
    if (p.plan === 'pro') acc += 99;
    return acc;
  }, 0);

  return { clients: clients || 0, menus: menus || 0, visits: visits || 0, mrr };
}

async function getAllClients() {
  if (!isSupabaseConfigured()) return [];
  const { data } = await supabase
    .from('restaurants')
    .select('id, name, slug, is_published, created_at, profiles(plan, full_name)')
    .order('created_at', { ascending: false });
  return data || [];
}

async function setClientPlan(userId, plan) {
  if (!isSupabaseConfigured()) return { success: true };
  const { error } = await supabase.from('profiles').update({ plan }).eq('id', userId);
  return error ? { error: error.message } : { success: true };
}

/* ══════════════════════════════════════════════════════════
   HELPERS INTERNOS
   ══════════════════════════════════════════════════════════ */

function demoOk(data) {
  return { data, error: null };
}
function demoPlan() {
  return { id: 'demo', full_name: 'Usuario demo', plan: 'free' };
}