import { getSupabaseAdmin } from '../config/supabase.js';

async function seedUsers() {
  const supabase = getSupabaseAdmin();
  const customerEmail = process.env.SEED_CUSTOMER_EMAIL || 'customer@digitalheroes.test';
  const customerPassword = process.env.SEED_CUSTOMER_PASSWORD || 'Customer@2026!';
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@digitalheroes.test';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@2026!';

  const users = [
    { email: customerEmail, password: customerPassword, fullName: 'Sample Customer', role: 'customer', company: 'Apex Athletics' },
    { email: adminEmail, password: adminPassword, fullName: 'Production Admin', role: 'admin', company: 'Digital Heroes Print Lab' }
  ];

  for (const u of users) {
    const { data: existing } = await supabase.from('profiles').select('id').eq('email', u.email).single();
    if (existing) {
      await supabase.from('profiles').update({ role: u.role, full_name: u.fullName, company: u.company }).eq('id', existing.id);
      console.log(`Updated existing ${u.role}: ${u.email}`);
      continue;
    }

    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
      user_metadata: { full_name: u.fullName }
    });

    if (error) {
      console.error(`Failed creating ${u.email}:`, error.message);
      continue;
    }

    await supabase.from('profiles').upsert({
      id: data.user.id,
      email: u.email,
      full_name: u.fullName,
      role: u.role,
      company: u.company
    });
    console.log(`Created ${u.role}: ${u.email}`);
  }
}

seedUsers().catch((err) => {
  console.error(err);
  process.exit(1);
});
