import { sql } from '../lib/db';
import { slugify, estimateReadingMinutes } from '../lib/slug';

/**
 * Seeds the visual "Colour Theming for Your Home" article. Idempotent: upserts by slug.
 * Images live in the users site at /blog/color-theory/*.jpg (converted from the Basilico
 * design reference and used as palette samples). Re-run any time after editing the copy.
 */

const BASE = '/blog/color-theory';

const fig = (file: string, alt: string, cap: string) =>
  `<figure><img src="${BASE}/${file}" alt="${alt}" width="1300" height="1820" loading="lazy" decoding="async" /><figcaption>${cap}</figcaption></figure>`;

const sw = (hex: string, label: string) =>
  `<span class="swatch"><span style="background:${hex};"></span>${label} ${hex}</span>`;

const palette = (...items: string[]) => `<p class="palette">${items.join('')}</p>`;

const TITLE = 'Colour Theming for Your Home: A Room by Room Guide';
const META_TITLE = 'Home Colour Theming: A Room by Room Guide';
const META_DESCRIPTION =
  'A simple, visual guide to choosing a colour scheme for every room, from your favourite colour to light, dark or mixed themes, with real interior samples.';
const EXCERPT =
  'How to build a colour scheme you love for every room: sitting room, kitchen, bedroom, bathroom, closet and bar, with light, dark and mixed theme ideas and real design samples.';
const KEYWORDS = [
  'home colour scheme',
  'interior colour ideas',
  'colour theming',
  'living room colours',
  'bedroom colours',
  'kitchen colours',
  'bathroom colours',
  'dark interior',
  'light interior',
];
const COVER = `${BASE}/11-cover-gold-teal-orange.jpg`;
const CATEGORIES = ['Decor Guides'];

