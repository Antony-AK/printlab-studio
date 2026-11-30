/**
 * Starter templates for the Design Studio.
 *
 * Every template is generated for the current canvas size (W x H in pixels),
 * so layouts stay inside the printable safe zone whatever product is selected.
 * Output matches Fabric.js JSON, the same shape the studio already saves and loads,
 * so these can also be stored in your design_templates table if you want them in the database.
 */

const PAD = 22; // must match safePadPx in DesignStudioPage

const INK = '#141416';
const CREAM = '#F4F1EA';
const AMBER = '#D97706';
const BLUE = '#2563EB';
const GREEN = '#059669';
const WHITE = '#FFFFFF';
const MUTED = '#52525B';

/* ---- rough text-height estimate so blocks can be stacked or anchored to the bottom ---- */
const estH = (text, size, width, weight = 'normal') => {
  const charW = size * (weight === 'bold' ? 0.6 : 0.52);
  const lines = text
    .split('\n')
    .reduce((n, seg) => n + Math.max(1, Math.ceil((seg.length * charW) / width)), 0);
  return lines * size * 1.16;
};

/* ---- Fabric object builders ---- */
const rect = (o) => ({
  type: 'rect', originX: 'left', originY: 'top', rx: 0, ry: 0, stroke: null, strokeWidth: 0, ...o
});
const circle = (o) => ({ type: 'circle', originX: 'left', originY: 'top', ...o });
const text = (str, o) => ({
  type: 'textbox',
  originX: 'left',
  originY: 'top',
  text: str,
  fontFamily: 'Inter',
  fontSize: 16,
  fontWeight: 'normal',
  fontStyle: 'normal',
  fill: INK,
  textAlign: 'left',
  charSpacing: 0,
  ...o
});

const make = (id, name, description, background, objects) => ({
  id: `starter-${id}`,
  name,
  description,
  canvas_json: { version: '5.3.0', background, objects }
});

