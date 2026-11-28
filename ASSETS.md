# CrackNCode reference-led redesign

The three new hero images were made with the built-in imagegen tool using the user's supplied website mockups as visual references. They are illustrative marketing artwork, not photographs of the team or live platform screenshots.

- `dist/assets/ecosystem-hero.png`: wide product mockup of an angled laptop, phone and red crystals; a white/red CrackNCode dashboard on screen; remove the surrounding webpage navigation, headlines, statistics and platform cards; fade the left edge to white.
- `dist/assets/jobs-hero.png`: wide commercial photograph of a smiling South Asian adult freelancer in a black hoodie at a silver laptop; red studio accents; subtle task-complete card without earnings amounts; no surrounding webpage UI or claims.
- `dist/assets/academy-hero.png`: wide photograph of a South Asian adult student studying at a silver laptop in a warm modern library; books, mug and understated red branding; no webpage UI, certificate claims or statistics.
- `dist/assets/premium-hero.png`: commercial portrait matching the supplied Premium reference: a South Asian adult man in a charcoal business suit, arms folded, with a red circular backdrop; no government badges, payment logos or claims.
- `dist/assets/academy-card.png`: commercial photograph matching the supplied Academy platform card: a South Asian adult woman in a cream knit top and headphones learning at a laptop in a warm library; right-aligned subject with dark negative space on the left.

The earlier portfolio covers were retrieved from the user's existing website. They remain in the source as previous-design assets but are not used by the reference-led ecosystem layout.

# Current capabilities

## Reference-led Academy page

The Academy page now follows the supplied dark/red reference with a compact dark navigation, hero, category rail, five featured course concepts, learning-path banner, feature grid, learner-story carousel, student CTA, and dedicated dark footer. Search, filters, course outlines, local learning shortlist, path sequences, learning guides, and WhatsApp inquiries are interactive. Counts, prices, reviews and mentor profiles are explicitly illustrative.

Four Academy assets were generated with the built-in imagegen tool using the user's latest reference:

- `dist/assets/academy-red.png`: photorealistic young South Asian adult in a red hoodie at a laptop, dark red study studio, floating tool tiles, left edge fading to black; no webpage UI or claims.
- `dist/assets/learning-path.png`: glossy illuminated red staircase, an archery target and arrow, small figure silhouette, dark burgundy studio, left-side negative space; no text or UI.
- `dist/assets/academy-join.png`: young South Asian adult woman wearing headphones and a deep red cardigan studying at a laptop, warm library, dark burgundy negative space on the left; no text or webpage UI.
- `dist/assets/academy-cyber.png`: anonymous hooded adult at a laptop, abstract defensive-security network visuals, dark red educational atmosphere, empty space on the left for a coded course title; no instructions, text or logos.

These are illustrative marketing assets and do not depict confirmed Academy staff, students or instructors.

The expanded main homepage follows the user's three-part overview reference: hero, concept metrics, platforms, software, journey banner, tool directory, featured courses, jobs, services, project CTA, reasons to choose the ecosystem, sample reviews, editorial previews, closing CTA, and full footer. Tools, articles, course previews, review controls and newsletter inquiry are interactive.

`dist/assets/team-editorial.png` was generated with the built-in imagegen tool: a wide editorial photo of three South Asian adult software designers collaborating around a laptop in a warm modern office, subtle red accent lighting, plants and natural daylight; no text, logos or website UI. It illustrates the editorial and course sections and does not depict the actual team.

`dist/assets/launch-rocket.png` was generated with the built-in imagegen tool: an isolated glossy white/red 3D rocket angled upward to the right, dark circular porthole, red nose and fins, warm yellow exhaust, transparent background; no text or webpage UI. The CSS presents the already angled artwork without another rotation.

Brand SVGs in `dist/assets/brands/` come from Simple Icons 13.0.0 via jsDelivr. Brand names and marks belong to their respective owners; directory listings do not imply an authorized reseller relationship. The CapCut-like and sailboat marks are simple code-native SVG illustrations.

Home, Jobs, Premium and Academy are separate responsive pages. Search, dialogs, catalog/category filters, demo cart, local job drafts, guided support responses, browser voice playback and WhatsApp brief preparation work without a server.

The catalog, course prices and task listings are illustrative. No payment, real user login, job marketplace, course enrollment, certificate issuing, live AI service or confirmed calendar booking is connected. Contact actions prepare a WhatsApp message for the visitor to review and send.

Human support hours displayed in the concept follow the supplied reference: 13:00–23:00 Asia/Dhaka. The team should verify these before publishing the main domain.

