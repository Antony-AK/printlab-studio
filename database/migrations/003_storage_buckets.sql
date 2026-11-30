-- Digital Heroes Web-to-Print Platform
-- Migration 003: Supabase Storage Buckets & Access Policies

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('artwork-uploads', 'artwork-uploads', FALSE),
  ('design-previews', 'design-previews', FALSE),
  ('proofs', 'proofs', FALSE),
  ('production-files', 'production-files', FALSE),
  ('csv-jobs', 'csv-jobs', FALSE)
ON CONFLICT (id) DO NOTHING;

-- Customers can upload & read their own artwork under <user_id>/...
CREATE POLICY "Users manage own artwork uploads"
ON storage.objects FOR ALL
USING (
  bucket_id = 'artwork-uploads'
  AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin())
)
WITH CHECK (
  bucket_id = 'artwork-uploads'
  AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin())
);

-- Production files bucket: Admin only
CREATE POLICY "Admin only production storage"
ON storage.objects FOR ALL
USING (bucket_id = 'production-files' AND public.is_admin())
WITH CHECK (bucket_id = 'production-files' AND public.is_admin());
