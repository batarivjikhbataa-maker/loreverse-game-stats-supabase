import "dotenv/config";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT is invalid");
}

const app = createApp();
app.listen(port, "0.0.0.0", () => {
  console.log(`LOREVERSE GAME listening at http://0.0.0.0:${port}`);
});
