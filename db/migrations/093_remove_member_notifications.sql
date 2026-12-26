begin;
drop trigger if exists partner_deals_review_notification on partner_deals.finance_reviews;
drop function if exists partner_deals.emit_review_notification();
drop function if exists partner_deals.mark_review_notifications_read(uuid,text,text,uuid[]);
drop function if exists partner_deals.review_notifications(uuid,text,text);
drop table if exists partner_deals.review_notification_reads;
drop table if exists partner_deals.review_notification_events;
commit;
