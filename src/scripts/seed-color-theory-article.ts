import { sql } from '../lib/db';
import { slugify, estimateReadingMinutes } from '../lib/slug';

/**
 * Seeds the visual "Colour Theming for Restaurants and Bars" article. Idempotent: upserts by slug.
 * Images live in the users site at /blog/color-theory/*.jpg (converted from the Basilico restaurant
 * and bar design reference). The copy speaks to what each image actually shows (a restaurant/bar)
 * and notes how the same colour principles apply at home. Re-run any time after editing the copy.
 */

const BASE = '/blog/color-theory';

// The article was first published under a home-focused slug. Remove that row so we do not
// leave an orphaned near-duplicate when the new, restaurant-focused slug is created.
const OLD_SLUG = 'colour-theming-for-your-home-a-room-by-room-guide';

const fig = (file: string, alt: string, cap: string) =>
  `<figure><img src="${BASE}/${file}" alt="${alt}" width="1300" height="1820" loading="lazy" decoding="async" /><figcaption>${cap}</figcaption></figure>`;

const sw = (hex: string, label: string) =>
  `<span class="swatch"><span style="background:${hex};"></span>${label} ${hex}</span>`;

const palette = (...items: string[]) => `<p class="palette">${items.join('')}</p>`;

const TITLE = 'Colour Theming for Restaurants and Bars: A Visual Guide';
const META_TITLE = 'Restaurant & Bar Colour Theming: A Visual Guide';
const META_DESCRIPTION =
  'A visual guide to colour theming for restaurants and bars, from the dining room and bar to lounges, booths and terraces, with ideas that work at home too.';
const EXCERPT =
  'How to build a colour scheme for a restaurant or bar, space by space, from the dining room and bar to lounges, booths, restrooms and terraces, with ideas that work at home too.';
const KEYWORDS = [
  'restaurant interior design',
  'restaurant colour scheme',
  'bar interior design',
  'restaurant decor ideas',
  'hospitality interior design',
  'dining room colours',
  'bar lighting ideas',
  'restaurant colour scheme ideas',
  'home colour scheme',
  'interior colour ideas',
  'light and dark interiors',
  'restaurant design Nigeria',
  'Lagos',
];
const COVER = `${BASE}/11-cover-gold-teal-orange.jpg`;
const CATEGORIES = ['Decor Guides'];

