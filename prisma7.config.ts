import "dotenv/config";
import { defineConfig } from "prisma/config";

const host = process.env.DB_HOST!;
const port = process.env.DB_PORT!;
const database = process.env.DB_NAME!;
const password = process.env.DB_ROOT_PASSWORD!;

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
  },

  datasource: {
    url: `mysql://root:${password}@${host}:${port}/${database}`,
  },
});