## Academy multi-page expansion
Added /academy/courses/ and /academy/learning-paths/ using the existing generated Academy assets documented above. Added catalog search, sorting, category filtering and six sample learning roadmaps. Course details, ratings, prices, counts, mentors and certificate milestones remain clearly labeled preview content. No payment, enrollment or account backend was added.

## CJobs three-page redesign
Generated with the imagegen skill: dist/assets/jobs-worker.png (young South Asian worker in red jacket at laptop, red office, empty white left) and dist/assets/jobs-employer.png (South Asian business owner in glasses and navy shirt at laptop, red office, empty white left). Generated imagery is illustrative, not real worker identity or a testimonial. Academy learner imagery reused for the task discovery page. Code-native SVG icons and CSS cards complete the design. Task listings, rates, profiles, stats and testimonials are sample data. Browser-local task drafts and application previews do not publish jobs, submit applications, create accounts or process payments.

## Reference-guided Services artwork

Services imagery is generated from the user's supplied Services reference, not screenshot crops. The source reference screenshot is not included in the published site. New assets:

- `dist/assets/services-scenes-reference.png`: six service illustrations, arranged as a 3-column / 2-row artwork atlas; software, website, mobile app, UI/UX, marketing and automation.
- `dist/assets/services-hero-reference.png`: device mockup closely following the reference hero.
- `dist/assets/services-cta-reference.png`: a fictional specialist wearing eyeglasses and a red hoodie at a laptop, following the reference CTA composition.

These assets are illustrative and do not depict confirmed staff or completed client work.

## Reference-guided Portfolio page

The Portfolio page combines the reference's three panels into one continuous responsive page at `/portfolio/`. Project cards, project detail dialogs, category filters, project search, industry links and testimonial navigation run in the browser. Names, project descriptions, technology labels, metrics and testimonial copy follow the user's design reference and are labeled as illustrative concepts, not verified live client projects.

- `dist/assets/portfolio-projects.png`: generated 5-column / 2-row device mockup atlas following the ten project thumbnails in the supplied reference.
- `dist/assets/portfolio-hero.png`: generated red-and-white laptop and phone hero following the reference composition.
- `dist/assets/portfolio-growth.png`: generated glossy red growth arrow and bars following the impact section reference.
- The project CTA reuses `services-cta-reference.png`, the reference-guided fictional specialist with glasses and red hoodie.

No screenshot crops are used as published Portfolio imagery.

## Reference-guided About page

The About page combines the three user-provided design panels into a single responsive `/about/` page. Its story viewer, section search, milestone details, mission/vision/value dialogs and team profile previews are interactive. Reference metrics and timeline copy remain illustrative. Team names and roles are taken from the supplied reference, while generated portraits, biographies and social destinations are explicitly unverified; no invented external social URLs are linked.

Generated artwork, using the About reference for composition and style:
- `dist/assets/about-studio-hero.png`: glass studio building with red/black brand signage.
- `dist/assets/about-journey.png`: mountain route, checkpoints and red C flag.
- `dist/assets/about-global-network.png`: luminous connected Earth on dark background.
- `dist/assets/about-team.png`: 2-by-2 atlas of four illustrative fictional team portraits, including the story founder portrait.
- `dist/assets/about-cta.png`: fictional specialist in black clothing and glasses at a laptop in a red studio.

No source screenshot crop is used as About page imagery.

## Seven-section homepage update
- home-dark-hero-v2.png: generated with built-in ImageGen from the user reference. Prompt: cinematic black and red studio, large open silver laptop on the right with a white digital ecosystem dashboard, floating AI app tiles, blurred plant and red desk reflections; empty dark left area; no headline, buttons or statistics.
- home-journey-road-v2.png: generated with built-in ImageGen from the user reference. Prompt: polished realistic 3D winding black road with luminous red edges rising from lower left to upper right, red rocket at upper right, white upper background and reflective ground, no text, cards or numbers.
- Existing project images and brand SVG assets reused for platform cards, project banner and global network. Statistics and customer stories are labeled illustrative.


## Software page artwork
Built-in ImageGen generated software-hero-v1.png and software-thumbnails-v1.png from the user reference. Hero prompt: wide white-left/red-right office with a realistic silver laptop showing a business software dashboard and colorful floating industry icons; no page headings, buttons or benefit cards. Thumbnail prompt: one horizontal row of five laptop dashboard scenes in teal medical, red gym, blue education, purple school and amber ERP colors, with no exterior labels. Assets are stored in dist/assets/. Live text, prices, filters and cards are implemented in HTML/CSS/JS.

