-- Supabase linter 0011 (function_search_path_mutable): a function without a fixed search_path
-- resolves names through the caller's, which a caller could point at its own objects.
-- The D-009 trigger function names nothing, so an empty search_path is enough.
ALTER FUNCTION "ticket_events_append_only"() SET search_path = '';
