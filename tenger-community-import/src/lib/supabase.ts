import { createClient } from '@supabase/supabase-js';

// Frontend uses ONLY the public Supabase URL and Publishable key.
// Never place secret keys or service_role keys in client code.
export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://nfacspfctvunwbxtvvyi.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_hZOakxcNBY47UDgsJ0E6Aw_wJgAdLw1';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
