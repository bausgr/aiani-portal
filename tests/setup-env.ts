import { config } from 'dotenv'

// Tests use the disposable database from .env.test (git-ignored). Values already set in the shell are kept.
config({ path: '.env.test', quiet: true })

// A fake Blob token, always: tests may sign upload tokens locally but must never reach a real store.
// The store id in it ("teststore") decides which photo addresses count as this site's own.
process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_teststore_fakesecret0000000000'