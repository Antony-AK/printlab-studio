-- Digital Heroes Web-to-Print Platform
-- Seed 001: 6 Product Divisions, Products, Options, Pricing Rules, Discount Tiers, Templates

-- 1. Six Product Divisions
INSERT INTO product_categories (id, name, slug, description, hero_image_url, display_order) VALUES
  ('11111111-1111-1111-1111-111111111101', 'Labels & Stickers', 'labels-stickers', 'Weatherproof die-cut vinyl stickers, roll labels, and industrial asset decals engineered for high-adhesion durability.', 'https://images.unsplash.com/photo-1611532736597-de2d4265fba3?auto=format&fit=crop&w=1200&q=80', 1),
  ('11111111-1111-1111-1111-111111111102', 'Race & Event Numbers', 'race-event-numbers', 'Tear-resistant Tyvek marathon bibs, triathlon decals, and CSV variable-data numbered passes with crisp high-contrast print.', 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=1200&q=80', 2),
  ('11111111-1111-1111-1111-111111111103', 'MTB Boards', 'mtb-boards', 'High-impact polypropylene mountain bike number plates and downhill race boards with zip-tie slots and UV lamination.', 'https://images.unsplash.com/photo-1544191696-102dbdaeeaa0?auto=format&fit=crop&w=1200&q=80', 3),
  ('11111111-1111-1111-1111-111111111104', 'Stamps', 'stamps', 'Precision laser-engraved self-inking, pre-inked, and industrial rubber stamps for crisp corporate and packaging impressions.', 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1200&q=80', 4),
  ('11111111-1111-1111-1111-111111111105', 'Trophies', 'trophies', 'Custom UV-printed acrylic, anodized aluminum, and walnut-base awards crafted for championships and corporate milestones.', 'https://images.unsplash.com/photo-1567427017947-545c5f8d16ad?auto=format&fit=crop&w=1200&q=80', 5),
  ('11111111-1111-1111-1111-111111111106', 'Laser-Cut Work', 'laser-cut-work', 'CNC laser-cut acrylic signage, birchwood stencils, anodized tags, and architectural display lettering to exact tolerances.', 'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=1200&q=80', 6)
ON CONFLICT (slug) DO NOTHING;

-- 2. Configurable Products (one flagship configurable product per division + secondary where useful)
INSERT INTO products (id, category_id, name, slug, short_description, description, image_url, specifications, default_width_mm, default_height_mm, min_width_mm, max_width_mm, min_height_mm, max_height_mm, bleed_mm, safe_margin_mm, output_dpi, min_order_qty, supports_csv) VALUES
  (
    '22222222-2222-2222-2222-222222222201',
    '11111111-1111-1111-1111-111111111101',
    'Custom Die-Cut Vinyl Stickers',
    'custom-die-cut-vinyl-stickers',
    'Outdoor-rated 100-micron polymeric vinyl with UV-cured ink and precision kiss-cut or die-cut contours.',
    'Engineered for branding, equipment, and packaging. Configurable in custom dimensions with matte, gloss, or holographic lamination.',
    'https://images.unsplash.com/photo-1611532736597-de2d4265fba3?auto=format&fit=crop&w=1200&q=80',
    '{"substrate": "100-micron Vinyl / BOPP", "durability": "3-5 Years Outdoor", "adhesive": "High-Tack Permanent Acrylic", "cut_precision": "±0.2mm Contour"}'::jsonb,
    80, 80, 25, 600, 25, 600, 3, 4, 300, 25, FALSE
  ),
  (
    '22222222-2222-2222-2222-222222222202',
    '11111111-1111-1111-1111-111111111102',
    'Tyvek Race & Event Bibs',
    'tyvek-race-event-bibs',
    'Waterproof, tear-proof DuPont Tyvek bibs with full CSV variable-data numbering and athlete personalization.',
    'Built for marathons, trail runs, and cycling sportives. Supports bulk CSV upload to auto-generate individual numbered print files.',
    'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=1200&q=80',
    '{"substrate": "DuPont Tyvek 1056D / Synthetic", "waterproof": "100% Sweat & Rain Resistant", "corner_holes": "4x Reinforced 4mm Punches", "variable_data": "CSV Batch Merge Supported"}'::jsonb,
    210, 150, 100, 350, 80, 250, 3, 8, 300, 10, TRUE
  ),
  (
    '22222222-2222-2222-2222-222222222203',
    '11111111-1111-1111-1111-111111111103',
    'Pro Downhill MTB Number Board',
    'pro-downhill-mtb-board',
    'Rigid 1.2mm polypropylene handlebar race plate with pre-punched zip-tie mounts and CSV rider numbering.',
    'Designed for enduro and downhill MTB racing. Flexible enough to contour around cables while staying rigid at high speed.',
    'https://images.unsplash.com/photo-1544191696-102dbdaeeaa0?auto=format&fit=crop&w=1200&q=80',
    '{"substrate": "1.2mm Polypropylene / PVC", "mounting": "4x Zip-Tie Slots", "lamination": "Anti-Roost Matte / Gloss", "variable_data": "CSV Rider Number & Name"}'::jsonb,
    180, 190, 140, 240, 140, 260, 4, 10, 300, 10, TRUE
  ),
  (
    '22222222-2222-2222-2222-222222222204',
    '11111111-1111-1111-1111-111111111104',
    'Precision Self-Inking Stamp',
    'precision-self-inking-stamp',
    '600 DPI laser-etched rubber die mounted in a heavy-duty self-inking chassis for 10,000+ crisp impressions.',
    'Ideal for warehouse QC, corporate seals, and packaging branding. Configure exact impression dimensions and ink color.',
    'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1200&q=80',
    '{"die_material": "2.3mm Laser Rubber", "resolution": "600 DPI Crisp Micro-Text", "reinkable": "Yes, Built-in Pad"}'::jsonb,
    60, 30, 20, 120, 15, 80, 0, 2, 600, 1, FALSE
  ),
  (
    '22222222-2222-2222-2222-222222222205',
    '11111111-1111-1111-1111-111111111105',
    'Bespoke Acrylic & Walnut Trophy',
    'bespoke-acrylic-walnut-trophy',
    '15mm optical-grade cast acrylic with direct UV flatbed printing and laser-engraved walnut plinth.',
    'Custom-cut silhouette and full-color UV print with optional variable winner names via CSV.',
    'https://images.unsplash.com/photo-1567427017947-545c5f8d16ad?auto=format&fit=crop&w=1200&q=80',
    '{"body": "15mm Cast Optical Acrylic", "base": "Oiled American Walnut / Brushed Steel", "print": "CMYK + White + Varnish UV"}'::jsonb,
    120, 200, 80, 250, 120, 350, 2, 8, 300, 1, TRUE
  ),
  (
    '22222222-2222-2222-2222-222222222206',
    '11111111-1111-1111-1111-111111111106',
    'Custom Laser-Cut Acrylic & Wood Panel',
    'custom-laser-cut-panel',
    'CO2 laser-cut cast acrylic, birch plywood, or brushed aluminum composite cut to ±0.15mm tolerance.',
    'Suitable for architectural signage, industrial control faceplates, and custom retail displays.',
    'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=1200&q=80',
    '{"kerf_tolerance": "±0.15mm", "edge_finish": "Flame-Polished (Acrylic) / Clean Cut", "max_sheet": "900mm x 600mm"}'::jsonb,
    200, 150, 30, 900, 30, 600, 2, 5, 300, 1, FALSE
  )
ON CONFLICT (slug) DO NOTHING;

-- 3. Product Options
INSERT INTO product_options (product_id, option_group, label, value, rate_multiplier_bps, flat_addon_paise, is_default) VALUES
  -- Stickers
  ('22222222-2222-2222-2222-222222222201', 'material', 'White Polymeric Vinyl', 'white_vinyl', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222201', 'material', 'Clear Transparent BOPP', 'clear_bopp', 11500, 0, FALSE),
  ('22222222-2222-2222-2222-222222222201', 'material', 'Brushed Chrome Metallic', 'metallic_chrome', 13500, 0, FALSE),
  ('22222222-2222-2222-2222-222222222201', 'finish', 'Matte UV Lamination', 'matte_uv', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222201', 'finish', 'High-Gloss UV Lamination', 'gloss_uv', 10000, 0, FALSE),
  ('22222222-2222-2222-2222-222222222201', 'orientation', 'Square / Custom Contour', 'custom', 10000, 0, TRUE),
  -- Race Bibs
  ('22222222-2222-2222-2222-222222222202', 'material', 'DuPont Tyvek 1056D', 'tyvek_1056d', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222202', 'material', 'Heavyweight Synthetic 200gsm', 'synthetic_200', 12000, 0, FALSE),
  ('22222222-2222-2222-2222-222222222202', 'finish', 'Anti-Glare Matte', 'matte', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222202', 'orientation', 'Landscape', 'landscape', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222202', 'orientation', 'Portrait', 'portrait', 10000, 0, FALSE),
  -- MTB Boards
  ('22222222-2222-2222-2222-222222222203', 'material', '1.2mm Polypropylene', 'pp_1_2mm', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222203', 'material', '1.5mm High-Impact PVC', 'pvc_1_5mm', 12500, 0, FALSE),
  ('22222222-2222-2222-2222-222222222203', 'finish', 'Matte Mud-Shedding Coat', 'matte_mud', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222203', 'orientation', 'Portrait', 'portrait', 10000, 0, TRUE),
  -- Stamps
  ('22222222-2222-2222-2222-222222222204', 'material', 'Heavy-Duty Self-Inking Chassis', 'self_inking', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222204', 'material', 'Flash Pre-Inked Mount', 'pre_inked', 13000, 15000, FALSE),
  ('22222222-2222-2222-2222-222222222204', 'ink_color', 'Jet Black', 'black', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222204', 'ink_color', 'Signal Red', 'red', 10000, 0, FALSE),
  ('22222222-2222-2222-2222-222222222204', 'ink_color', 'Cobalt Blue', 'blue', 10000, 0, FALSE),
  -- Trophies
  ('22222222-2222-2222-2222-222222222205', 'material', '15mm Clear Optical Acrylic', 'acrylic_15mm', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222205', 'material', 'Smoked Black Acrylic + Brass', 'smoked_brass', 13500, 25000, FALSE),
  ('22222222-2222-2222-2222-222222222205', 'finish', 'UV Flatbed Print + Tactile Varnish', 'uv_varnish', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222205', 'orientation', 'Portrait', 'portrait', 10000, 0, TRUE),
  -- Laser-Cut Work
  ('22222222-2222-2222-2222-222222222206', 'material', '5mm Cast Matte Black Acrylic', 'acrylic_5mm_black', 10000, 0, TRUE),
  ('22222222-2222-2222-2222-222222222206', 'material', '6mm Baltic Birch Plywood', 'birch_6mm', 9000, 0, FALSE),
  ('22222222-2222-2222-2222-222222222206', 'material', '3mm Brushed Aluminum Composite', 'acm_3mm', 14000, 20000, FALSE),
  ('22222222-2222-2222-2222-222222222206', 'finish', 'Flame-Polished Edge', 'flame_polished', 10500, 0, TRUE),
  ('22222222-2222-2222-2222-222222222206', 'orientation', 'Landscape', 'landscape', 10000, 0, TRUE);

-- 4. Pricing Rules (in paise: 100 paise = ₹1.00)
INSERT INTO pricing_rules (product_id, formula_type, base_rate_paise, setup_fee_paise, min_unit_price_paise, tax_rate_bps) VALUES
  ('22222222-2222-2222-2222-222222222201', 'area_plus_setup', 25, 15000, 400, 1800),     -- ₹0.25/cm² + ₹150 setup
  ('22222222-2222-2222-2222-222222222202', 'area_plus_setup', 12, 25000, 1500, 1800),    -- ₹0.12/cm² + ₹250 setup
  ('22222222-2222-2222-2222-222222222203', 'area_plus_setup', 30, 30000, 4500, 1800),    -- ₹0.30/cm² + ₹300 setup
  ('22222222-2222-2222-2222-222222222204', 'area_plus_setup', 1800, 10000, 35000, 1800), -- ₹18/cm² + ₹100 setup
  ('22222222-2222-2222-2222-222222222205', 'area_plus_setup', 450, 50000, 85000, 1800),  -- ₹4.50/cm² + ₹500 setup
  ('22222222-2222-2222-2222-222222222206', 'area_plus_setup', 160, 35000, 25000, 1800)   -- ₹1.60/cm² + ₹350 setup
ON CONFLICT DO NOTHING;

-- 5. Global Volume Discount Tiers (configurable per product or global NULL)
INSERT INTO discount_tiers (product_id, min_qty, max_qty, discount_bps, label) VALUES
  (NULL, 1, 49, 0, 'Standard (1-49)'),
  (NULL, 50, 99, 500, '5% Volume Discount (50-99)'),
  (NULL, 100, 499, 1000, '10% Volume Discount (100-499)'),
  (NULL, 500, NULL, 1500, '15% Industrial Tier (500+)');

-- 6. Design Templates
INSERT INTO design_templates (product_id, name, description, placeholders, canvas_json) VALUES
  (
    '22222222-2222-2222-2222-222222222201',
    'Industrial Hazard Badge',
    'High-contrast geometric badge template for equipment & brand stickers.',
    '["brand_name", "tagline"]'::jsonb,
    '{"version":"5.3.0","objects":[{"type":"rect","left":40,"top":40,"width":320,"height":320,"fill":"#141416","rx":16,"ry":16},{"type":"i-text","left":80,"top":140,"text":"DIGITAL HEROES","fontSize":32,"fontFamily":"Space Grotesk","fill":"#F59E0B","fontWeight":"bold"},{"type":"i-text","left":105,"top":195,"text":"INDUSTRIAL SPEC","fontSize":16,"fontFamily":"Inter","fill":"#F4F1EA"}]}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222202',
    'Marathon Pro Bib (CSV Ready)',
    'Variable-data race bib with {{bib_number}}, {{athlete_name}}, and {{category}} placeholders.',
    '["bib_number", "athlete_name", "category"]'::jsonb,
    '{"version":"5.3.0","objects":[{"type":"rect","left":0,"top":0,"width":600,"height":80,"fill":"#141416"},{"type":"i-text","left":30,"top":24,"text":"APEX TRAIL SERIES 2026","fontSize":24,"fontFamily":"Space Grotesk","fill":"#F4F1EA","fontWeight":"bold"},{"type":"i-text","left":165,"top":140,"text":"{{bib_number}}","fontSize":110,"fontFamily":"Space Grotesk","fill":"#141416","fontWeight":"bold"},{"type":"i-text","left":180,"top":290,"text":"{{athlete_name}}","fontSize":28,"fontFamily":"Inter","fill":"#D97706","fontWeight":"bold"},{"type":"i-text","left":230,"top":340,"text":"{{category}}","fontSize":18,"fontFamily":"Inter","fill":"#52525B"}]}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222203',
    'Downhill Enduro Plate (CSV Ready)',
    'High-visibility MTB plate with {{rider_number}} and {{rider_name}}.',
    '["rider_number", "rider_name"]'::jsonb,
    '{"version":"5.3.0","objects":[{"type":"rect","left":0,"top":0,"width":500,"height":90,"fill":"#D97706"},{"type":"i-text","left":145,"top":26,"text":"ENDURO SERIES","fontSize":26,"fontFamily":"Space Grotesk","fill":"#141416","fontWeight":"bold"},{"type":"i-text","left":150,"top":165,"text":"{{rider_number}}","fontSize":120,"fontFamily":"Space Grotesk","fill":"#141416","fontWeight":"bold"},{"type":"i-text","left":155,"top":340,"text":"{{rider_name}}","fontSize":26,"fontFamily":"Inter","fill":"#27272A"}]}'::jsonb
  );
