import { createApp } from "./http/app.js";
import { config } from "./config.js";
import { createSQLiteRepository } from "./repositories/sqlite.js";

const repository = createSQLiteRepository();
const server = createApp({ repository });

server.listen(config.port, "0.0.0.0",() => {
    console.log(`Event Ticketing server listening on port ${config.port}`);
});
