-- Digital Heroes Web-to-Print Platform
-- Migration 002: Row Level Security (RLS) Policies & Auth Profile Trigger

-- Helper: check if current authenticated user is an admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND status = 'active'
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Auto-create profile when a new user registers in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enable RLS on all 21 tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE discount_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE design_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE designs ENABLE ROW LEVEL SECURITY;
ALTER TABLE design_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE csv_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE csv_job_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read-only catalog tables
CREATE POLICY "Public read categories" ON product_categories FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admin manage categories" ON product_categories FOR ALL USING (public.is_admin());

CREATE POLICY "Public read products" ON products FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admin manage products" ON products FOR ALL USING (public.is_admin());

CREATE POLICY "Public read product options" ON product_options FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admin manage product options" ON product_options FOR ALL USING (public.is_admin());

CREATE POLICY "Public read pricing rules" ON pricing_rules FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admin manage pricing rules" ON pricing_rules FOR ALL USING (public.is_admin());

CREATE POLICY "Public read discount tiers" ON discount_tiers FOR SELECT USING (TRUE);
CREATE POLICY "Admin manage discount tiers" ON discount_tiers FOR ALL USING (public.is_admin());

CREATE POLICY "Public read templates" ON design_templates FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admin manage templates" ON design_templates FOR ALL USING (public.is_admin());

-- Profiles: users read/update own profile; admins manage all
CREATE POLICY "Users read own profile" ON profiles FOR SELECT USING (id = auth.uid() OR public.is_admin());
CREATE POLICY "Users update own profile" ON profiles FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "Admin manage profiles" ON profiles FOR ALL USING (public.is_admin());

-- Designs & Design Versions: customer owns their designs
CREATE POLICY "Customer manage own designs" ON designs FOR ALL USING (customer_id = auth.uid() OR public.is_admin());
CREATE POLICY "Customer manage own design versions" ON design_versions FOR ALL USING (
  EXISTS (SELECT 1 FROM designs d WHERE d.id = design_versions.design_id AND (d.customer_id = auth.uid() OR public.is_admin()))
);

-- Orders & Order Items & Status History
CREATE POLICY "Customer read own orders" ON orders FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());
CREATE POLICY "Customer create own orders" ON orders FOR INSERT WITH CHECK (customer_id = auth.uid() OR public.is_admin());
CREATE POLICY "Admin manage orders" ON orders FOR ALL USING (public.is_admin());

CREATE POLICY "Customer read own order items" ON order_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = order_items.order_id AND (o.customer_id = auth.uid() OR public.is_admin()))
);
CREATE POLICY "Admin manage order items" ON order_items FOR ALL USING (public.is_admin());

CREATE POLICY "Customer read own status history" ON order_status_history FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = order_status_history.order_id AND (o.customer_id = auth.uid() OR public.is_admin()))
);
CREATE POLICY "Admin manage status history" ON order_status_history FOR ALL USING (public.is_admin());

-- Payments
CREATE POLICY "Customer read own payments" ON payments FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = payments.order_id AND (o.customer_id = auth.uid() OR public.is_admin()))
);
CREATE POLICY "Admin manage payments" ON payments FOR ALL USING (public.is_admin());

-- Proofs & Proof Approvals
CREATE POLICY "Customer read own proofs" ON proofs FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = proofs.order_id AND (o.customer_id = auth.uid() OR public.is_admin()))
);
CREATE POLICY "Admin manage proofs" ON proofs FOR ALL USING (public.is_admin());

CREATE POLICY "Customer read own proof approvals" ON proof_approvals FOR SELECT USING (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = proof_approvals.order_id AND (o.customer_id = auth.uid() OR public.is_admin()))
);
CREATE POLICY "Customer insert own proof approvals" ON proof_approvals FOR INSERT WITH CHECK (
  actor_id = auth.uid() AND
  EXISTS (SELECT 1 FROM orders o WHERE o.id = proof_approvals.order_id AND o.customer_id = auth.uid())
);
CREATE POLICY "Admin manage proof approvals" ON proof_approvals FOR ALL USING (public.is_admin());

-- Production files: ADMIN ONLY (Customers must never access internal production files)
CREATE POLICY "Admin only production files" ON production_files FOR ALL USING (public.is_admin());

-- CSV Jobs & Rows
CREATE POLICY "Customer manage own csv jobs" ON csv_jobs FOR ALL USING (customer_id = auth.uid() OR public.is_admin());
CREATE POLICY "Customer manage own csv rows" ON csv_job_rows FOR ALL USING (
  EXISTS (SELECT 1 FROM csv_jobs j WHERE j.id = csv_job_rows.csv_job_id AND (j.customer_id = auth.uid() OR public.is_admin()))
);

-- Invoices
CREATE POLICY "Customer read own invoices" ON invoices FOR SELECT USING (customer_id = auth.uid() OR public.is_admin());
CREATE POLICY "Admin manage invoices" ON invoices FOR ALL USING (public.is_admin());

-- Notifications & Audit Logs
CREATE POLICY "Users read own notifications" ON notifications FOR SELECT USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Admin manage notifications" ON notifications FOR ALL USING (public.is_admin());

CREATE POLICY "Admin read audit logs" ON audit_logs FOR SELECT USING (public.is_admin());
CREATE POLICY "Admin insert audit logs" ON audit_logs FOR INSERT WITH CHECK (public.is_admin());