export function buildStarterTemplates(W, H) {
  const s = Math.max(0.35, Math.min(W, H) / 440); // scale everything to the smaller side
  const u = (n) => Math.round(n * s);
  const f = (n) => Math.max(8, Math.round(n * s));
  const iw = W - PAD * 2; // usable width inside the safe zone

  /* 1. Bold statement */
  const t1Head = 'Make it\nunforgettable';
  const t1Sub = 'yourbrand.com';
  const t1 = make(
    'bold-statement',
    'Bold statement',
    'Big headline on a dark background',
    INK,
    [
      rect({ left: PAD, top: PAD, width: u(56), height: Math.max(3, u(8)), fill: AMBER }),
      text(t1Head, {
        left: PAD, top: PAD + u(28), width: iw,
        fontFamily: 'Space Grotesk', fontWeight: 'bold', fontSize: f(44), fill: WHITE
      }),
      text(t1Sub, {
        left: PAD, top: Math.round(H - PAD - estH(t1Sub, f(16), iw)), width: iw,
        fontSize: f(16), fill: AMBER, charSpacing: 100
      })
    ]
  );

  /* 2. Brand card */
  const r2 = u(26);
  const nameW = iw - r2 * 2 - u(16);
  const name = 'Alex Morgan';
  const role = 'Creative Director';
  const contact = 'hello@yourbrand.com\n+00 000 000 0000\nyourbrand.com';
  const nameTop = PAD + u(6);
  const nameH = estH(name, f(38), nameW, 'bold');
  const roleTop = nameTop + nameH + u(6);
  const roleH = estH(role, f(18), nameW);
  const t2 = make(
    'brand-card',
    'Brand card',
    'Name, role and contact details',
    CREAM,
    [
      circle({ left: W - PAD - r2 * 2, top: PAD, radius: r2, fill: AMBER }),
      text(name, {
        left: PAD, top: Math.round(nameTop), width: nameW,
        fontFamily: 'Georgia', fontWeight: 'bold', fontSize: f(38)
      }),
      text(role, {
        left: PAD, top: Math.round(roleTop), width: nameW,
        fontSize: f(18), fill: AMBER
      }),
      rect({ left: PAD, top: Math.round(roleTop + roleH + u(14)), width: u(60), height: 2, fill: AMBER }),
      text(contact, {
        left: PAD, top: Math.round(H - PAD - estH(contact, f(13), iw)), width: iw,
        fontFamily: 'JetBrains Mono', fontSize: f(13)
      })
    ]
  );

  /* 3. Big sale */
  const r3 = u(46);
  const badgeText = 'Today\nonly';
  const badgeW = r3 * 1.6;
  const badgeH = estH(badgeText, f(20), badgeW, 'bold');
  const note = 'Limited time.\nWhile stocks last.';
  const t3 = make(
    'big-sale',
    'Big sale',
    'High-impact promo poster',
    AMBER,
    [
      text('SALE', {
        left: PAD, top: PAD, width: iw,
        fontFamily: 'Space Grotesk', fontWeight: 'bold', fontSize: f(120), fill: INK
      }),
      text('UP TO 50% OFF', {
        left: PAD, top: Math.round(PAD + f(120) * 1.16 + u(6)), width: iw,
        fontFamily: 'Space Grotesk', fontWeight: 'bold', fontSize: f(26), fill: INK, charSpacing: 100
      }),
      circle({ left: W - PAD - r3 * 2, top: H - PAD - r3 * 2, radius: r3, fill: INK }),
      text(badgeText, {
        left: Math.round(W - PAD - r3 - badgeW / 2),
        top: Math.round(H - PAD - r3 - badgeH / 2),
        width: Math.round(badgeW),
        fontFamily: 'Space Grotesk', fontWeight: 'bold', fontSize: f(20), fill: CREAM, textAlign: 'center'
      }),
      text(note, {
        left: PAD, top: Math.round(H - PAD - estH(note, f(13), iw - r3 * 2 - u(16))),
        width: iw - r3 * 2 - u(16), fontSize: f(13), fill: INK
      })
    ]
  );

  /* 4. Minimal frame */
  const inset = PAD + u(8);
  const t4W = W - (inset + u(20)) * 2;
  const brand = 'Your Brand';
  const tag = 'Handmade with care';
  const brandH = estH(brand, f(44), t4W, 'bold');
  const tagH = estH(tag, f(13), t4W);
  const groupH = brandH + u(14) + 2 + u(14) + tagH;
  const y4 = (H - groupH) / 2;
  const t4 = make(
    'minimal-frame',
    'Minimal frame',
    'Centered logo-style label with a border',
    WHITE,
    [
      rect({
        left: inset, top: inset, width: W - inset * 2, height: H - inset * 2,
        fill: 'transparent', stroke: INK, strokeWidth: 2
      }),
      text(brand, {
        left: Math.round((W - t4W) / 2), top: Math.round(y4), width: t4W,
        fontFamily: 'Georgia', fontWeight: 'bold', fontSize: f(44), textAlign: 'center'
      }),
      rect({
        left: Math.round((W - u(40)) / 2), top: Math.round(y4 + brandH + u(14)),
        width: u(40), height: 2, fill: AMBER
      }),
      text(tag, {
        left: Math.round((W - t4W) / 2), top: Math.round(y4 + brandH + u(14) + 2 + u(14)), width: t4W,
        fontSize: f(13), charSpacing: 300, textAlign: 'center', fill: MUTED
      })
    ]
  );

  /* 5. Event invite */
  const r5 = u(28);
  const lbl = "You're invited";
  const title = 'Summer\nGarden Party';
  const det = 'Saturday 14 June, 4 PM\n12 Garden Lane';
  let y5 = PAD + u(8);
  const t5Objs = [circle({ left: Math.round((W - r5 * 2) / 2), top: Math.round(y5), radius: r5, fill: AMBER })];
  y5 += r5 * 2 + u(18);
  t5Objs.push(text(lbl, {
    left: PAD, top: Math.round(y5), width: iw,
    fontSize: f(16), fill: AMBER, charSpacing: 300, textAlign: 'center'
  }));
  y5 += estH(lbl, f(16), iw) + u(10);
  t5Objs.push(text(title, {
    left: PAD, top: Math.round(y5), width: iw,
    fontFamily: 'Georgia', fontWeight: 'bold', fontStyle: 'italic', fontSize: f(44), fill: CREAM, textAlign: 'center'
  }));
  y5 += estH(title, f(44), iw, 'bold') + u(14);
  t5Objs.push(rect({ left: Math.round((W - u(48)) / 2), top: Math.round(y5), width: u(48), height: 2, fill: AMBER }));
  y5 += u(14);
  t5Objs.push(text(det, {
    left: PAD, top: Math.round(y5), width: iw,
    fontFamily: 'JetBrains Mono', fontSize: f(14), fill: CREAM, textAlign: 'center'
  }));
  const t5 = make('event-invite', 'Event invite', 'Elegant centered invitation', INK, t5Objs);

  /* 6. Round sticker */
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(W, H) / 2 - PAD - u(6);
  const rr = R - u(12);
  const tw = rr * 1.5;
  const stT = 'FRESH';
  const stS = '100% natural';
  const stTH = estH(stT, f(54), tw, 'bold');
  const stSH = estH(stS, f(18), tw);
  const y6 = cy - (stTH + u(8) + stSH) / 2;
  const t6 = make(
    'round-sticker',
    'Round sticker',
    'Circular badge for labels and seals',
    BLUE,
    [
      circle({ left: Math.round(cx - R), top: Math.round(cy - R), radius: Math.round(R), fill: WHITE }),
      circle({
        left: Math.round(cx - rr), top: Math.round(cy - rr), radius: Math.round(rr),
        fill: 'transparent', stroke: AMBER, strokeWidth: 3
      }),
      text(stT, {
        left: Math.round(cx - tw / 2), top: Math.round(y6), width: Math.round(tw),
        fontFamily: 'Space Grotesk', fontWeight: 'bold', fontSize: f(54), fill: BLUE, textAlign: 'center'
      }),
      text(stS, {
        left: Math.round(cx - tw / 2), top: Math.round(y6 + stTH + u(8)), width: Math.round(tw),
        fontSize: f(18), charSpacing: 100, textAlign: 'center'
      })
    ]
  );

  /* 7. Thank you */
  const band = u(18);
  const t7L = PAD + band;
  const t7W = W - t7L - PAD;
  const ty = 'Thank\nyou';
  const tySub = 'for being part of our story';
  const sig = '- Your name';
  const t7Top = PAD + u(10);
  const tyH = estH(ty, f(72), t7W, 'bold');
  const t7 = make(
    'thank-you',
    'Thank you card',
    'Warm note with a colour band',
    CREAM,
    [
      rect({ left: 0, top: 0, width: band, height: H, fill: GREEN }),
      text(ty, {
        left: t7L, top: t7Top, width: t7W,
        fontFamily: 'Georgia', fontWeight: 'bold', fontSize: f(72)
      }),
      text(tySub, {
        left: t7L, top: Math.round(t7Top + tyH + u(12)), width: t7W,
        fontSize: f(18), fill: GREEN
      }),
      text(sig, {
        left: t7L, top: Math.round(H - PAD - estH(sig, f(18), t7W)), width: t7W,
        fontFamily: 'Georgia', fontStyle: 'italic', fontSize: f(18)
      })
    ]
  );

  /* 8. Split layout */
  const leftW = Math.round(W * 0.42);
  const rx = leftW + u(22);
  const rw = W - rx - PAD;
  const sp = 'Spring\n2026';
  const spW = leftW - PAD * 2;
  const rTitle = 'New\nCollection';
  const rSub = 'Fresh designs, made to order.';
  const rTitleH = estH(rTitle, f(30), rw, 'bold');
  const t8 = make(
    'split-layout',
    'Split layout',
    'Dark panel beside a headline',
    WHITE,
    [
      rect({ left: 0, top: 0, width: leftW, height: H, fill: INK }),
      rect({ left: PAD, top: PAD, width: u(32), height: Math.max(3, u(6)), fill: AMBER }),
      text(sp, {
        left: PAD, top: Math.round(H - PAD - estH(sp, f(34), spW, 'bold')), width: spW,
        fontFamily: 'Georgia', fontWeight: 'bold', fontStyle: 'italic', fontSize: f(34), fill: AMBER
      }),
      text(rTitle, {
        left: rx, top: PAD + u(6), width: rw,
        fontFamily: 'Space Grotesk', fontWeight: 'bold', fontSize: f(30)
      }),
      text(rSub, {
        left: rx, top: Math.round(PAD + u(6) + rTitleH + u(10)), width: rw,
        fontSize: f(15), fill: MUTED
      })
    ]
  );

  return [t1, t2, t3, t4, t5, t6, t7, t8];
}