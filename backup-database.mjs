import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync("data/event-ticketing.db");

db.exec("VACUUM INTO 'data/event-ticketing-backup.db'");

db.close();

console.log("Database backup created successfully.");