const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const shouldReset = process.argv.includes('--reset');

async function setupDatabase() {
  const sqlPath = path.join(__dirname, 'init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  const dbName = process.env.DB_NAME || 'hajirflow_db';

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '',
    multipleStatements: true,
  });

  try {
    if (shouldReset) {
      console.log(`Resetting database ${dbName} for clean schema upgrade...`);
      await connection.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
    }
    console.log('Running init.sql...');
    await connection.query(sql);
    console.log(`Database ${dbName} and all 6 Labour Act-compliant tables initialized successfully.`);
  } finally {
    await connection.end();
  }
}

setupDatabase().catch((err) => {
  console.error('Database setup failed:', err.message);
  process.exit(1);
});
