# Marassi Brick — Website Content Extraction & Migration Report

**Source Website:** `https://marassibrickegypt.com/`  
**Extraction Date:** 2026-11-16  
**Scope:** Content-only crawl, validation, and structured inventory (no source styling copied; no edits made to the target website).

---

## 1. Extraction Summary Counts

| Category | Exact Count | Details |
| :--- | :---: | :--- |
| **Pages Inspected** | **1** active SPA route (+ 2 system endpoints & 404 route) | `/` (`200`), `/robots.txt` (`200`), `/sitemap.xml` (`404 Not found`), `*` (`404` fallback) |
| **Content Sections Extracted** | **7** main sections + **Header**, **Footer**, **Floating Action Bar** | `#hero`, `#about`, `#products`, `#why-marassi`, `#logistics`, `#applications`, `#contact` |
| **Bilingual Dictionary Keys Extracted** | **107** keys (`ar` + `en`) | Zero omitted keys across all sections, CTAs, form fields, and footer |
| **Products Identified** | **1** | **الطوب الإسمنتي الآلي / Automated Cement Bricks** (`25 × 12 × 6 سم` / `25 × 12 × 6 cm`) |
| **Contact Records** | **6** distinct endpoints | 2 WhatsApp/Phone numbers (`+20 100 670 6626`, `+20 112 200 0839`), 1 Email (`Inf@marassibrick.com`), 1 Physical Location string (`Industrial Area, El Saff City`), 1 Facebook Page, 1 Instagram Account |
| **Images & Media References** | **11** total media URLs (**10** bundled `/assets/*` + **1** R2 `og:image`) | Logo PNG (`1080×1350`), Hero JPG, About Worker JPG (`1920×1279`), Product Blocks JPG (`1920×1280`), Inventory JPG (`1920×1280`), Logistics Team JPG (`1920×1280`), 4 Application Cards JPGs (`800×608`), OG/Twitter Preview PNG (`r2.dev`) |
| **Downloadable Business Documents** | **0** | No PDFs, datasheets, brochures, or test certificates published |

---

## 2. Verified Source Information vs Missing & Conflicting Data

### A. Verified Source Facts
- **Core Metrics:** `+10` Years Experience, `3` Production Lines, `+99` Projects Completed.
- **Product:** Automated Cement Bricks (`الطوب الإسمنتي الآلي`), badge `Best Seller`, Main Size `25 × 12 × 6 cm` (`25 × 12 × 6 سم`).
- **Logistics:** Modern Transport Fleet featuring **Mercedes trucks** (`شاحنات مرسيدس`), nationwide coverage across Egyptian governorates and cities.
- **Applications:** Residential, Commercial, Warehouses & Storage, Major Projects (Government & Real Estate Development).
- **Location:** `المنطقة الصناعية، مدينة الصف` / `Industrial Area, El Saff City` (Egypt implied by footer `'Made in Egypt'` and `+20` numbers).
- **Social Links:** Facebook (`https://www.facebook.com/profile.php?id=61583890972279`), Instagram (`https://www.instagram.com/marassibrick/`).

### B. Duplicate Information Identified
1. **Stats Repeated Twice:** `+10` Years Experience, `3` Production Lines, and `+99` Projects Completed appear both in `#hero` (`hero_stat_*`) and `#about` (`about_years`, `about_lines`, `about_projects`).
2. **Tagline Repeated Twice:** `شريكك الموثوق في البناء / Your Trusted Building Partner` appears as both `hero_badge` and `about_heading`.
3. **Slogan Repeated Twice:** `طوبة فوق طوبة… بنبني الثقة / Brick by Brick… Building Trust` appears as `hero_title_1` + `hero_title_2` and `footer_slogan`.
4. **Contact Channels Repeated Across Multiple UI Regions:** `+20 100 670 6626` appears in 6 places; `+20 112 200 0839` and `Inf@marassibrick.com` appear in both `#contact` and `<footer>`; Facebook & Instagram appear in both `<footer>` and the floating bottom-left bar.