const HTML = `
<p>In a restaurant or a bar, colour does a job before the food ever arrives. It sets the mood at the door, guides people to the bar, makes a dining room feel warm or dramatic, and photographs well enough to pull in the next table. Get the scheme right and a space feels considered and expensive. Get it wrong and even a big fit-out budget looks flat. This guide shows you how to build a colour scheme for a hospitality space, one area at a time, and how to choose between a light, a dark or a mixed theme.</p>
<p>The photographs below are from a restaurant and bar design reference. Each one shows a real part of a venue, so you can see how colours, materials and lighting behave together. At the end of each idea we note how the same principle works at home, because the rules do not change when you move from a dining room to your own sitting room.</p>

<h2>Start with one signature colour</h2>
<p>Every strong venue has a colour you remember it by. A deep teal, a warm terracotta, a soft sage, a mustard yellow. That single colour becomes the heart of the scheme and ties the brand together, from the entrance to the menus. Everything else is built to support it.</p>
<p>The easiest way to keep a space from looking busy is the <strong>60-30-10 rule</strong>. About 60% is a main colour, usually a calm neutral on the walls and large surfaces. About 30% is a secondary colour on seating, panelling or joinery. The last 10% is your signature colour, used as the accent that gives the room its personality.</p>
${fig('05-accent-mustard.jpg', 'Restaurant dining area with warm neutral walls, natural wood and mustard cane chairs as the accent colour', 'In this dining area one signature colour, mustard, carries the whole space because the walls and floor stay neutral. The accent lives on the chairs and screens, roughly the 10% in the 60-30-10 rule. At home, the same trick works in a dining room or sitting room.')}
${palette(sw('#E7DED0', 'Sand base'), sw('#C9A227', 'Mustard accent'), sw('#6B4A2F', 'Warm wood'), sw('#2B2B2B', 'Black line'))}
<p>If your signature colour is bold, keep the rest of the space quiet so it reads as a deliberate choice, not an accident. One strong accent, repeated, beats five competing colours.</p>

<h2>Light, dark, or a mix?</h2>
<p>Once you have a signature colour, decide on the overall mood. This is the single biggest decision in a scheme, and all three options can look beautiful. Mood usually follows the hour the venue is busiest: bright and airy for a breakfast and lunch spot, dark and intimate for an evening restaurant or cocktail bar.</p>

<h3>Light themes feel open and welcoming</h3>
<p>Light schemes use sand, cream, soft greige and pale stone. They make a space feel bigger and brighter, flatter daytime trade and suit hot climates because pale surfaces feel cooler. Add warmth with natural wood, rattan and plants so the room never feels cold or clinical.</p>
${fig('04-light-warm-plaster.jpg', 'Warm white arched restaurant corridor in textured plaster with soft hidden lighting and a cactus planter', 'A light entrance corridor in textured plaster. In a venue this sets a calm first impression; at home the same warm-white, layered-neutral approach opens up a hallway or a small room.')}
${palette(sw('#EDE6D8', 'Warm white'), sw('#D8C7B0', 'Sand'), sw('#BFAE95', 'Greige'), sw('#3E6B3A', 'Plant green'))}

<h3>Dark themes feel cosy and dramatic</h3>
<p>Dark schemes use charcoal, deep green, navy and chocolate wood. They wrap a room in atmosphere and make lighting, art and metallics glow, which is why they suit evening dining and bars. Keep enough warm light sources so the room feels moody, not gloomy.</p>
${fig('12-dark-drama.jpg', 'Dramatic restaurant dining room with dark walls, a slatted walnut ceiling, gold-lined pendants and gold arches', 'A dark dining room where warm wood, brass and gold glow against charcoal. Dramatic for a restaurant, and just as effective in a home dining room or media room. Strong, warm lighting stops a dark scheme from feeling heavy.')}
${palette(sw('#262523', 'Charcoal'), sw('#6B4A2F', 'Walnut'), sw('#C9A227', 'Brass glow'), sw('#B5543A', 'Terracotta'))}

<h3>A mix gives you contrast</h3>
<p>Most of the best spaces are a mix: a light base with dark anchors, or a dark base with light relief. High contrast, such as black against white, feels crisp and modern. Soft contrast, such as greige against sage, feels gentle and timeless. If you are unsure, start light on the walls and bring the dark in on the floor, the joinery or one feature wall.</p>
${fig('09-mix-black-white.jpg', 'Restaurant terrace with a bold black and white chevron marble floor, dark ceiling and trailing yellow flowers', 'High contrast done well: a black and white chevron floor, a dark ceiling and a single warm accent in the hanging flowers. Pattern adds energy without extra colours. Use the same idea on a home patio, entryway or kitchen floor.')}
${palette(sw('#F2F1EC', 'Marble white'), sw('#1C1C1C', 'Graphite'), sw('#C9A227', 'Yellow accent'), sw('#3E6B3A', 'Greenery'))}

<h2>Space by space</h2>
<p>Your signature colour and chosen mood should run through the whole venue, shifting slightly to suit what each area is for. Here is how to think about each one, with the home equivalent alongside.</p>

<h3>The dining room</h3>
<p>The dining room is where guests spend the most time, so colour has to look good under both daylight and evening lighting. Warm wood, stone-effect surfaces and a marble-look tabletop hide heavy use and photograph well. Black or brass details give a crisp line against pale surfaces. Keep bold colour to small, swappable things like chairs and table styling.</p>
${fig('13-kitchen-wood-marble.jpg', 'Restaurant dining with a wood-block feature wall, marble-topped tables, brass bases and grey chairs', 'A dining palette of warm wood, marble, brass and charcoal. Hard-wearing surfaces in warm tones stay smart with heavy use, which is exactly why they also suit a busy family kitchen or dining room at home.')}
${palette(sw('#A9763F', 'Warm wood'), sw('#F2F1EC', 'Marble'), sw('#C9A227', 'Brass'), sw('#262523', 'Charcoal'))}

<h3>Lounge and banquette seating</h3>
<p>Waiting areas and lounge zones should feel relaxed and tactile. A neutral base keeps them flexible, while texture, such as a fluted feature wall, a ribbed sofa or a stone-effect panel, adds the richness that flat paint cannot. Bring the accent colour in through cushions, upholstery or a single statement chair.</p>
${fig('01-sitting-room-warm-neutral.jpg', 'Restaurant lounge seating with a ribbed grey-green sofa, rattan pendant, tall plants and a stone-textured wall', 'A lounge area with a ribbed grey-green sofa, natural rattan and a textured wall. Calm and tactile for a waiting or lounge zone, and an easy formula for a home sitting room.')}
${palette(sw('#8A9A7B', 'Sage sofa'), sw('#E7DED0', 'Sand wall'), sw('#C8A86B', 'Rattan'), sw('#2B2B2B', 'Black frame'))}
<p>Prefer something softer and greener? The same layout in a cooler sage reads more relaxed and garden-like, which is easy to live with all day, whether in a cafe banquette or a home sitting room.</p>
${fig('07-sitting-room-sage.jpg', 'Open restaurant lounge with sage green banquette seating, rattan globe pendants, cane chairs and plants', 'Sage green banquette seating paired with cane, rattan and plenty of plants feels fresh rather than loud. One of the easiest colours to live with in a dining space, and equally relaxing at home.')}
${palette(sw('#9DA488', 'Sage'), sw('#D9B877', 'Cane'), sw('#EDE6D8', 'Cream'), sw('#3E6B3A', 'Plant'))}

<h3>The bar</h3>
<p>The bar is where you can go all in. Backlit shelves, a textured stone wall and warm metals make bottles and glasses glow. Mustard or straw seating adds a cheerful pop, while black frames and a timber counter keep it grounded. Dark, warm and glowing is the classic bar recipe.</p>
${fig('02-bar-sand-mustard.jpg', 'Bar with arched backlit stone shelves, a timber counter and mustard rattan bar stools', 'Backlit arched shelving, a warm timber counter and mustard stools make this bar feel inviting. Lighting behind the bottles is what sells the look. The same backlit-shelf idea makes a home bar or display wall glow.')}
${palette(sw('#E3D9C7', 'Stone'), sw('#A9763F', 'Timber'), sw('#C9A227', 'Mustard'), sw('#2B2B2B', 'Black'))}
<p>Want more drama? Take the same bar recipe into a dark, jewel-toned scheme with a gold-leaf arch and deep teal seating, and a small corner becomes the most memorable part of the venue.</p>
${fig('10-bar-dark-contrast.jpg', 'Moody outdoor bar corner with dark rope stools, pale marble tops, timber decking and warm hidden lighting', 'A moody outdoor bar and lounge with dark stools, pale marble and warm hidden lighting. Dark, warm and glowing works indoors or out, and scales down to a home terrace bar.')}
${palette(sw('#22443F', 'Teal'), sw('#C65D3B', 'Rust'), sw('#C9A227', 'Gold leaf'), sw('#1C1C1C', 'Near black'))}

<h3>Booths and quiet corners</h3>
<p>Intimate booths and private corners are about comfort and a little romance, so lean towards calm, low-contrast colours: soft sage, warm greige, dusty blue or gentle terracotta. Matte finishes feel softer than gloss here, and warm, low lighting matters more than the paint.</p>
${fig('03-bedroom-calm-neutral.jpg', 'Quiet restaurant nook with a cream ribbed bench, cane chairs, a cactus wall niche and soft neutral tones', 'A restful, low-contrast palette of cream, cane and soft green. Perfect for an intimate booth in a restaurant, and the same gentle scheme that makes a home reading nook or bedroom easy to relax in.')}
${palette(sw('#E8DFCF', 'Cream'), sw('#C9B182', 'Cane'), sw('#8A9A7B', 'Soft green'), sw('#5A6878', 'Slate'))}

<h3>Back bar and display shelving</h3>
<p>Display shelving, whether a back bar, a retail wall or a chef's showcase, is about showing off what is on it, so the colour should recede and the lighting should do the work. Keep the shelving and surround in a warm neutral or a soft dark, then add hidden LED strips along the shelves. A single warm wood or stone tone keeps everything feeling considered.</p>
${fig('06-closet-backlit-shelving.jpg', 'Backlit stone-textured display shelving with ceramics and a single blue label as the only strong colour', 'Warm stone, wood shelves and soft lighting stay neutral so one small blue accent carries real weight. This back-bar and display styling translates straight to home wardrobe shelving and open joinery.')}
${palette(sw('#E3D9C7', 'Warm plaster'), sw('#9B8463', 'Wood shelf'), sw('#2F5D8C', 'Blue accent'), sw('#F2F1EC', 'Ceramic white'))}

<h3>Restrooms</h3>
<p>Restrooms are small, so they are the perfect place to be a little braver, or to go full spa-calm. Guests notice them, and a considered one signals a well-run venue. Warm microcement, stone basins and a live-edge wood shelf give a natural, high-end feel without tiles everywhere. A marble-effect wall sheet is a practical, waterproof way to add pattern, and black taps with a round backlit mirror finish the look.</p>
${fig('08-bathroom-beige-wood.jpg', 'Restaurant restroom with warm beige walls, a live-edge wood vanity, a stone vessel basin and a round backlit mirror', 'A warm, spa-like restroom in beige microcement with a live-edge wood shelf, a stone basin and a terracotta accent. A guest-ready look for a venue that scales straight down to a home powder room or bathroom.')}
${palette(sw('#D9C7AE', 'Warm beige'), sw('#8A5A3B', 'Wood shelf'), sw('#B5543A', 'Terracotta'), sw('#2B2B2B', 'Black tap'))}

<h2>How to choose with confidence</h2>
<ol>
<li><strong>Pick one signature colour.</strong> Build everything else to support it, and let it tie in with the brand.</li>
<li><strong>Choose your mood:</strong> light and airy, dark and cosy, or a mix, guided by when you are busiest.</li>
<li><strong>Set a neutral base</strong> for walls and large surfaces, usually 60% of the space.</li>
<li><strong>Add a secondary tone</strong> on seating, panelling or joinery, about 30%.</li>
<li><strong>Finish with your accent</strong> in the last 10%, on easy-to-change items.</li>
<li><strong>Repeat each colour three times</strong> around the space so it looks planned.</li>
<li><strong>Test large samples</strong> on the actual wall and look at them under daylight and your evening lighting before you commit.</li>
</ol>
<p>Texture matters as much as colour. Fluted and stone-effect wall panels, marble sheets, rattan and wood all read as warm, layered colour even when the palette is simple. That is how these sample spaces feel rich without using many colours at all, and the same holds true at home.</p>
`;

