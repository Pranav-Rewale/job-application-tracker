import { defineConfig, env } from 'prisma/config'
import { config as loadDotenv } from 'dotenv'

// Load .env so env() can resolve DATABASE_URL when the CLI invokes this file
loadDotenv()

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
})
