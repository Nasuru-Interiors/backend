import { sql } from '../lib/db';

/**
 * Adds the admin-configurable contact person to site_settings:
 *   - contact_name  (e.g. the person customers should ask for)
 *   - contact_phone (their direct line, shown in the hero)
 *
 * Idempotent: safe to run more than once. Both default to an empty string, so
 * the hero contact block simply falls back to the business phone until the
 * admin fills them in. No personal data is stored here; the values are entered
 * and edited from the admin Settings page.
 */
async function addSiteContactPerson() {
  console.log('Adding contact_name / contact_phone columns to site_settings...');

  await sql`
    ALTER TABLE public.site_settings
      ADD COLUMN IF NOT EXISTS contact_name TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS contact_phone TEXT NOT NULL DEFAULT '';
  `;

  console.log('Contact person columns added successfully!');
}

if (require.main === module) {
  addSiteContactPerson()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

export { addSiteContactPerson };
