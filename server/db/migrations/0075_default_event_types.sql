-- The starting Event Types, worked out with Tyler (Dec 18) from production's titles: the CBC calendar's
-- and the Calendar Print's. Order matters (the first type whose title word matches wins), so Services
-- sits above Church events ("Sunday Morning Church") and Men above Holidays ("Men's Breakfast & Work Day").
-- Only into an empty table, so a database that already has types keeps its own.
INSERT INTO `event_types` (`name`, `color`, `keywords`, `sort_order`)
SELECT `name`, `color`, `keywords`, `sort_order` FROM (
	SELECT 'Out' AS `name`, '#EF4444' AS `color`, '["out"]' AS `keywords`, 0 AS `sort_order`
	UNION ALL SELECT 'Services', '#8B5CF6', '["service","morning church","evening church","lord''s supper"]', 1
	UNION ALL SELECT 'Youth', '#F97316', '["youth","forge","garrison","extravaganza"]', 2
	UNION ALL SELECT 'Men', '#6366F1', '["men","men''s","faithful"]', 3
	UNION ALL SELECT 'Ladies', '#EC4899', '["ladies","girls"]', 4
	UNION ALL SELECT 'Church events', '#84CC16', '["church","dinner","picnic","musicale","concert","fair","tea"]', 5
	UNION ALL SELECT 'Fellowship House', '#10B981', '["fellowship house"]', 6
	UNION ALL SELECT 'Visitation', '#F59E0B', '["visitation","cleaning"]', 7
	UNION ALL SELECT 'Filming', '#3B82F6', '["filming"]', 8
	UNION ALL SELECT 'Meetings', '#14B8A6', '["meeting","conference","institute"]', 9
	UNION ALL SELECT 'Holidays & Sundays', '#6B7280', '["day","holiday","sunday","time change","daylight saving"]', 10
)
WHERE NOT EXISTS (SELECT 1 FROM `event_types`);
