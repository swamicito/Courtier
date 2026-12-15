ALTER TABLE analytics_events DROP CONSTRAINT IF EXISTS analytics_events_event_type_check;
ALTER TABLE analytics_events ADD CONSTRAINT analytics_events_event_type_check
  CHECK (event_type IN ('pageview','engagement','availability_check','hold_created','booking_confirmed','shop_order_placed','partner_click'));
