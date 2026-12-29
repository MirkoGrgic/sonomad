-- Up Migration

-- Page of the picture on Wikimedia Commons, needed for attribution.
alter table artists add column image_page_url text;

-- Down Migration

alter table artists drop column image_page_url;
