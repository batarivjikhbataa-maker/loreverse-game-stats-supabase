-- Community post attachments: public read, authenticated owner upload.
CREATE TABLE IF NOT EXISTS public.community_post_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image','video')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_post_media_post_id_idx ON public.community_post_media(post_id);
ALTER TABLE public.community_post_media ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='community_post_media' AND policyname='Community media is publicly readable') THEN
    CREATE POLICY "Community media is publicly readable" ON public.community_post_media FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='community_post_media' AND policyname='Authors can attach media to own posts') THEN
    CREATE POLICY "Authors can attach media to own posts" ON public.community_post_media FOR INSERT TO authenticated
    WITH CHECK (EXISTS (SELECT 1 FROM public.community_posts p WHERE p.id=post_id AND p.author_id=auth.uid()));
  END IF;
END $$;
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('community-media','community-media',true,41943040,ARRAY['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
ON CONFLICT (id) DO UPDATE SET public=true,file_size_limit=41943040,allowed_mime_types=EXCLUDED.allowed_mime_types;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Community media public read') THEN
    CREATE POLICY "Community media public read" ON storage.objects FOR SELECT USING (bucket_id='community-media');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Users upload own community media') THEN
    CREATE POLICY "Users upload own community media" ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id='community-media' AND (storage.foldername(name))[1]=auth.uid()::text);
  END IF;
END $$;
