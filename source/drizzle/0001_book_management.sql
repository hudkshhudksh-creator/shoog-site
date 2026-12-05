CREATE TABLE `library_book_state` (
 `id` text PRIMARY KEY NOT NULL,
 `revision` integer NOT NULL,
 `title` text NOT NULL,
 `category` text NOT NULL,
 `source` text NOT NULL,
 `description` text NOT NULL,
 `file_key` text,
 `size` integer NOT NULL,
 `updated_at` integer NOT NULL,
 `deleted_at` integer
);
