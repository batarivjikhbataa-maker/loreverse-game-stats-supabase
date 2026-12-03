-- Owner-only assignment of room admin and moderator roles.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'community_room_members_role_check'
      AND conrelid = 'public.community_room_members'::regclass
  ) THEN
    ALTER TABLE public.community_room_members
      ADD CONSTRAINT community_room_members_role_check
      CHECK (role IN ('owner','admin','moderator','member')) NOT VALID;
  END IF;
END $$;

ALTER TABLE public.community_room_members
  VALIDATE CONSTRAINT community_room_members_role_check;

CREATE OR REPLACE FUNCTION public.set_community_room_member_role(
  p_room_id uuid, p_target_user_id uuid, p_role text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_owner_id uuid; v_admin_count integer; v_moderator_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Нэвтрэх шаардлагатай.'; END IF;
  IF p_role NOT IN ('member','admin','moderator') THEN RAISE EXCEPTION 'Эрхийн төрөл буруу байна.'; END IF;
  SELECT r.created_by INTO v_owner_id FROM public.community_rooms AS r WHERE r.id=p_room_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Өрөө олдсонгүй.'; END IF;
  IF v_owner_id <> auth.uid() THEN RAISE EXCEPTION 'Зөвхөн өрөөний эзэмшигч эрх өөрчилнө.'; END IF;
  IF p_target_user_id = v_owner_id THEN RAISE EXCEPTION 'Эзэмшигчийн эрхийг өөрчлөх боломжгүй.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.community_room_members AS m WHERE m.room_id=p_room_id AND m.user_id=p_target_user_id) THEN
    RAISE EXCEPTION 'Тухайн хэрэглэгч өрөөний гишүүн биш байна.';
  END IF;
  IF p_role='admin' THEN
    SELECT count(*) INTO v_admin_count FROM public.community_room_members AS m
     WHERE m.room_id=p_room_id AND m.role='admin' AND m.user_id<>p_target_user_id;
    IF v_admin_count>=3 THEN RAISE EXCEPTION 'Нэг өрөөнд дээд тал нь 3 админ байна.'; END IF;
  ELSIF p_role='moderator' THEN
    SELECT count(*) INTO v_moderator_count FROM public.community_room_members AS m
     WHERE m.room_id=p_room_id AND m.role='moderator' AND m.user_id<>p_target_user_id;
    IF v_moderator_count>=5 THEN RAISE EXCEPTION 'Нэг өрөөнд дээд тал нь 5 модератор байна.'; END IF;
  END IF;
  UPDATE public.community_room_members SET role=p_role WHERE room_id=p_room_id AND user_id=p_target_user_id;
  RETURN jsonb_build_object('roomId',p_room_id,'userId',p_target_user_id,'role',p_role);
END;
$$;
REVOKE ALL ON FUNCTION public.set_community_room_member_role(uuid,uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_community_room_member_role(uuid,uuid,text) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_community_room_member_role(uuid,uuid,text) TO authenticated;