const HTML = `
<p>Colour is the first thing you feel when you walk into a room, long before you notice the furniture. Get it right and a space feels calm, warm and finished. Get it wrong and even expensive furniture looks off. This guide shows you how to build a colour scheme you actually love, room by room, and how to decide between a light, a dark or a mixed theme.</p>
<p>The photographs below are from one of our favourite design references. We use them here as <strong>palette samples</strong>: real rooms that show how colours and materials behave together, so you can borrow the combinations for your own home.</p>

<h2>Start with a colour you love</h2>
<p>Forget rules for a moment and answer one question: which colour makes you happy? A deep teal, a warm terracotta, a soft sage, a mustard yellow. That single colour becomes the heart of your scheme. Everything else is built to support it.</p>
<p>The easiest way to keep a room from looking busy is the <strong>60-30-10 rule</strong>. About 60% of the room is a main colour, usually a calm neutral on the walls and large furniture. About 30% is a secondary colour on sofas, curtains or cabinets. The last 10% is your loved colour, used as the accent that gives the room its personality.</p>
${fig('05-accent-mustard.jpg', 'Dining space with warm neutral walls, natural wood and mustard cane chairs as the accent colour', 'One loved colour, mustard, carries the whole room because the walls and floor stay neutral. The accent lives on the chairs and screens, roughly the 10% in the 60-30-10 rule.')}
${palette(sw('#E7DED0', 'Sand base'), sw('#C9A227', 'Mustard accent'), sw('#6B4A2F', 'Warm wood'), sw('#2B2B2B', 'Black line'))}
<p>If your loved colour is bold, keep the rest of the room quiet so the colour reads as a deliberate choice, not an accident. A single blue sign, a rust vase or a green plant wall can be enough.</p>
${fig('06-closet-backlit-shelving.jpg', 'Backlit stone-textured shelving niche with ceramics and a single blue label as the only strong colour', 'Warm stone, wood shelves and soft lighting stay neutral so one small blue accent carries real weight. The same idea works on wardrobe shelving and dressing-room joinery.')}
${palette(sw('#E3D9C7', 'Warm plaster'), sw('#9B8463', 'Wood shelf'), sw('#2F5D8C', 'Blue accent'), sw('#F2F1EC', 'Ceramic white'))}

<h2>Light, dark, or a mix?</h2>
<p>Once you have a colour you love, decide on the overall mood. This is the single biggest decision in a scheme, and all three options can look beautiful.</p>

<h3>Light themes feel open and calm</h3>
<p>Light schemes use sand, cream, soft greige and pale stone. They make small rooms feel bigger, bounce daylight around and suit hot climates because pale surfaces feel cooler. Add warmth with natural wood, rattan and plants so the room never feels cold or clinical.</p>
${fig('04-light-warm-plaster.jpg', 'Warm white arched corridor in textured plaster with soft hidden lighting and a cactus planter', 'A light theme does not mean plain white. Layered warm neutrals, texture and hidden lighting keep a pale space rich and inviting.')}
${palette(sw('#EDE6D8', 'Warm white'), sw('#D8C7B0', 'Sand'), sw('#BFAE95', 'Greige'), sw('#3E6B3A', 'Plant green'))}

<h3>Dark themes feel cosy and dramatic</h3>
<p>Dark schemes use charcoal, deep green, navy and chocolate wood. They wrap a room in atmosphere and make lighting, art and metallics glow. They work best where you want drama or intimacy, such as a media room, a dining area or a home bar. Keep enough light sources so the room feels moody, not gloomy.</p>
${fig('12-dark-drama.jpg', 'Dramatic dining room with dark walls, a slatted walnut ceiling, gold-lined pendants and gold arches', 'A dark base turns warm wood, brass and gold into the stars of the room. Strong, warm lighting stops a dark scheme from feeling heavy.')}
${palette(sw('#262523', 'Charcoal'), sw('#6B4A2F', 'Walnut'), sw('#C9A227', 'Brass glow'), sw('#B5543A', 'Terracotta'))}

<h3>A mix gives you contrast</h3>
<p>Most of the best rooms are a mix: a light base with dark anchors, or a dark base with light relief. High contrast, such as black against white, feels crisp and modern. Soft contrast, such as greige against sage, feels gentle and timeless. If you are unsure, start light on the walls and bring the dark in on the floor, the joinery or one feature wall.</p>
${fig('09-mix-black-white.jpg', 'Terrace with a bold black and white chevron marble floor, dark ceiling and trailing yellow flowers', 'High contrast done well: a black and white floor, a dark ceiling and a single warm accent in the hanging flowers. Pattern adds energy without extra colours.')}
${palette(sw('#F2F1EC', 'Marble white'), sw('#1C1C1C', 'Graphite'), sw('#C9A227', 'Yellow accent'), sw('#3E6B3A', 'Greenery'))}

<h2>Room by room</h2>
<p>Your loved colour and chosen mood should run through the whole home, shifting slightly to suit what each room is for. Here is how to think about each one.</p>

<h3>Sitting room</h3>
<p>This is where the family gathers, so aim for warm and welcoming. A neutral base keeps it flexible, while texture, such as a fluted feature wall, a ribbed sofa or a stone-effect panel, adds the richness that flat paint cannot. Bring your accent colour in through cushions, a rug or one armchair, so it is easy to refresh later.</p>
${fig('01-sitting-room-warm-neutral.jpg', 'Lounge seating with a ribbed grey-green sofa, rattan pendant, tall plants and a stone-textured wall', 'A warm neutral sitting room with a grey-green sofa, natural rattan and a textured wall. Nothing shouts, so the room feels calm and expensive.')}
${palette(sw('#8A9A7B', 'Sage sofa'), sw('#E7DED0', 'Sand wall'), sw('#C8A86B', 'Rattan'), sw('#2B2B2B', 'Black frame'))}
<p>Prefer something softer and greener? The same layout in a cooler sage reads more relaxed and garden-like, which is easy to live with every day.</p>
${fig('07-sitting-room-sage.jpg', 'Open lounge with sage green banquette seating, rattan globe pendants, cane chairs and plants', 'Sage green is one of the easiest colours to live with. Paired with cane, rattan and plenty of plants it feels fresh rather than loud.')}
${palette(sw('#9DA488', 'Sage'), sw('#D9B877', 'Cane'), sw('#EDE6D8', 'Cream'), sw('#3E6B3A', 'Plant'))}

<h3>Kitchen</h3>
<p>Kitchens take a beating, so colour choices should be practical as well as pretty. Warm wood and stone-effect surfaces hide daily use, while a marble-look splashback keeps things bright and wipe-clean. Black or brass handles and taps give a crisp line against pale cabinets. Keep bold colour to small, swappable things like stools and open-shelf styling.</p>
${fig('13-kitchen-wood-marble.jpg', 'Warm scheme with a wood-block feature wall, marble-topped tables, brass bases and grey chairs', 'A kitchen-friendly palette: warm wood, marble, brass and a charcoal backdrop. Hard-wearing surfaces in warm tones stay smart between deep cleans.')}
${palette(sw('#A9763F', 'Warm wood'), sw('#F2F1EC', 'Marble'), sw('#C9A227', 'Brass'), sw('#262523', 'Charcoal'))}

<h3>Bedroom</h3>
<p>Bedrooms should help you switch off, so lean towards calm, low-contrast colours: soft sage, warm greige, dusty blue or gentle terracotta. Save the darkest, most dramatic colours for a single headboard wall if you want some depth. Matte finishes feel softer than gloss here, and warm lighting matters more than the paint.</p>
${fig('03-bedroom-calm-neutral.jpg', 'Quiet nook with a cream ribbed bench, cane chairs, a cactus wall niche and soft neutral tones', 'A restful, low-contrast palette of cream, cane and soft green. This is the kind of gentle scheme that makes a bedroom easy to relax in.')}
${palette(sw('#E8DFCF', 'Cream'), sw('#C9B182', 'Cane'), sw('#8A9A7B', 'Soft green'), sw('#5A6878', 'Slate'))}

<h3>Bathroom</h3>
<p>Bathrooms are small, so they are the perfect place to be a little braver, or to go full spa-calm. Warm microcement, stone basins and a live-edge wood shelf give a natural, high-end feel without tiles everywhere. A marble-effect wall sheet is a practical, waterproof way to add pattern. Black taps and a round backlit mirror finish the look.</p>
${fig('08-bathroom-beige-wood.jpg', 'Powder room with warm beige walls, a live-edge wood vanity, a stone vessel basin and a round backlit mirror', 'A warm, spa-like bathroom in beige microcement with a live-edge wood shelf, a stone basin and a terracotta accent. Calm, tactile and easy to clean.')}
${palette(sw('#D9C7AE', 'Warm beige'), sw('#8A5A3B', 'Wood shelf'), sw('#B5543A', 'Terracotta'), sw('#2B2B2B', 'Black tap'))}

<h3>Closets and dressing areas</h3>
<p>Walk-in closets and dressing corners are about showing off what is inside, so the colour should recede and the lighting should do the work. Keep walls and joinery in a warm neutral or a soft dark, then add hidden LED strips along shelves and hanging rails. A single warm wood tone on the shelving keeps everything feeling considered.</p>
${fig('10-bar-dark-contrast.jpg', 'Moody corner with dark rope stools, pale marble tops, timber decking and warm hidden lighting', 'For a dressing area or wardrobe wall, a darker, moody scheme with hidden warm lighting makes clothes, shoes and accessories the focus.')}
${palette(sw('#2B2B2B', 'Soft black'), sw('#6B4A2F', 'Wood'), sw('#F2F1EC', 'Marble'), sw('#C9A227', 'Warm LED'))}

<h3>Home bar</h3>
<p>A bar is where you can go all in. Backlit shelves, a textured stone wall and warm metals make bottles and glasses glow. Mustard or straw seating adds a cheerful pop, while black frames and a timber counter keep it grounded. Dark, warm and glowing is the classic bar recipe.</p>
${fig('02-bar-sand-mustard.jpg', 'Home bar with arched backlit stone shelves, a timber counter and mustard rattan bar stools', 'Backlit arched shelving, a warm timber counter and mustard stools make this bar feel inviting. Lighting behind the bottles is what sells the look.')}
${palette(sw('#E3D9C7', 'Stone'), sw('#A9763F', 'Timber'), sw('#C9A227', 'Mustard'), sw('#2B2B2B', 'Black'))}
<p>Want more drama? The same idea in a dark, jewel-toned scheme, with a gold-leaf arch and deep teal seating, turns a small nook into the most memorable corner of the house.</p>
${palette(sw('#22443F', 'Teal'), sw('#C65D3B', 'Rust'), sw('#C9A227', 'Gold leaf'), sw('#1C1C1C', 'Near black'))}

<h2>How to choose with confidence</h2>
<ol>
<li><strong>Pick one colour you love.</strong> Build everything else to support it.</li>
<li><strong>Choose your mood:</strong> light and airy, dark and cosy, or a mix.</li>
<li><strong>Set a neutral base</strong> for walls and big furniture, usually 60% of the room.</li>
<li><strong>Add a secondary tone</strong> on sofas, curtains or cabinets, about 30%.</li>
<li><strong>Finish with your accent</strong> in the last 10%, on easy-to-change items.</li>
<li><strong>Repeat each colour three times</strong> around the room so it looks planned.</li>
<li><strong>Test large samples</strong> on the actual wall and look at them morning and night before you commit.</li>
</ol>
<p>Texture matters as much as colour. Fluted and stone-effect wall panels, marble sheets, rattan and wood all read as warm, layered colour even when the palette is simple. That is how these sample rooms feel rich without using many colours at all.</p>
`;

