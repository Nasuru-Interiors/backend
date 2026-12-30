import { Router, Response, NextFunction } from 'express';
import { sql } from '../lib/db';
import { buildUploadSignature, destroyAsset } from '../lib/cloudinary';
import { requireAdmin, AuthedRequest } from '../middleware/auth';
import { slugify, estimateReadingMinutes } from '../lib/slug';
import { sanitizeRichText } from '../lib/sanitize';
import { mediaLimiter } from '../middleware/rateLimit';
import { triggerWebhooks } from '../lib/webhook';
import { mapProductRecord } from '../lib/products';
import { ensureCatalogProductsForLineItems } from '../lib/catalog-sync';
import {
  calculateBillingTotals,
  createCompanySnapshot,
  formatDocumentNumber,
  mapBillingCustomer,
  mapBillingDocument,
  mapBillingPayment,
  mapBillingSettings,
  DEFAULT_INVOICE_PREFIX,
  DEFAULT_QUOTATION_PREFIX,
  DEFAULT_NUMBER_FORMAT,
} from '../lib/billing';
import { HttpError } from '../middleware/error';
import {
  articleSchema,
  productSchema,
  billingCustomerSchema,
  billingDocumentSchema,
  billingSettingsSchema,
  billingPaymentSchema,
  billingStatusSchema,
  heroSchema,
  siteSettingsSchema,
  carouselSchema,
  carouselUpdateSchema,
  reorderSchema,
  aboutSchema,
  categorySchema,
  mediaSignSchema,
  mediaDestroySchema,
} from '../validation/schemas';

const router = Router();
router.use(requireAdmin);

