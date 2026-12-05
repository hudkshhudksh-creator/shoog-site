CREATE TABLE `library_admin` (
 `singleton` integer PRIMARY KEY NOT NULL CHECK (`singleton` = 1),
 `owner_id` text NOT NULL,
 `key_hash` text NOT NULL,
 `attempts` integer DEFAULT 0 NOT NULL,
 `window_until` integer DEFAULT 0 NOT NULL,
 `session_hash` text,
 `session_until` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `library_category` (
 `type_key` text PRIMARY KEY NOT NULL,
 `name` text NOT NULL,
 `active` integer NOT NULL CHECK (`active` IN (0,1))
);
