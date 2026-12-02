-- Pin search_path for game-platform trigger functions.
-- Function logic is unchanged; built-in now() is schema-qualified.
CREATE OR REPLACE FUNCTION public.enforce_game_marketplace_seller_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  is_service_role boolean;
  content_changed boolean;
BEGIN
  is_service_role := (
    coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), auth.role(), '') = 'service_role'
    OR current_user IN ('service_role', 'postgres', 'supabase_admin')
  );
  IF NOT is_service_role THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status <> 'pending' THEN RAISE EXCEPTION 'Only administrators can set non-pending listing status'; END IF;
      IF NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR coalesce(NEW.rejection_reason, '') <> '' THEN
        RAISE EXCEPTION 'Only administrators can modify moderation fields';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.seller_user_id IS DISTINCT FROM OLD.seller_user_id THEN RAISE EXCEPTION 'seller_user_id cannot be changed'; END IF;
    IF NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
      RAISE EXCEPTION 'Only administrators can modify moderation fields';
    END IF;
    IF NEW.status = 'active' AND OLD.status IS DISTINCT FROM 'active' THEN RAISE EXCEPTION 'Only administrators can approve listings'; END IF;
    IF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN RAISE EXCEPTION 'Only administrators can reject listings'; END IF;
    IF NEW.status = 'sold' AND OLD.status IS DISTINCT FROM 'active' THEN RAISE EXCEPTION 'Only active listings can be marked sold'; END IF;
    content_changed := (
      NEW.title IS DISTINCT FROM OLD.title OR NEW.description IS DISTINCT FROM OLD.description OR
      NEW.price_mnt IS DISTINCT FROM OLD.price_mnt OR NEW.game_id IS DISTINCT FROM OLD.game_id OR
      NEW.account_level IS DISTINCT FROM OLD.account_level OR NEW.server_region IS DISTINCT FROM OLD.server_region OR
      NEW.contact_note IS DISTINCT FROM OLD.contact_note OR NEW.images IS DISTINCT FROM OLD.images
    );
    IF NEW.status = 'sold' AND content_changed THEN RAISE EXCEPTION 'Listing content cannot change while marking it sold'; END IF;
    IF OLD.status = 'sold' AND (content_changed OR NEW.status IS DISTINCT FROM OLD.status) THEN RAISE EXCEPTION 'Sold listings are immutable'; END IF;
    IF content_changed AND NEW.status NOT IN ('removed', 'sold') THEN
      NEW.status = 'pending'; NEW.reviewed_at = NULL; NEW.reviewed_by = NULL; NEW.rejection_reason = '';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_loreverse_game_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$function$;
