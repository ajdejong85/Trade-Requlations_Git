const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "data");
const uploadsDir = path.join(dataDir, "uploads");
const envPath = path.join(root, ".env");
const dbPath = path.join(dataDir, "tradecomply.db");

fs.mkdirSync(uploadsDir, { recursive: true });

const contents = `DATABASE_URL="file:${dbPath}"
`;
fs.writeFileSync(envPath, contents);
console.log(`Wrote ${envPath} -> ${dbPath}`);