### C. Conflicting Information Identified
1. **Canonical Domain Conflict (HIGH):** `<link rel="canonical" href="https://marassi.sa" />` points to an external `.sa` domain rather than `https://marassibrickegypt.com/`.
2. **Locale Conflict (MEDIUM):** `<meta property="og:locale" content="ar_SA" />` specifies Saudi Arabia while all contact numbers (`+20`), location (`El Saff City`), and footer (`Made in Egypt`) indicate Egypt.
3. **Email Domain & Spelling Conflict (HIGH):** Site lists `Inf@marassibrick.com` (`Inf@` capitalized on `.com` domain), which differs from `marassibrickegypt.com` and the operational Google/Firebase email `marassibrickegypt@gmail.com`.
4. **Meta Description Formatting:** Appends raw URL directly to text: `...بأبعاد دقيقة ومتانة فائقة.https://marassibrickegypt.com/`.
5. **Keywords vs Brand Name:** Meta keywords include `المراسي`, whereas body copy consistently uses `مراسي` / `Marassi`.
6. **Footer vs Header Navigation Mismatch:** Header contains 7 links including `#applications`, whereas Footer Quick Links contain only 6 links (omits `#applications`).
7. **Hero/Form WhatsApp Hardcoded in Arabic:** Clicking "Request a Quote" or submitting the Contact Form when English is selected sends Arabic template strings to `wa.me/201006706626`.
8. **Legacy Third-Party Preview Asset:** `og:image` / `twitter:image` points to a Lovable R2 staging preview PNG rather than `marassibrickegypt.com`.
9. **Pricing Policy vs Source Copy:** Source copy mentions `بأسعار تنافسية / competitive prices` twice (`about_mission_text`, `why_r4_desc`) and `price quotes` (`contact_desc`), though no actual numeric prices are listed on the source site.

### D. Missing Information (Not Present on Source Site)
- **Additional Brick / Paver Lines:** No Interlock Pavers, Hollow Concrete Blocks, Precast Curbstones, or secondary brick sizes beyond `25 × 12 × 6 cm`.
- **Technical Engineering Specs:** Compressive strength (MPa / kg/cm²), unit weight (kg), water absorption %, units per m², units per pallet, or tolerance mm.
- **Quality & Certifications:** No named ISO, ASTM, EN, EOS, or Egyptian Code standards, lab testing equipment, or HBRC certificates.
- **Manufacturing Specs:** No machine OEM brands/models, daily/monthly brick output capacity, curing chamber details, or cement/aggregate mix ratios.
- **Logistics Specs:** No truck count, load capacity per truck, MOQ, or regional delivery lead times.
- **Location & Corporate:** No governorate name (Giza) explicitly written, no industrial plot number, no GPS/map URL (`href="#"`), no working hours, no commercial registry/tax card, no Privacy Policy or Terms of Service.

---

## 3. Items Requiring Manual Confirmation

1. Confirm whether `Inf@marassibrick.com` is an active typo (intended `info@marassibrick.com` or `info@marassibrickegypt.com`) or an active mailbox.
2. Confirm whether the two phone numbers (`+20 100 670 6626`, `+20 112 200 0839`) support voice calls (`tel:`) in addition to WhatsApp (`wa.me/`).
3. Confirm why `<link rel="canonical">` and `og:locale` reference `https://marassi.sa` and `ar_SA`, and verify `https://marassibrickegypt.com/` + `ar_EG` for SEO.
4. Confirm exact industrial plot street address, Google Maps pin URL, and factory operating hours in El Saff Industrial Area.
5. Confirm whether technical datasheets, HBRC compression test reports, additional product sizes, and exact daily capacity should be supplied before publishing technical specs.

---

## 4. Inventory Files Generated (`content-extraction/`)

- `company.json` — Company naming variants, intro, experience, metrics, vision, mission, values, positioning.
- `products.json` — Automated Cement Bricks record, dimensions, features, stock claim, images, missing technical fields.
- `manufacturing.json` — Production lines, automation & raw-material claims, factory imagery, missing capacity specs.
- `quality.json` — Compression/standards/consistency statements and missing certification/lab fields.
- `logistics.json` — Fleet highlight (Mercedes trucks), governorate coverage, delivery commitments, missing fleet numbers.
- `applications.json` — Residential, commercial, warehouse, and major project categories & images.
- `contact.json` — Phones, WhatsApp URLs, email, El Saff location, Facebook, Instagram, form schema.
- `navigation.json` — Header links, footer links, SPA routing, legal/nav gaps.
- `seo.json` — Title, meta tags, OG/Twitter, `robots.txt`, `sitemap.xml` (`404`), and SEO conflict log.
- `arabic-content.json` — Complete verbatim Arabic text organized by section.
- `english-content.json` — Complete verbatim English text organized by section.
- `migration-report.md` — This full audit, reconciliation, and validation report.
