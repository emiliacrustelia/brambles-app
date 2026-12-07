CREATE TABLE `app_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `attempt` (
	`id` integer PRIMARY KEY NOT NULL,
	`game_id` integer NOT NULL,
	`profile_id` integer NOT NULL,
	`seq` integer NOT NULL,
	`op` text NOT NULL,
	`fact_row` integer NOT NULL,
	`fact_col` integer NOT NULL,
	`left_operand` integer NOT NULL,
	`right_operand` integer NOT NULL,
	`correct_answer` integer NOT NULL,
	`given_answer` integer,
	`outcome` text NOT NULL,
	`points` integer NOT NULL,
	`shown_at_ms` integer NOT NULL,
	`response_ms` integer NOT NULL,
	`first_key_ms` integer,
	`key_presses` integer DEFAULT 0 NOT NULL,
	`after_countdown` integer DEFAULT 0 NOT NULL,
	`pick` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `game`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`profile_id`) REFERENCES `profile`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "attempt_op" CHECK("attempt"."op" IN ('add','sub','mul','div')),
	CONSTRAINT "attempt_fact_row" CHECK("attempt"."fact_row" BETWEEN 0 AND 12),
	CONSTRAINT "attempt_fact_col" CHECK("attempt"."fact_col" BETWEEN 0 AND 12),
	CONSTRAINT "attempt_outcome" CHECK("attempt"."outcome" IN ('right','wrong','skipped','timed_out')),
	CONSTRAINT "attempt_points" CHECK("attempt"."points" IN (3,0,-1)),
	CONSTRAINT "attempt_response_ms" CHECK("attempt"."response_ms" >= 0),
	CONSTRAINT "attempt_after_countdown" CHECK("attempt"."after_countdown" IN (0,1)),
	CONSTRAINT "attempt_pick" CHECK("attempt"."pick" IN ('bag','warmup','confidence','retry','rehearsal','struggling','learning','known','new')),
	CONSTRAINT "attempt_div_row" CHECK("attempt"."op" <> 'div' OR "attempt"."fact_row" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `attempt_game_seq` ON `attempt` (`game_id`,`seq`);--> statement-breakpoint
CREATE INDEX `attempt_familiarity` ON `attempt` (`profile_id`,`op`,`fact_row`,`fact_col`,"id" DESC);--> statement-breakpoint
CREATE INDEX `attempt_pace` ON `attempt` (`profile_id`,`op`,`outcome`,"id" DESC);--> statement-breakpoint
CREATE TABLE `game` (
	`id` integer PRIMARY KEY NOT NULL,
	`profile_id` integer NOT NULL,
	`card_id` integer,
	`mode` text NOT NULL,
	`config_json` text NOT NULL,
	`config_key` text NOT NULL,
	`seed` integer NOT NULL,
	`rules_version` integer NOT NULL,
	`app_version` text NOT NULL,
	`theme_id` text NOT NULL,
	`status` text NOT NULL,
	`abandon_reason` text,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`game_ms` integer,
	`paused_ms` integer DEFAULT 0 NOT NULL,
	`score` integer,
	`prev_best` integer,
	`record_state` text,
	`npc_score` integer,
	`npc_right` integer,
	`npc_wrong` integer,
	`npc_skipped` integer,
	`versus_result` text,
	FOREIGN KEY (`profile_id`) REFERENCES `profile`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`card_id`) REFERENCES `game_card`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "game_mode" CHECK("game"."mode" IN ('sprint','countdown','versus')),
	CONSTRAINT "game_status" CHECK("game"."status" IN ('in_progress','completed','abandoned')),
	CONSTRAINT "game_abandon_reason" CHECK("game"."abandon_reason" IN ('user','pause_cap','killed')),
	CONSTRAINT "game_record_state" CHECK("game"."record_state" IN ('first','new_record','matched','none')),
	CONSTRAINT "game_versus_result" CHECK("game"."versus_result" IN ('win','loss','tie'))
);
--> statement-breakpoint
CREATE INDEX `game_records` ON `game` (`profile_id`,`config_key`,`status`,`score`);--> statement-breakpoint
CREATE INDEX `game_history` ON `game` (`profile_id`,`mode`,`status`,`started_at`);--> statement-breakpoint
CREATE TABLE `game_card` (
	`id` integer PRIMARY KEY NOT NULL,
	`profile_id` integer NOT NULL,
	`mode` text NOT NULL,
	`config_json` text NOT NULL,
	`config_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_played_at` integer,
	FOREIGN KEY (`profile_id`) REFERENCES `profile`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "game_card_mode" CHECK("game_card"."mode" IN ('sprint','countdown','versus'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `game_card_profile_config` ON `game_card` (`profile_id`,`config_key`);--> statement-breakpoint
CREATE INDEX `game_card_recent` ON `game_card` (`profile_id`,"last_played_at" DESC);--> statement-breakpoint
CREATE TABLE `profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`nickname` text NOT NULL,
	`colour` text NOT NULL,
	`glyph` text NOT NULL,
	`theme_pref` text DEFAULT 'auto' NOT NULL,
	`light_theme` text DEFAULT 'sunnySquares' NOT NULL,
	`sound_on` integer DEFAULT 0 NOT NULL,
	`haptics_on` integer DEFAULT 1 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "profile_nickname_length" CHECK(length("profile"."nickname") BETWEEN 1 AND 16),
	CONSTRAINT "profile_theme_pref" CHECK("profile"."theme_pref" IN ('squaredPaper','cairn','lanternHour','sunnySquares','auto')),
	CONSTRAINT "profile_light_theme" CHECK("profile"."light_theme" IN ('squaredPaper','cairn','sunnySquares')),
	CONSTRAINT "profile_sound_on" CHECK("profile"."sound_on" IN (0,1)),
	CONSTRAINT "profile_haptics_on" CHECK("profile"."haptics_on" IN (0,1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profile_nickname_nocase` ON `profile` ("nickname" COLLATE NOCASE);