const NIGERIA = `<h2>In Nigeria</h2>
<p>Strong Nigerian daylight makes colours read lighter and brighter than they do on a screen or a small chip, so always test a large sample on the wall and check it in the afternoon glare as well as under your bulbs at night. Pale, warm neutrals help rooms feel cooler in the heat, while deep colours suit air-conditioned media rooms and bars. For humidity and harmattan dust, wipe-clean finishes such as marble-effect sheets, PVC and WPC panels keep your colours looking fresh with far less upkeep than paint.</p>`;

const CTA = `<h2>Related guides</h2>
<ul>
<li><a href="/articles/fluted-wall-panels-how-to-style-light-and-install-them">Fluted wall panels: how to style and light them</a></li>
<li><a href="/articles/wallpaper-ideas-how-to-choose-style-and-apply-wallpaper">Wallpaper ideas for every room</a></li>
<li><a href="/articles/ceiling-and-lighting-ideas-to-lift-any-room">Ceiling and lighting ideas to lift any room</a></li>
</ul>
<p>Ready to bring your colour scheme to life? <a href="/shop">Shop wall panels, marble sheets and decor</a>, try our <a href="/calculator">wall panel calculator</a>, or <a href="/about">contact Nasuru Interiors</a> for a free quote.</p>`;

async function main() {
  console.log('Seeding the colour theming article...');

  const catIds: Record<string, string> = {};
  for (const name of CATEGORIES) {
    const slug = slugify(name);
    const rows = await sql`
      INSERT INTO public.categories (name, slug, description)
      VALUES (${name}, ${slug}, ${'Buying tips, styling advice and care guides for interior finishes.'})
      ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
      RETURNING id`;
    catIds[name] = rows[0].id as string;
  }

  const slug = slugify(TITLE);
  const html = `${HTML}\n${NIGERIA}\n${CTA}`;
  const publishedAt = new Date().toISOString();

  const rows = await sql`
    INSERT INTO public.articles
      (slug, title, excerpt, content_html, cover_image_url, meta_title, meta_description, keywords,
       status, featured, author, reading_minutes, published_at)
    VALUES
      (${slug}, ${TITLE}, ${EXCERPT}, ${html}, ${COVER}, ${META_TITLE}, ${META_DESCRIPTION},
       ${KEYWORDS}, 'published', ${true}, 'Nasuru Interiors',
       ${estimateReadingMinutes(html)}, ${publishedAt})
    ON CONFLICT (slug) DO UPDATE SET
      title = EXCLUDED.title, excerpt = EXCLUDED.excerpt, content_html = EXCLUDED.content_html,
      cover_image_url = EXCLUDED.cover_image_url, meta_title = EXCLUDED.meta_title,
      meta_description = EXCLUDED.meta_description, keywords = EXCLUDED.keywords,
      reading_minutes = EXCLUDED.reading_minutes, featured = EXCLUDED.featured
    RETURNING id`;
  const articleId = rows[0].id as string;

  await sql`DELETE FROM public.article_categories WHERE article_id = ${articleId}`;
  for (const name of CATEGORIES) {
    await sql`
      INSERT INTO public.article_categories (article_id, category_id)
      VALUES (${articleId}, ${catIds[name]}) ON CONFLICT DO NOTHING`;
  }

  console.log(`  done: /articles/${slug}`);
}

main().catch((err) => {
  console.error('Failed to seed colour theming article:', err);
  process.exit(1);
});
