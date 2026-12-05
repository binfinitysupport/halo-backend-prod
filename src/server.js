import 'dotenv/config';
import app from './app.js';
import { initDb } from './db.js';

const port = Number(process.env.PORT || 8888);

initDb()
  .then(() => {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`API running on port ${port}`);
    }
    app.listen(port);
  })
  .catch((e) => {
    if (process.env.NODE_ENV === 'development') {
      console.error('DB init failed:', e);
    }
    process.exit(1);
  }); 
