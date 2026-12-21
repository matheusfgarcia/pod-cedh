CREATE TABLE profiles (uid text primary key, id text unique not null, name text unique collate nocase not null);
--> statement-breakpoint
CREATE TABLE games (id text primary key, t integer not null, w integer not null);
--> statement-breakpoint
CREATE TABLE seats (game text not null, pos integer not null, player text, name text not null, deck text not null, mull integer, primary key(game,pos));
--> statement-breakpoint
CREATE INDEX byplayer ON seats(player,game);
