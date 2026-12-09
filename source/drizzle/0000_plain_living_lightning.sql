CREATE TABLE `revisions` (
	`workspace` text NOT NULL,
	`version` integer NOT NULL,
	`state` text NOT NULL,
	`event` text NOT NULL,
	`previous_hash` text NOT NULL,
	`hash` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`workspace`, `version`)
);