const NIGERIA = `<h2>In Nigeria</h2>
<p>Strong Nigerian daylight makes colours read lighter and brighter than they do on a screen or a small chip, so always test a large sample on the wall and check it in the afternoon glare as well as under your bulbs at night. For restaurants and bars, pale warm neutrals help a daytime dining room feel cooler, while deep colours suit air-conditioned evening spaces and cocktail bars. In both venues and homes, humidity and harmattan dust make wipe-clean finishes such as marble-effect sheets, PVC and WPC panels a smart choice: they keep your colours looking fresh with far less upkeep than paint, and they stand up to heavy footfall.</p>`;

const CTA = `<h2>Related guides</h2>
<ul>
<li><a href="/articles/fluted-wall-panels-how-to-style-light-and-install-them">Fluted wall panels: how to style and light them</a></li>
<li><a href="/articles/wallpaper-ideas-how-to-choose-style-and-apply-wallpaper">Wallpaper ideas for every room</a></li>
<li><a href="/articles/ceiling-and-lighting-ideas-to-lift-any-room">Ceiling and lighting ideas to lift any room</a></li>
</ul>
<p>Fitting out a restaurant, a bar or your own home? <a href="/shop">Shop wall panels, marble sheets and decor</a>, try our <a href="/calculator">wall panel calculator</a>, or <a href="/about">contact Nasuru Interiors</a> for a free quote on design, supply and installation.</p>`;

async function main() {
  console.log('Seeding the restaurant and bar colour theming article...');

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

  // Remove the earlier home-focused slug so it does not linger as a near-duplicate.
  if (OLD_SLUG !== slug) {
    const old = await sql`SELECT id FROM public.articles WHERE slug = ${OLD_SLUG}`;
    if (old.length) {
      const oldId = old[0].id as string;
      await sql`DELETE FROM public.article_categories WHERE article_id = ${oldId}`;
      await sql`DELETE FROM public.articles WHERE id = ${oldId}`;
      console.log(`  removed old slug: ${OLD_SLUG}`);
    }
  }

  console.log(`  done: /articles/${slug}`);
}

main().catch((err) => {
  console.error('Failed to seed colour theming article:', err);
  process.exit(1);
});