const wrap =
  (fn: (req: AuthedRequest, res: Response) => Promise<void>) =>
  (req: AuthedRequest, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

async function assertBillingCustomerExists(customerId: string | null): Promise<void> {
  if (!customerId) return;
  const rows = await sql`
    SELECT id FROM public.billing_customers
    WHERE id = ${customerId}
    LIMIT 1
  `;
  if (!rows.length) throw new HttpError(400, 'The selected customer no longer exists. Choose another customer.');
}

function productImagePublicIds(row: Record<string, unknown>): Set<string> {
  const publicIds = new Set<string>();
  if (typeof row.image_public_id === 'string') publicIds.add(row.image_public_id);

  const gallery = typeof row.gallery_images === 'string'
    ? JSON.parse(row.gallery_images)
    : row.gallery_images;
  if (gallery === undefined || gallery === null) return publicIds;
  if (!Array.isArray(gallery)) throw new Error('Invalid product gallery images in database.');

  for (const image of gallery) {
    if (image && typeof image === 'object' && typeof image.publicId === 'string') {
      publicIds.add(image.publicId);
    }
  }
  return publicIds;
}

// ---------------------------------------------------------------------
// Media (Cloudinary)
// ---------------------------------------------------------------------
router.post(
  '/media/sign',
  mediaLimiter,
  wrap(async (req, res) => {
    const { folder } = mediaSignSchema.parse(req.body);
    res.json(buildUploadSignature(folder));
  }),
);

router.delete(
  '/media',
  wrap(async (req, res) => {
    const { public_id } = mediaDestroySchema.parse(req.body);
    await destroyAsset(public_id);
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------
// Dashboard stats
// ---------------------------------------------------------------------
router.get(
  '/stats',
  wrap(async (_req, res) => {
    const [articlesCount, publishedCount, carouselCount, categoriesCount] = await Promise.all([
      sql`SELECT count(*)::int as count FROM public.articles`,
      sql`SELECT count(*)::int as count FROM public.articles WHERE status = 'published'`,
      sql`SELECT count(*)::int as count FROM public.carousel_images`,
      sql`SELECT count(*)::int as count FROM public.categories`,
    ]);

    const articles = articlesCount[0]?.count ?? 0;
    const published = publishedCount[0]?.count ?? 0;
    const carousel = carouselCount[0]?.count ?? 0;
    const categories = categoriesCount[0]?.count ?? 0;

    res.json({
      articles,
      published,
      drafts: articles - published,
      carousel,
      categories,
    });
  }),
);

// ---------------------------------------------------------------------
// Articles CRUD
// ---------------------------------------------------------------------
router.get(
  '/articles',
  wrap(async (_req, res) => {
    const rows = await sql`
      SELECT id, slug, title, status, featured, published_at, updated_at, cover_image_url
      FROM public.articles
      ORDER BY updated_at DESC
    `;
    res.json(rows ?? []);
  }),
);

router.get(
  '/articles/:id',
  wrap(async (req, res) => {
    const articleRows = await sql`
      SELECT * FROM public.articles
      WHERE id = ${req.params.id}
      LIMIT 1
    `;

    if (!articleRows.length) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }

    const catRows = await sql`
      SELECT category_id FROM public.article_categories
      WHERE article_id = ${req.params.id}
    `;

    res.json({
      ...articleRows[0],
      article_categories: catRows.map((c) => ({ category_id: String(c.category_id) })),
    });
  }),
);

async function setArticleCategories(articleId: string, categoryIds: string[]) {
  await sql`DELETE FROM public.article_categories WHERE article_id = ${articleId}`;
  if (categoryIds.length) {
    for (const catId of categoryIds) {
      await sql`
        INSERT INTO public.article_categories (article_id, category_id)
        VALUES (${articleId}, ${catId})
      `;
    }
  }
}

router.post(
  '/articles',
  wrap(async (req, res) => {
    const body = articleSchema.parse(req.body);
    const slug = slugify(body.slug || body.title);
    const content = sanitizeRichText(body.content_html);

    const publishedAt = body.status === 'published' ? new Date().toISOString() : null;
    const readingMinutes = estimateReadingMinutes(content);

    const inserted = await sql`
      INSERT INTO public.articles (
        title, slug, excerpt, content_html, cover_image_url, cover_public_id,
        meta_title, meta_description, keywords, status, featured, author,
        reading_minutes, published_at
      ) VALUES (
        ${body.title}, ${slug}, ${body.excerpt}, ${content}, ${body.cover_image_url ?? null},
        ${body.cover_public_id ?? null}, ${body.meta_title}, ${body.meta_description},
        ${body.keywords}, ${body.status}, ${body.featured}, ${body.author || 'Nasuru Interiors'},
        ${readingMinutes}, ${publishedAt}
      )
      RETURNING *
    `;

    const data = inserted[0];
    await setArticleCategories(String(data.id), body.category_ids);

    // Trigger webhooks
    const eventType = body.status === 'published' ? 'article.published' : 'article.created';
    await triggerWebhooks(eventType as any, { ...data, category_ids: body.category_ids });

    res.status(201).json(data);
  }),
);

router.put(
  '/articles/:id',
  wrap(async (req, res) => {
    const body = articleSchema.parse(req.body);

    const existingRows = await sql`
      SELECT status, published_at FROM public.articles
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    const existing = existingRows[0];

    const slug = slugify(body.slug || body.title);
    const content = sanitizeRichText(body.content_html);
    const becomingPublished = body.status === 'published';
    const wasPublished = existing?.status === 'published';
    const becomingUnpublished = !becomingPublished && wasPublished;
    const publishedAt =
      becomingPublished && !existing?.published_at
        ? new Date().toISOString()
        : becomingPublished
        ? existing.published_at
        : null;

    const updated = await sql`
      UPDATE public.articles SET
        title = ${body.title},
        slug = ${slug},
        excerpt = ${body.excerpt},
        content_html = ${content},
        cover_image_url = ${body.cover_image_url ?? null},
        cover_public_id = ${body.cover_public_id ?? null},
        meta_title = ${body.meta_title},
        meta_description = ${body.meta_description},
        keywords = ${body.keywords},
        status = ${body.status},
        featured = ${body.featured},
        author = ${body.author || 'Nasuru Interiors'},
        reading_minutes = ${estimateReadingMinutes(content)},
        published_at = ${publishedAt},
        updated_at = NOW()
      WHERE id = ${req.params.id}
      RETURNING *
    `;

    if (!updated.length) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }

    const data = updated[0];
    await setArticleCategories(String(data.id), body.category_ids);

    // Trigger webhooks
    let eventType: 'article.updated' | 'article.published' | 'article.unpublished' = 'article.updated';
    if (becomingPublished && !wasPublished) eventType = 'article.published';
    else if (becomingUnpublished) eventType = 'article.unpublished';
    await triggerWebhooks(eventType as any, { ...data, category_ids: body.category_ids });

    res.json(data);
  }),
);

router.delete(
  '/articles/:id',
  wrap(async (req, res) => {
    const existingRows = await sql`
      SELECT cover_public_id FROM public.articles
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (existing?.cover_public_id) {
      await destroyAsset(String(existing.cover_public_id));
    }

    const deletedArticle = { id: req.params.id };
    await sql`DELETE FROM public.articles WHERE id = ${req.params.id}`;

    // Trigger webhook
    await triggerWebhooks('article.deleted' as any, deletedArticle);

    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------
router.get(
  '/products',
  wrap(async (_req, res) => {
    const rows = await sql`
      SELECT * FROM public.products
      ORDER BY sort_order ASC, name ASC
    `;
    res.json(rows.map(mapProductRecord));
  }),
);

router.get(
  '/products/:id',
  wrap(async (req, res) => {
    const rows = await sql`
      SELECT * FROM public.products
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    if (!rows.length) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json(mapProductRecord(rows[0]));
  }),
);

router.post(
  '/products',
  wrap(async (req, res) => {
    const body = productSchema.parse(req.body);
    const id = slugify(`${body.name}-${body.size}`);
    if (!id) {
      res.status(400).json({ error: 'Product name and size must create a valid product ID.' });
      return;
    }

    const inserted = await sql`
      INSERT INTO public.products (
        id, name, size, width_m, length_m, kind, price, unit_name, material, origin,
        thickness_mm, guide, image_url, image_public_id, image_alt, gallery_images,
        installation_videos, specifications, description,
        active, featured, sort_order
      ) VALUES (
        ${id}, ${body.name}, ${body.size}, ${body.width}, ${body.length}, ${body.kind},
        ${body.price ?? null}, ${body.unitName}, ${body.material ?? null}, ${body.origin ?? null},
        ${body.thicknessMm ?? null}, ${body.guide ?? null}, ${body.imageUrl ?? null},
        ${body.imagePublicId ?? null}, ${body.imageAlt},
        ${JSON.stringify(body.galleryImages)}::jsonb,
        ${JSON.stringify(body.installationVideos)}::jsonb,
        ${JSON.stringify(body.specifications)}::jsonb,
        ${body.description},
        ${body.active}, ${body.featured}, ${body.sortOrder}
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING *
    `;

    if (!inserted.length) {
      res.status(409).json({ error: 'A product with this name and size already exists.' });
      return;
    }

    res.status(201).json(mapProductRecord(inserted[0]));
  }),
);

router.put(
  '/products/:id',
  wrap(async (req, res) => {
    const body = productSchema.parse(req.body);
    const existingRows = await sql`
      SELECT active, image_public_id, gallery_images FROM public.products
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    if (!existingRows.length) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    if (existingRows[0].active && !body.active) {
      const activeRows = await sql`
        SELECT count(*)::int AS count FROM public.products
        WHERE active = true AND id <> ${req.params.id}
      `;
      if (Number(activeRows[0]?.count ?? 0) === 0) {
        res.status(409).json({ error: 'At least one product must remain active in the public catalog.' });
        return;
      }
    }

    const updated = await sql`
      UPDATE public.products SET
        name = ${body.name},
        size = ${body.size},
        width_m = ${body.width},
        length_m = ${body.length},
        kind = ${body.kind},
        price = ${body.price ?? null},
        unit_name = ${body.unitName},
        material = ${body.material ?? null},
        origin = ${body.origin ?? null},
        thickness_mm = ${body.thicknessMm ?? null},
        guide = ${body.guide ?? null},
        image_url = ${body.imageUrl ?? null},
        image_public_id = ${body.imagePublicId ?? null},
        image_alt = ${body.imageAlt},
        gallery_images = ${JSON.stringify(body.galleryImages)}::jsonb,
        installation_videos = ${JSON.stringify(body.installationVideos)}::jsonb,
        specifications = ${JSON.stringify(body.specifications)}::jsonb,
        description = ${body.description},
        active = ${body.active},
        featured = ${body.featured},
        sort_order = ${body.sortOrder}
      WHERE id = ${req.params.id}
      RETURNING *
    `;

    if (!updated.length) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const retainedPublicIds = new Set<string>(
      body.galleryImages.flatMap((image) => image.publicId ? [image.publicId] : []),
    );
    if (body.imagePublicId) retainedPublicIds.add(body.imagePublicId);
    for (const publicId of productImagePublicIds(existingRows[0])) {
      if (!retainedPublicIds.has(publicId)) await destroyAsset(publicId);
    }
    res.json(mapProductRecord(updated[0]));
  }),
);

router.delete(
  '/products/:id',
  wrap(async (req, res) => {
    const existingRows = await sql`
      SELECT active, image_public_id, gallery_images FROM public.products
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    if (existing.active) {
      const activeRows = await sql`
        SELECT count(*)::int AS count FROM public.products
        WHERE active = true AND id <> ${req.params.id}
      `;
      if (Number(activeRows[0]?.count ?? 0) === 0) {
        res.status(409).json({ error: 'At least one product must remain active in the public catalog.' });
        return;
      }
    }

    for (const publicId of productImagePublicIds(existing)) await destroyAsset(publicId);
    await sql`DELETE FROM public.products WHERE id = ${req.params.id}`;
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------
// Invoices and quotations
// ---------------------------------------------------------------------
router.get(
  '/billing-customers',
  wrap(async (_req, res) => {
    const rows = await sql`
      SELECT * FROM public.billing_customers
      ORDER BY lower(name) ASC, created_at DESC
      LIMIT 500
    `;
    res.json(rows.map(mapBillingCustomer));
  }),
);

router.post(
  '/billing-customers',
  wrap(async (req, res) => {
    const body = billingCustomerSchema.parse(req.body);
    const inserted = await sql`
      INSERT INTO public.billing_customers (name, email, phone, tax_id, address)
      VALUES (${body.name}, ${body.email ?? null}, ${body.phone ?? null}, ${body.taxId}, ${body.address})
      ON CONFLICT DO NOTHING
      RETURNING *
    `;
    if (inserted.length) {
      res.status(201).json(mapBillingCustomer(inserted[0]));
      return;
    }

    const existing = await sql`
      SELECT * FROM public.billing_customers
      WHERE lower(trim(name)) = lower(trim(${body.name}))
        AND coalesce(lower(trim(email)), '') = coalesce(lower(trim(${body.email ?? null})), '')
        AND coalesce(trim(phone), '') = coalesce(trim(${body.phone ?? null}), '')
      LIMIT 1
    `;
    if (!existing.length) {
      throw new HttpError(409, 'This customer could not be added because their details conflict with an existing record.');
    }
    res.json(mapBillingCustomer(existing[0]));
  }),
);

router.get(
  '/billing-settings',
  wrap(async (_req, res) => {
    const rows = await sql`SELECT * FROM public.billing_settings WHERE id = 1 LIMIT 1`;
    res.json(mapBillingSettings(rows[0]));
  }),
);

router.put(
  '/billing-settings',
  wrap(async (req, res) => {
    const body = billingSettingsSchema.parse(req.body);
    const rows = await sql`
      UPDATE public.billing_settings SET
        tax_identifier = ${body.taxIdentifier},
        default_tax_rate = ${body.defaultTaxRate},
        default_due_days = ${body.defaultDueDays},
        default_quote_validity_days = ${body.defaultQuoteValidityDays},
        payment_instructions = ${body.paymentInstructions},
        default_terms = ${body.defaultTerms},
        invoice_prefix = ${body.invoicePrefix},
        quotation_prefix = ${body.quotationPrefix},
        number_format = ${body.numberFormat}
      WHERE id = 1
      RETURNING *
    `;
    if (!rows.length) throw new HttpError(500, 'Invoice settings are not initialized.');
    res.json(mapBillingSettings(rows[0]));
  }),
);

router.get(
  '/billing-documents',
  wrap(async (req, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type : null;
    if (type !== null && type !== 'invoice' && type !== 'quotation') {
      throw new HttpError(400, 'Document type must be invoice or quotation.');
    }

    const rows = await sql`
      SELECT * FROM public.billing_documents
      WHERE (${type}::text IS NULL OR document_type = ${type})
      ORDER BY issue_date DESC, created_at DESC
      LIMIT 500
    `;
    res.json(rows.map((row) => mapBillingDocument(row)));
  }),
);

router.get(
  '/billing-documents/:id',
  wrap(async (req, res) => {
    const rows = await sql`
      SELECT * FROM public.billing_documents
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    if (!rows.length) throw new HttpError(404, 'Invoice or quotation not found.');

    const paymentRows = await sql`
      SELECT * FROM public.billing_payments
      WHERE document_id = ${req.params.id}
      ORDER BY payment_date ASC, created_at ASC
    `;
    res.json(mapBillingDocument(rows[0], paymentRows.map(mapBillingPayment)));
  }),
);

router.post(
  '/billing-documents',
  wrap(async (req, res) => {
    const body = billingDocumentSchema.parse(req.body);
    await assertBillingCustomerExists(body.customerId);
    const totals = calculateBillingTotals(
      body.lineItems,
      body.discountType,
      body.discountValue,
      body.shippingAmount,
      body.taxRate,
    );
    const { items: lineItems } = await ensureCatalogProductsForLineItems(sql, totals.lineItems);
    const [companyRows, billingRows, sequenceRows] = await Promise.all([
      sql`
        SELECT business_name, logo_url, phone, whatsapp, email, address, city, state, country
        FROM public.site_settings
        WHERE id = 1
        LIMIT 1
      `,
      // SELECT * so the request still works if the numbering columns have not
      // been migrated yet; the prefix/format then fall back to defaults below.
      sql`SELECT * FROM public.billing_settings WHERE id = 1 LIMIT 1`,
      sql`SELECT nextval('public.billing_document_number_seq') AS sequence`,
    ]);

    const company = createCompanySnapshot(companyRows[0]);
    const taxIdentifier = String(billingRows[0]?.tax_identifier ?? '');
    const prefix = String(
      (body.documentType === 'invoice' ? billingRows[0]?.invoice_prefix : billingRows[0]?.quotation_prefix) ||
        (body.documentType === 'invoice' ? DEFAULT_INVOICE_PREFIX : DEFAULT_QUOTATION_PREFIX),
    );
    const documentNumber = formatDocumentNumber({
      format: String(billingRows[0]?.number_format || DEFAULT_NUMBER_FORMAT),
      prefix,
      year: body.issueDate.slice(0, 4),
      sequence: sequenceRows[0].sequence,
    });
    const inserted = await sql`
      INSERT INTO public.billing_documents (
        document_type, document_number, status, customer_id, client_name, client_email, client_phone,
        client_tax_id, client_reference, client_address, issue_date, due_date, valid_until, currency, line_items, subtotal,
        discount_type, discount_value, discount_amount, shipping_amount, tax_label, tax_rate,
        tax_amount, total_amount, company_snapshot, company_tax_id, payment_instructions, notes, terms
      ) VALUES (
        ${body.documentType}, ${documentNumber}, 'draft', ${body.customerId},
        ${body.clientName},
        ${body.clientEmail ?? null}, ${body.clientPhone ?? null}, ${body.clientTaxId}, ${body.clientReference},
        ${body.clientAddress},
        ${body.issueDate}, ${body.dueDate ?? null}, ${body.validUntil ?? null}, 'NGN',
        ${JSON.stringify(lineItems)}::jsonb, ${totals.subtotal}, ${body.discountType},
        ${body.discountValue}, ${totals.discountAmount}, ${totals.shippingAmount}, ${body.taxLabel},
        ${body.taxRate}, ${totals.taxAmount}, ${totals.totalAmount}, ${JSON.stringify(company)}::jsonb,
        ${taxIdentifier}, ${body.paymentInstructions}, ${body.notes}, ${body.terms}
      )
      RETURNING *
    `;
    res.status(201).json(mapBillingDocument(inserted[0]));
  }),
);

router.put(
  '/billing-documents/:id',
  wrap(async (req, res) => {
    const body = billingDocumentSchema.parse(req.body);
    await assertBillingCustomerExists(body.customerId);
    const existingRows = await sql`
      SELECT document_type, status FROM public.billing_documents
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (!existing) throw new HttpError(404, 'Invoice or quotation not found.');
    if (existing.status !== 'draft') {
      throw new HttpError(409, 'Only draft invoices and quotations can be edited.');
    }
    if (existing.document_type !== body.documentType) {
      throw new HttpError(400, 'A saved document cannot change between invoice and quotation.');
    }

    const totals = calculateBillingTotals(
      body.lineItems,
      body.discountType,
      body.discountValue,
      body.shippingAmount,
      body.taxRate,
    );
    const { items: lineItems } = await ensureCatalogProductsForLineItems(sql, totals.lineItems);
    const [companyRows, billingRows] = await Promise.all([
      sql`
        SELECT business_name, logo_url, phone, whatsapp, email, address, city, state, country
        FROM public.site_settings
        WHERE id = 1
        LIMIT 1
      `,
      sql`SELECT tax_identifier FROM public.billing_settings WHERE id = 1 LIMIT 1`,
    ]);
    const updated = await sql`
      UPDATE public.billing_documents SET
        customer_id = ${body.customerId},
        client_name = ${body.clientName},
        client_email = ${body.clientEmail ?? null},
        client_phone = ${body.clientPhone ?? null},
        client_tax_id = ${body.clientTaxId},
        client_reference = ${body.clientReference},
        client_address = ${body.clientAddress},
        issue_date = ${body.issueDate},
        due_date = ${body.dueDate ?? null},
        valid_until = ${body.validUntil ?? null},
        line_items = ${JSON.stringify(lineItems)}::jsonb,
        subtotal = ${totals.subtotal},
        discount_type = ${body.discountType},
        discount_value = ${body.discountValue},
        discount_amount = ${totals.discountAmount},
        shipping_amount = ${totals.shippingAmount},
        tax_label = ${body.taxLabel},
        tax_rate = ${body.taxRate},
        tax_amount = ${totals.taxAmount},
        total_amount = ${totals.totalAmount},
        company_snapshot = ${JSON.stringify(createCompanySnapshot(companyRows[0]))}::jsonb,
        company_tax_id = ${String(billingRows[0]?.tax_identifier ?? '')},
        payment_instructions = ${body.paymentInstructions},
        notes = ${body.notes},
        terms = ${body.terms}
      WHERE id = ${req.params.id} AND status = 'draft'
      RETURNING *
    `;
    if (!updated.length) throw new HttpError(409, 'This document is no longer a draft.');
    res.json(mapBillingDocument(updated[0]));
  }),
);

router.delete(
  '/billing-documents/:id',
  wrap(async (req, res) => {
    const deleted = await sql`
      DELETE FROM public.billing_documents
      WHERE id = ${req.params.id} AND status = 'draft' AND amount_paid = 0
      RETURNING id
    `;
    if (!deleted.length) {
      const existing = await sql`
        SELECT id FROM public.billing_documents
        WHERE id = ${req.params.id}
        LIMIT 1
      `;
      if (!existing.length) throw new HttpError(404, 'Invoice or quotation not found.');
      throw new HttpError(409, 'Only unpaid draft documents can be deleted.');
    }
    res.json({ ok: true });
  }),
);

router.post(
  '/billing-documents/:id/issue',
  wrap(async (req, res) => {
    const issued = await sql`
      UPDATE public.billing_documents SET
        status = CASE
          WHEN document_type = 'invoice' AND total_amount = 0 THEN 'paid'
          ELSE 'sent'
        END
      WHERE id = ${req.params.id}
        AND status = 'draft'
        AND (document_type <> 'quotation' OR valid_until >= CURRENT_DATE)
      RETURNING *
    `;
    if (!issued.length) {
      const existing = await sql`
        SELECT id, document_type, valid_until < CURRENT_DATE AS quotation_expired
        FROM public.billing_documents WHERE id = ${req.params.id} LIMIT 1
      `;
      if (!existing.length) throw new HttpError(404, 'Invoice or quotation not found.');
      if (existing[0].document_type === 'quotation' && existing[0].quotation_expired === true) {
        throw new HttpError(409, 'This quotation has expired. Update its validity date or create a new quotation.');
      }
      throw new HttpError(409, 'Only draft documents can be issued.');
    }
    res.json(mapBillingDocument(issued[0]));
  }),
);

router.post(
  '/billing-documents/:id/convert-to-invoice',
  wrap(async (req, res) => {
    const [clockRows, settingsRows] = await Promise.all([
      sql`
        SELECT CURRENT_DATE::text AS today,
          nextval('public.billing_document_number_seq') AS sequence
      `,
      sql`SELECT * FROM public.billing_settings WHERE id = 1 LIMIT 1`,
    ]);
    const today = String(clockRows[0].today);
    const documentNumber = formatDocumentNumber({
      format: String(settingsRows[0]?.number_format || DEFAULT_NUMBER_FORMAT),
      prefix: String(settingsRows[0]?.invoice_prefix || DEFAULT_INVOICE_PREFIX),
      year: today.slice(0, 4),
      sequence: clockRows[0].sequence,
    });
    const defaultDueDays = Number(settingsRows[0]?.default_due_days ?? 14);

    const converted = await sql`
      WITH source AS (
        SELECT * FROM public.billing_documents
        WHERE id = ${req.params.id}
          AND document_type = 'quotation'
          AND status = 'accepted'
        FOR UPDATE
      ),
      invoice AS (
        INSERT INTO public.billing_documents (
          document_type, document_number, status, customer_id, client_name, client_email, client_phone,
          client_tax_id, client_reference, client_address, issue_date, due_date, valid_until, currency, line_items, subtotal,
          discount_type, discount_value, discount_amount, shipping_amount, tax_label, tax_rate,
          tax_amount, total_amount, company_snapshot, company_tax_id, payment_instructions, notes, terms
        )
        SELECT
          'invoice', ${documentNumber}, 'draft', customer_id, client_name, client_email, client_phone,
          client_tax_id, client_reference, client_address, CURRENT_DATE, CURRENT_DATE + ${defaultDueDays}::int, NULL, currency,
          line_items, subtotal, discount_type, discount_value, discount_amount, shipping_amount,
          tax_label, tax_rate, tax_amount, total_amount, company_snapshot, company_tax_id,
          payment_instructions, notes, terms
        FROM source
        RETURNING *
      ),
      marked AS (
        UPDATE public.billing_documents AS quotation
        SET status = 'converted', converted_to = invoice.id
        FROM invoice
        WHERE quotation.id = ${req.params.id}
          AND quotation.status = 'accepted'
        RETURNING quotation.id
      )
      SELECT invoice.*
      FROM invoice
      INNER JOIN marked ON true
    `;

    if (!converted.length) {
      const existing = await sql`
        SELECT id FROM public.billing_documents WHERE id = ${req.params.id} LIMIT 1
      `;
      if (!existing.length) throw new HttpError(404, 'Quotation not found.');
      throw new HttpError(409, 'Only accepted quotations can be converted to an invoice.');
    }
    res.status(201).json(mapBillingDocument(converted[0]));
  }),
);

router.post(
  '/billing-documents/:id/duplicate',
  wrap(async (req, res) => {
    const sourceRows = await sql`
      SELECT document_type FROM public.billing_documents
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    if (!sourceRows.length) throw new HttpError(404, 'Invoice or quotation not found.');
    const documentType = sourceRows[0].document_type;
    if (documentType !== 'invoice' && documentType !== 'quotation') {
      throw new HttpError(400, 'This document cannot be duplicated.');
    }

    const [companyRows, billingRows, clockRows] = await Promise.all([
      sql`
        SELECT business_name, logo_url, phone, whatsapp, email, address, city, state, country
        FROM public.site_settings
        WHERE id = 1
        LIMIT 1
      `,
      sql`SELECT * FROM public.billing_settings WHERE id = 1 LIMIT 1`,
      sql`
        SELECT CURRENT_DATE::text AS today,
          nextval('public.billing_document_number_seq') AS sequence
      `,
    ]);

    const company = createCompanySnapshot(companyRows[0]);
    const taxIdentifier = String(billingRows[0]?.tax_identifier ?? '');
    const defaultDueDays = Number(billingRows[0]?.default_due_days ?? 14);
    const validityDays = Number(billingRows[0]?.default_quote_validity_days ?? 30);
    const today = String(clockRows[0].today);
    const prefix = String(
      (documentType === 'invoice' ? billingRows[0]?.invoice_prefix : billingRows[0]?.quotation_prefix) ||
        (documentType === 'invoice' ? DEFAULT_INVOICE_PREFIX : DEFAULT_QUOTATION_PREFIX),
    );
    const documentNumber = formatDocumentNumber({
      format: String(billingRows[0]?.number_format || DEFAULT_NUMBER_FORMAT),
      prefix,
      year: today.slice(0, 4),
      sequence: clockRows[0].sequence,
    });

    // Copy the source into a fresh draft: new number, today's dates and current
    // company branding, with payments, conversion links and paid status reset.
    const duplicated = await sql`
      WITH source AS (
        SELECT * FROM public.billing_documents WHERE id = ${req.params.id} LIMIT 1
      )
      INSERT INTO public.billing_documents (
        document_type, document_number, status, customer_id, client_name, client_email, client_phone,
        client_tax_id, client_reference, client_address, issue_date, due_date, valid_until, currency, line_items, subtotal,
        discount_type, discount_value, discount_amount, shipping_amount, tax_label, tax_rate,
        tax_amount, total_amount, company_snapshot, company_tax_id, payment_instructions, notes, terms
      )
      SELECT
        document_type, ${documentNumber}, 'draft', customer_id, client_name, client_email, client_phone,
        client_tax_id, client_reference, client_address,
        ${today}::date,
        CASE WHEN document_type = 'invoice' THEN ${today}::date + ${defaultDueDays}::int ELSE NULL END,
        CASE WHEN document_type = 'quotation' THEN ${today}::date + ${validityDays}::int ELSE NULL END,
        currency, line_items, subtotal, discount_type, discount_value, discount_amount, shipping_amount,
        tax_label, tax_rate, tax_amount, total_amount, ${JSON.stringify(company)}::jsonb, ${taxIdentifier},
        payment_instructions, notes, terms
      FROM source
      RETURNING *
    `;

    if (!duplicated.length) throw new HttpError(404, 'Invoice or quotation not found.');
    res.status(201).json(mapBillingDocument(duplicated[0]));
  }),
);

router.post(
  '/billing-documents/:id/status',
  wrap(async (req, res) => {
    const { status } = billingStatusSchema.parse(req.body);
    const updated =
      status === 'void'
        ? await sql`
            UPDATE public.billing_documents SET status = 'void'
            WHERE id = ${req.params.id}
              AND document_type = 'invoice'
              AND status IN ('draft', 'sent')
              AND amount_paid = 0
            RETURNING *
          `
        : await sql`
            UPDATE public.billing_documents SET status = ${status}
            WHERE id = ${req.params.id}
              AND document_type = 'quotation'
              AND status = 'sent'
              AND (${status} <> 'accepted' OR valid_until >= CURRENT_DATE)
            RETURNING *
          `;

    if (!updated.length) {
      const existing = await sql`
        SELECT id FROM public.billing_documents WHERE id = ${req.params.id} LIMIT 1
      `;
      if (!existing.length) throw new HttpError(404, 'Invoice or quotation not found.');
      throw new HttpError(409, 'This status change is not allowed for the document.');
    }
    res.json(mapBillingDocument(updated[0]));
  }),
);

router.post(
  '/billing-documents/:id/payments',
  wrap(async (req, res) => {
    const body = billingPaymentSchema.parse(req.body);
    const inserted = await sql`
      WITH updated AS (
        UPDATE public.billing_documents SET
          amount_paid = amount_paid + ${body.amount},
          status = CASE
            WHEN amount_paid + ${body.amount} >= total_amount THEN 'paid'
            ELSE 'partially_paid'
          END
        WHERE id = ${req.params.id}
          AND document_type = 'invoice'
          AND status IN ('sent', 'partially_paid')
          AND amount_paid + ${body.amount} <= total_amount
        RETURNING id
      )
      INSERT INTO public.billing_payments (
        document_id, amount, payment_date, method, reference, note
      )
      SELECT id, ${body.amount}, ${body.paymentDate}, ${body.method}, ${body.reference}, ${body.note}
      FROM updated
      RETURNING *
    `;

    if (!inserted.length) {
      const existing = await sql`
        SELECT document_type, status, total_amount, amount_paid
        FROM public.billing_documents
        WHERE id = ${req.params.id}
        LIMIT 1
      `;
      if (!existing.length) throw new HttpError(404, 'Invoice not found.');
      if (existing[0].document_type !== 'invoice' || !['sent', 'partially_paid'].includes(String(existing[0].status))) {
        throw new HttpError(409, 'Payments can only be recorded on issued, unpaid invoices.');
      }
      throw new HttpError(409, 'Payment exceeds the invoice balance.');
    }
    res.status(201).json(mapBillingPayment(inserted[0]));
  }),
);

// ---------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------
router.get(
  '/hero',
  wrap(async (_req, res) => {
    const rows = await sql`SELECT * FROM public.hero_settings WHERE id = 1 LIMIT 1`;
    const hero = rows[0] ? { ...rows[0], overlay_opacity: Number(rows[0].overlay_opacity) } : {};
    res.json(hero);
  }),
);

router.put(
  '/hero',
  wrap(async (req, res) => {
    const body = heroSchema.parse(req.body);
    const updated = await sql`
      UPDATE public.hero_settings SET
        heading = ${body.heading},
        subheading = ${body.subheading},
        cta_label = ${body.cta_label},
        cta_href = ${body.cta_href},
        secondary_cta_label = ${body.secondary_cta_label},
        secondary_cta_href = ${body.secondary_cta_href},
        background_type = ${body.background_type},
        background_color = ${body.background_color},
        text_color = ${body.text_color},
        overlay_opacity = ${body.overlay_opacity},
        image_url = ${body.image_url ?? null},
        image_public_id = ${body.image_public_id ?? null},
        updated_at = NOW()
      WHERE id = 1
      RETURNING *
    `;
    const hero = updated[0] ? { ...updated[0], overlay_opacity: Number(updated[0].overlay_opacity) } : {};
    res.json(hero);
  }),
);

// ---------------------------------------------------------------------
// Site settings (appearance + business + SEO)
// ---------------------------------------------------------------------
router.get(
  '/site-settings',
  wrap(async (_req, res) => {
    const rows = await sql`SELECT * FROM public.site_settings WHERE id = 1 LIMIT 1`;
    res.json(rows[0] || {});
  }),
);

router.put(
  '/site-settings',
  wrap(async (req, res) => {
    const body = siteSettingsSchema.parse(req.body);
    const updated = await sql`
      UPDATE public.site_settings SET
        business_name = ${body.business_name},
        tagline = ${body.tagline},
        logo_url = ${body.logo_url ?? null},
        logo_public_id = ${body.logo_public_id ?? null},
        primary_color = ${body.primary_color},
        secondary_color = ${body.secondary_color},
        default_hero_color = ${body.default_hero_color},
        phone = ${body.phone},
        whatsapp = ${body.whatsapp},
        contact_name = ${body.contact_name ?? ''},
        contact_phone = ${body.contact_phone ?? ''},
        email = ${body.email},
        address = ${body.address},
        city = ${body.city},
        state = ${body.state},
        country = ${body.country},
        lat = ${body.lat ?? null},
        lng = ${body.lng ?? null},
        facebook_url = ${body.facebook_url},
        instagram_url = ${body.instagram_url},
        youtube_url = ${body.youtube_url},
        tiktok_url = ${body.tiktok_url},
        default_meta_title = ${body.default_meta_title},
        default_meta_description = ${body.default_meta_description},
        copyright_text = ${body.copyright_text ?? ''},
        updated_at = NOW()
      WHERE id = 1
      RETURNING *
    `;
    res.json(updated[0]);
  }),
);

// ---------------------------------------------------------------------
// About content
// ---------------------------------------------------------------------
router.get(
  '/about',
  wrap(async (_req, res) => {
    const rows = await sql`SELECT * FROM public.about_content WHERE id = 1 LIMIT 1`;
    res.json(rows[0] || {});
  }),
);

router.put(
  '/about',
  wrap(async (req, res) => {
    const body = aboutSchema.parse(req.body);
    const bodyHtml = sanitizeRichText(body.body_html);
    const statsJson = JSON.stringify(body.stats);
    const teamJson = JSON.stringify(body.team);

    const updated = await sql`
      UPDATE public.about_content SET
        headline = ${body.headline},
        subheading = ${body.subheading},
        body_html = ${bodyHtml},
        image_url = ${body.image_url ?? null},
        image_public_id = ${body.image_public_id ?? null},
        stats = ${statsJson}::jsonb,
        team = ${teamJson}::jsonb,
        updated_at = NOW()
      WHERE id = 1
      RETURNING *
    `;
    res.json(updated[0]);
  }),
);

// ---------------------------------------------------------------------
// Carousel
// ---------------------------------------------------------------------
router.get(
  '/carousel',
  wrap(async (_req, res) => {
    const rows = await sql`
      SELECT * FROM public.carousel_images
      ORDER BY sort_order ASC
    `;
    res.json(rows ?? []);
  }),
);

router.post(
  '/carousel',
  wrap(async (req, res) => {
    const body = carouselSchema.parse(req.body);
    const inserted = await sql`
      INSERT INTO public.carousel_images (
        image_url, public_id, alt, caption, sort_order, active
      ) VALUES (
        ${body.image_url}, ${body.public_id ?? null}, ${body.alt},
        ${body.caption}, ${body.sort_order}, ${body.active}
      )
      RETURNING *
    `;
    res.status(201).json(inserted[0]);
  }),
);

router.put(
  '/carousel/:id',
  wrap(async (req, res) => {
    const body = carouselUpdateSchema.parse(req.body);

    // Build conditional updates
    const existingRows = await sql`SELECT * FROM public.carousel_images WHERE id = ${req.params.id} LIMIT 1`;
    if (!existingRows.length) {
      res.status(404).json({ error: 'Carousel image not found' });
      return;
    }
    const cur = existingRows[0];

    const updated = await sql`
      UPDATE public.carousel_images SET
        alt = ${body.alt !== undefined ? body.alt : cur.alt},
        caption = ${body.caption !== undefined ? body.caption : cur.caption},
        active = ${body.active !== undefined ? body.active : cur.active},
        sort_order = ${body.sort_order !== undefined ? body.sort_order : cur.sort_order}
      WHERE id = ${req.params.id}
      RETURNING *
    `;
    res.json(updated[0]);
  }),
);

router.put(
  '/carousel-reorder',
  wrap(async (req, res) => {
    const { ids } = reorderSchema.parse(req.body);
    for (let index = 0; index < ids.length; index++) {
      await sql`
        UPDATE public.carousel_images
        SET sort_order = ${index}
        WHERE id = ${ids[index]}
      `;
    }
    res.json({ ok: true });
  }),
);

router.delete(
  '/carousel/:id',
  wrap(async (req, res) => {
    const existingRows = await sql`
      SELECT public_id FROM public.carousel_images
      WHERE id = ${req.params.id}
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (existing?.public_id) {
      await destroyAsset(String(existing.public_id));
    }

    await sql`DELETE FROM public.carousel_images WHERE id = ${req.params.id}`;
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------
router.get(
  '/categories',
  wrap(async (_req, res) => {
    const rows = await sql`
      SELECT * FROM public.categories
      ORDER BY name ASC
    `;
    res.json(rows ?? []);
  }),
);

router.post(
  '/categories',
  wrap(async (req, res) => {
    const body = categorySchema.parse(req.body);
    const slug = slugify(body.slug || body.name);
    const inserted = await sql`
      INSERT INTO public.categories (name, slug, description)
      VALUES (${body.name}, ${slug}, ${body.description})
      RETURNING *
    `;
    res.status(201).json(inserted[0]);
  }),
);

router.put(
  '/categories/:id',
  wrap(async (req, res) => {
    const body = categorySchema.parse(req.body);
    const slug = slugify(body.slug || body.name);
    const updated = await sql`
      UPDATE public.categories SET
        name = ${body.name},
        slug = ${slug},
        description = ${body.description}
      WHERE id = ${req.params.id}
      RETURNING *
    `;
    if (!updated.length) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    res.json(updated[0]);
  }),
);

router.delete(
  '/categories/:id',
  wrap(async (req, res) => {
    await sql`DELETE FROM public.categories WHERE id = ${req.params.id}`;
    res.json({ ok: true });
  }),
);

export default router;
